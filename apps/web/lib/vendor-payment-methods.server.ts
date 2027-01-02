/**
 * Server-only companion to lib/vendor-payment-methods.ts.
 *
 * Holds the couple-facing fetch, which presigns R2 display URLs for QR images
 * (presigned display URLs → AWS SDK). Importing this module from a client
 * component is a build error by design — keep it server-side only.
 */
import { coupleMoneyNotYet, readCoupleBookingStandings } from '@/lib/couple-booked-and-settled.server';
import { isLockHandshakeEnabled } from '@/lib/lock-handshake-flag';
import { readShopsMainLine } from '@/lib/shops-main-line';
import 'server-only';
import { vendorPaywallApplies } from '@/lib/vendor-feature-gate';
import { decodeQrPayloadFromImage } from '@/lib/qr-decode';
import { r2GetBytes } from '@/lib/r2';
import { parseClientRef, vendorPaymentQrPolicy } from '@/lib/r2-client-ref';
import { vendorPaymentQrDisplayUrl } from '@/lib/vendor-payment-qr-url.server';
import jsQR from 'jsqr';
import sharp from 'sharp';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  isVendorProActive,
  payMethodName,
  payMethodNameOnly,
  type CoupleFacingMethod,
  type VendorPaymentMethodRow,
} from '@/lib/vendor-payment-methods';
import {
  isCoupleVisible,
  payoutReadinessOf,
  type CouplePayMethodsState,
  type PayoutMethodFacts,
  type PayoutReadiness,
} from '@/lib/deposit-pay-step';

/**
 * A booked vendor's PUBLISHED + APPROVED + tier-allowed payment methods.
 * Security model:
 *   • `authedClient` (couple RLS) proves the couple owns this event_vendor row;
 *   • `adminClient` reads vendor_payment_methods (owner-RLS'd — couples cannot
 *     read it directly), but only AFTER ownership is proven above.
 * Returns [] for off-platform/manual vendors (no marketplace profile), when the
 * couple doesn't own the event_vendor row, AND when a read fails — callers that
 * must tell those apart use `readPublishedMethodsForCouple` below.
 */
export async function fetchPublishedMethodsForCouple(opts: {
  authedClient: SupabaseClient;
  adminClient: SupabaseClient;
  eventId: string;
  eventVendorId: string;
}): Promise<CoupleFacingMethod[]> {
  return (await readPublishedMethodsForCouple(opts)).methods;
}

/**
 * The same read, with its outcome KEPT (S19, 2026-09-18).
 *
 * 🔑 On the deposit step, "no methods" becomes a SENTENCE — "they haven't added
 * a way to pay them yet". A refused read collapsed to `[]` would print that
 * sentence about a supplier who has three methods, and send the couple off to
 * chase details that are one tap away. So a failure is `unreadable`, never an
 * empty list.
 */
export async function readPublishedMethodsForCouple(opts: {
  authedClient: SupabaseClient;
  adminClient: SupabaseClient;
  eventId: string;
  eventVendorId: string;
}): Promise<{ state: CouplePayMethodsState; methods: CoupleFacingMethod[] }> {
  const { authedClient, adminClient, eventId, eventVendorId } = opts;
  const unreadable = { state: 'unreadable' as const, methods: [] };

  // 1. Prove the couple owns this event_vendor (RLS-scoped read).
  const { data: ev, error: evError } = await authedClient
    .from('event_vendors')
    .select('vendor_id, event_id, marketplace_vendor_id')
    .eq('vendor_id', eventVendorId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (evError) return unreadable;
  const marketplaceVendorId =
    (ev as { marketplace_vendor_id: string | null } | null)?.marketplace_vendor_id ?? null;
  // off-platform/manual vendor (or not the couple's row) → coordinate in chat
  if (!marketplaceVendorId) return { state: 'off_platform', methods: [] };

  // 1b. ⚖ NO HANDSHAKE, NO RECORD (owner 2026-10-07; audit F2, build item 13).
  // A supplier's account numbers are shown once the booking is booked and
  // settled as the couple sees it — not on a mere ask.
  // ⚠ The account numbers are still withheld; only WHETHER any exist is kept (CHAT-24), so "not confirmed yet" is
  // never the whole story when the supplier has no way to be paid at all.
  const notYet = Boolean(await coupleMoneyNotYet(adminClient, eventVendorId, isLockHandshakeEnabled()));

  // 2. Resolve the vendor's auth user (for the pro-tier check).
  const { data: vp, error: vpError } = await adminClient
    .from('vendor_profiles')
    .select('vendor_profile_id, user_id')
    .eq('vendor_profile_id', marketplaceVendorId)
    .maybeSingle();
  if (vpError) return unreadable;
  const vendorUserId = (vp as { user_id: string } | null)?.user_id ?? null;
  if (!vendorUserId) return { state: 'off_platform', methods: [] };

  // Links are a Pro feature → asked through the one flag-aware paywall
  // question: while VENDOR_TIER_FEATURE_GATE is off every shop's links count.
  const proActive = !vendorPaywallApplies(await isVendorProActive(adminClient, vendorUserId));

  // 3. Read published + approved methods (admin client bypasses owner RLS).
  const { data: rows, error: rowsError } = await adminClient
    .from('vendor_payment_methods')
    .select('*')
    .eq('vendor_profile_id', marketplaceVendorId)
    .eq('is_shown', true)
    .eq('moderation_status', 'approved')
    .order('is_primary', { ascending: false })
    .order('created_at', { ascending: true });
  if (rowsError) return unreadable;

  // 4. Tier gate: links only surface for active pro-tier vendors. The one rule,
  //    shared with the supplier's own "can a couple see this?" nudge.
  const list = ((rows ?? []) as VendorPaymentMethodRow[]).filter((m) =>
    isCoupleVisible(m, proActive),
  );
  // Not confirmed yet → no destination leaves this function; only whether there is one to show later.
  if (notYet) return { state: list.length > 0 ? 'not_yet' : 'not_yet_no_methods', methods: [] };

  const out: CoupleFacingMethod[] = [];
  for (const m of list) {
    out.push({
      payment_method_id: m.payment_method_id,
      method_type: m.method_type,
      label: payMethodName(m),
      provider: m.provider,
      account_name: m.account_name,
      account_number: m.account_number,
      decoded_destination: m.decoded_destination,
      link_url: m.link_url,
      link_domain: m.link_domain,
      note: m.note,
      is_primary: m.is_primary,
      qr_display_url:
        m.method_type === 'qr'
          ? await vendorPaymentQrDisplayUrl(m.qr_r2_key, m.vendor_profile_id)
          : null,
    });
  }
  return { state: 'listed', methods: out };
}

/**
 * Can a couple see anywhere to pay THIS supplier? Read for the supplier's own
 * nudge ("add a payment method") on the lock ask and the client page.
 *
 * Admin-read by `vendorProfileId`, which every caller resolves from the signed-in
 * supplier's OWN profile (`fetchOwnVendorProfile`) — never from a URL or form.
 * Only visibility FACTS leave this function, never a destination.
 * A refused read is `unreadable`, and the nudge then says nothing.
 */
export async function readSupplierPayoutReadiness(opts: {
  adminClient: SupabaseClient;
  vendorProfileId: string;
  vendorUserId: string;
}): Promise<PayoutReadiness> {
  const { adminClient, vendorProfileId, vendorUserId } = opts;
  const { data, error } = await adminClient
    .from('vendor_payment_methods')
    .select('method_type, is_shown, moderation_status')
    .eq('vendor_profile_id', vendorProfileId);
  if (error) return 'unreadable';
  // Links are a Pro feature → asked through the one flag-aware paywall
  // question: while VENDOR_TIER_FEATURE_GATE is off every shop's links count.
  const proActive = !vendorPaywallApplies(await isVendorProActive(adminClient, vendorUserId));
  return payoutReadinessOf((data ?? []) as PayoutMethodFacts[], proActive);
}

/**
 * Does a quote show HOW to pay in full, or the names of the ways only? The same answer the hosts' supplier page gives
 * (`coupleMoneyNotYet`, owner 2026-10-07: no handshake, no record): in full once the shop's booking on that event is
 * confirmed. Here a read that fails, a quote without an event or a shop not on the event keeps the details back.
 */
export async function quoteShowsPayDetails(
  adminClient: SupabaseClient,
  at: { eventId: string | null; vendorProfileId: string },
): Promise<boolean> {
  if (!at.eventId) return false;
  if (!isLockHandshakeEnabled()) return true;
  try {
    const { row, error } = await readShopsMainLine<{ vendor_id: string }>(
      adminClient,
      { eventId: at.eventId, vendorProfileId: at.vendorProfileId },
      'vendor_id',
    );
    if (error || !row) return false;
    const read = (await readCoupleBookingStandings(adminClient, [row.vendor_id])).get(row.vendor_id);
    return read?.onPlatform === true && (read.standing === 'booked' || read.heardYes);
  } catch {
    return false;
  }
}

/**
 * A vendor's payment methods to show on a PROPOSAL (Vendor Proposal Maker § 9).
 *
 * Unlike fetchPublishedMethodsForCouple, this does NOT re-prove event_vendor
 * ownership — the caller (the /proposals/[publicId] page) has ALREADY cleared
 * the vendor_proposals RLS read (vendor org, or couple/moderator on their
 * event), which is the authorization gate. Given that, we admin-read the
 * vendor's approved + shown methods; `methodIds` narrows to the vendor's picked
 * subset ([] = show all approved, matching the editor's "untick all" default).
 * Links stay tier-gated (active pro-tier vendors only). Pure fail-soft: any
 * error returns [].
 */
export async function fetchProposalPaymentMethods(opts: {
  adminClient: SupabaseClient;
  vendorProfileId: string;
  methodIds: string[];
  /** `quoteShowsPayDetails`. False = the names only leave this function. */
  detailsOpen: boolean;
}): Promise<CoupleFacingMethod[]> {
  const { adminClient, vendorProfileId, methodIds, detailsOpen } = opts;
  try {
    const { data: vp } = await adminClient
      .from('vendor_profiles')
      .select('user_id')
      .eq('vendor_profile_id', vendorProfileId)
      .maybeSingle();
    const vendorUserId = (vp as { user_id: string } | null)?.user_id ?? null;
    if (!vendorUserId) return [];

    // Links are a Pro feature → asked through the one flag-aware paywall
  // question: while VENDOR_TIER_FEATURE_GATE is off every shop's links count.
  const proActive = !vendorPaywallApplies(await isVendorProActive(adminClient, vendorUserId));

    let q = adminClient
      .from('vendor_payment_methods')
      .select('*')
      .eq('vendor_profile_id', vendorProfileId)
      .eq('is_shown', true)
      .eq('moderation_status', 'approved');
    if (Array.isArray(methodIds) && methodIds.length > 0) {
      q = q.in('payment_method_id', methodIds);
    }
    const { data: rows } = await q
      .order('is_primary', { ascending: false })
      .order('created_at', { ascending: true });

    const picked = new Set(methodIds ?? []);
    const list = ((rows ?? []) as VendorPaymentMethodRow[])
      .filter((m) => isCoupleVisible(m, proActive))
      // Preserve the vendor's chosen order when a subset was picked.
      .sort((a, b) => {
        if (picked.size === 0) return 0;
        return (methodIds.indexOf(a.payment_method_id)) - (methodIds.indexOf(b.payment_method_id));
      });

    if (!detailsOpen) {
      return list.map((m) => ({
        payment_method_id: m.payment_method_id,
        method_type: m.method_type,
        label: payMethodNameOnly(m),
        provider: null,
        account_name: null,
        account_number: null,
        decoded_destination: null,
        link_url: null,
        link_domain: null,
        note: null,
        is_primary: m.is_primary,
        qr_display_url: null,
      }));
    }

    const out: CoupleFacingMethod[] = [];
    for (const m of list) {
      out.push({
        payment_method_id: m.payment_method_id,
        method_type: m.method_type,
        label: payMethodName(m),
        provider: m.provider,
        account_name: m.account_name,
        account_number: m.account_number,
        decoded_destination: m.decoded_destination,
        link_url: m.link_url,
        link_domain: m.link_domain,
        note: m.note,
        is_primary: m.is_primary,
        qr_display_url:
          m.method_type === 'qr'
          ? await vendorPaymentQrDisplayUrl(m.qr_r2_key, m.vendor_profile_id)
          : null,
      });
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Decode a supplier's uploaded payment QR to its destination string.
 *
 * ⚠ REWRITTEN 2026-09-17. It used to `displayUrlForStoredAsset(...)` and then
 * `fetch()` that URL — i.e. mint a signed public URL for our own object so our
 * own process could download it back over HTTP. `lib/r2.ts` warns about exactly
 * that: "handing one a 24-hour public URL so that our own process can fetch it
 * back creates an exposure that never had to exist." It also only ever worked
 * against the PUBLIC bucket, so it would have returned null — silently — the
 * moment supplier QRs moved to the private one, taking the anti-swap
 * verification with it.
 *
 * Now: read the bytes server-side and decode them with the SHARED two-scale
 * decoder, the same one the couples' upload check uses. No URL, no round trip,
 * no bucket assumption.
 *
 * ⚠ THE REF IS CHECKED, NOT TRUSTED. `qr_r2_key` is a column a supplier can
 * write, so the ref must satisfy this supplier's own policy before we fetch
 * anything — otherwise a supplier could name another bucket's object and have
 * the platform read it back for them.
 */
export async function decodeQrFromR2(
  r2Ref: string,
  vendorProfileId: string,
): Promise<string | null> {
  try {
    /*
      ⚠ THE REF IS CHECKED BEFORE ANYTHING IS FETCHED. `qr_r2_key` is a column a
      supplier can write; without this a supplier could name another bucket's
      object and have the platform read it back for them.

      ⚠ `vendorProfileId` IS REQUIRED, not optional. An optional id with a
      permissive fallback is how a caller silently skips the check — the caller
      always has it (payment-options/actions.ts holds it from requireVendor).
    */
    // One home since 2026-09-17; the legacy public arm went with the others
    // once `vendor_payment_methods` was confirmed to hold zero rows.
    const allowed = parseClientRef(r2Ref, vendorPaymentQrPolicy(vendorProfileId));
    if (!allowed) return null;

    const { bytes } = await r2GetBytes({ bucket: allowed.bucket, key: allowed.key });
    const text = await decodeQrPayloadFromImage(bytes);
    return text && text.length > 0 ? text.slice(0, 256) : null;
  } catch {
    return null;
  }
}


