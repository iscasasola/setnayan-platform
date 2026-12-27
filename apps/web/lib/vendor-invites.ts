import 'server-only';
import { claimDoorHref } from './claim-door';
import { randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { inviterFirstNames } from './claim-invite-words';
import { rowsAtAddress } from '@/lib/same-address';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type VendorInviteStatus =
  | 'pending'
  | 'claimed'
  | 'expired'
  | 'revoked'
  | 'declined';

/** 2026-05-21 — admin-initiated invites have no parent event_vendors row
 *  (`vendor_id` is NULL). The claim flow branches on this field to skip
 *  applyClaimAutoLink for admin-source rows.
 *
 *  2026-05-22 — `auto_share_link` is the third source. Created by
 *  finalizeVendor when a host locks a manual vendor (one with
 *  `event_vendors.manual_vendor_id IS NOT NULL` and no marketplace link).
 *  No target email at insert time — the host shares the URL via whatever
 *  channel (Viber, Messenger, SMS); the vendor's email is captured at
 *  signup. Behaves like 'couple' on the claim page (auto-link via
 *  applyClaimAutoLink fires when the vendor finishes signup). */
export type VendorInviteSource = 'couple' | 'admin' | 'auto_share_link';

export type VendorInviteRow = {
  invite_id: string;
  public_id: string;
  vendor_id: string | null;
  /** NULL once the sending account is deleted — the invite stays claimable by
   *  the supplier holding the link (migration 20271210831005). */
  invited_by_user_id: string | null;
  /** Nullable as of 2026-05-22 (auto_share_link source). NOT NULL for
   *  couple + admin sources — enforced by vendor_invites_source_vendor_consistency. */
  email: string | null;
  business_name: string;
  service_category: string | null;
  claim_token: string;
  status: VendorInviteStatus;
  source: VendorInviteSource;
  sent_at: string;
  expires_at: string;
  claimed_by_user_id: string | null;
  claimed_vendor_profile_id: string | null;
  claimed_at: string | null;
  declined_at: string | null;
  revoked_at: string | null;
  /** The first time the claim page was drawn while the link was pending
   *  (migration 20271267252894). NULL = never opened. Optional: rows built in
   *  code before the column existed carry no value. */
  first_opened_at?: string | null;
};

/**
 * 🎁 THE PERSONAL INVITE'S OFFER (migration `the_personal_invite_carries_its_offer`, owner 2026-10-23) — read on its
 * OWN, never folded into the invite's select: naming a column a database does not have yet refuses the WHOLE select,
 * and the claim page would then lose every invite, not just the offer. A failed read is logged and answers null —
 * the door then draws no offer rows, and the claim (which reads the row itself, in SQL) still applies it.
 */
export async function readInviteOffer(
  admin: SupabaseClient,
  inviteId: string,
): Promise<{ offer_tier: string | null; offer_until: string | null; offer_photo_allowance: number | null } | null> {
  const { data, error } = await admin
    .from('vendor_invites')
    .select('offer_tier, offer_until, offer_photo_allowance')
    .eq('invite_id', inviteId)
    .maybeSingle();
  if (error) {
    console.error('[supabase-error] vendor-invites · readInviteOffer', error);
    return null;
  }
  return (data as { offer_tier: string | null; offer_until: string | null; offer_photo_allowance: number | null } | null) ?? null;
}

/**
 * A link a COUPLE made — by email (`couple`) or to share by hand
 * (`auto_share_link`). Both hang off an `event_vendors` row, so both can say
 * who invited the supplier and for which date. An `admin` invite has neither.
 */
export function isCoupleMadeInvite(source: VendorInviteSource): boolean {
  return source === 'couple' || source === 'auto_share_link';
}

/**
 * The links that open the claim door (`/open-shop?claim=<token>`): every couple-made one, and Setnayan's own personal
 * invite (owner 7 Nov: "yes"). Every source there is today — named, so a new source is a decision, not a fall-through.
 */
export function opensTheClaimDoor(source: VendorInviteSource): boolean {
  return isCoupleMadeInvite(source) || source === 'admin';
}

/** The pill variant rendered on the couple-side vendor row. */
export type VendorPillVariant =
  | 'on_platform' // marketplace_vendor_id is set (joined / connected / picked from marketplace)
  | 'invite_sent'
  | 'invite_declined'
  | 'invite_expired'
  | 'invite_revoked'
  | 'manual_entry'; // off-platform, no invite ever sent

export const INVITE_PILL_COPY: Record<VendorPillVariant, string> = {
  on_platform: 'Joined Setnayan',
  invite_sent: 'Invite sent',
  invite_declined: 'Declined invite',
  invite_expired: 'Invite expired',
  invite_revoked: 'Invite revoked',
  manual_entry: 'Manual entry',
};

export const INVITE_PILL_TONE: Record<VendorPillVariant, string> = {
  on_platform: 'bg-success-100 text-success-800',
  invite_sent: 'bg-warn-100 text-warn-900',
  invite_declined: 'bg-danger-100 text-danger-800',
  invite_expired: 'bg-ink/5 text-ink/55',
  invite_revoked: 'bg-ink/5 text-ink/55',
  manual_entry: 'bg-ink/5 text-ink/55 ring-1 ring-inset ring-dashed ring-ink/15',
};

// ---------------------------------------------------------------------------
// Token generation
// ---------------------------------------------------------------------------

/**
 * URL-safe ~32-char nonce. The token IS the access gate for the
 * `/vendor/claim/[token]` page — anyone with the link can claim or decline,
 * which is exactly what we want for an emailed invite. Entropy: 24 bytes
 * = 192 bits of randomness; brute-force enumeration is computationally
 * infeasible.
 */
export function generateClaimToken(): string {
  return randomBytes(24).toString('base64url');
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

/**
 * Fetch the LATEST invite for each vendor_id in one query. Used by the
 * vendors-page render to compute the status pill alongside each row.
 * Returns a map keyed by vendor_id so the page render is O(1) per row.
 */
export async function fetchLatestInvitesByVendorIds(
  supabase: SupabaseClient,
  vendorIds: string[],
): Promise<Map<string, VendorInviteRow>> {
  if (vendorIds.length === 0) return new Map();
  const { data, error } = await supabase
    .from('vendor_invites')
    .select(
      'invite_id,public_id,vendor_id,invited_by_user_id,email,business_name,service_category,claim_token,status,source,sent_at,expires_at,claimed_by_user_id,claimed_vendor_profile_id,claimed_at,declined_at,revoked_at,first_opened_at',
    )
    .in('vendor_id', vendorIds)
    .order('sent_at', { ascending: false });
  if (error) throw new Error(`fetchLatestInvitesByVendorIds failed: ${error.message}`);
  const out = new Map<string, VendorInviteRow>();
  for (const row of (data ?? []) as VendorInviteRow[]) {
    // Skip admin-source rows (no vendor_id) — this helper is for the
    // couple-side vendor tracker that keys by event_vendors.vendor_id.
    if (row.vendor_id && !out.has(row.vendor_id)) out.set(row.vendor_id, row);
  }
  return out;
}

/**
 * Decide the pill state for a given event_vendor row + its latest invite.
 * Pure function — caller resolves the inputs from query results.
 */
export function pillVariantFor(
  marketplaceVendorId: string | null,
  latestInvite: VendorInviteRow | null,
): VendorPillVariant {
  if (marketplaceVendorId) return 'on_platform';
  if (!latestInvite) return 'manual_entry';
  switch (latestInvite.status) {
    case 'pending':
      return 'invite_sent';
    case 'claimed':
      // Defensive: claimed status without marketplace_vendor_id shouldn't
      // happen, but fall back gracefully.
      return 'on_platform';
    case 'declined':
      return 'invite_declined';
    case 'expired':
      return 'invite_expired';
    case 'revoked':
      return 'invite_revoked';
  }
}

/**
 * Format the "days left" countdown shown next to the Invite-sent pill.
 * Returns null when the invite isn't pending or is already past expiry.
 */
export function daysLeftFor(invite: VendorInviteRow): number | null {
  if (invite.status !== 'pending') return null;
  const ms = new Date(invite.expires_at).getTime() - Date.now();
  if (ms <= 0) return 0;
  return Math.ceil(ms / (24 * 60 * 60 * 1000));
}

// ---------------------------------------------------------------------------
// Claim-page query (admin client — token IS the access gate)
// ---------------------------------------------------------------------------

export type ClaimLandingData = {
  invite: VendorInviteRow;
  /** Couple-source invites only. NULL for admin-source rows. */
  parentVendor: {
    vendor_id: string;
    event_id: string;
    vendor_name: string;
    contact_email: string | null;
    contact_phone: string | null;
    category: string;
    /** Who the couple said they talk to (`event_manual_vendors.contact_person`)
     *  — the supplier's own name, as the couple typed it. Null when not given. */
    contact_person: string | null;
  } | null;
  /** Couple-source invites only. NULL for admin-source rows. */
  event: {
    event_id: string;
    event_date: string | null;
    /** `events.event_date_precision` — a vague date is shown as vague. */
    event_date_precision: string | null;
    /** The inviters' first names (owner 2026-10-10), or the neutral fallback. */
    couple_display_name: string;
  } | null;
  /** When the invited email already runs a Setnayan vendor account. */
  existingVendor: { vendor_profile_id: string; business_name: string } | null;
  /**
   * The signed-in viewer is the HOST side of this link — the couple who made it, or a couple member of its event
   * (`isHostOfInvite`). False when no viewer was passed. The claim page then shows "this is your link", never the door.
   */
  viewerIsHost?: boolean;
};

/**
 * Resolves everything the claim page needs in one shot. Uses the admin
 * client (RLS-bypassing) since the token itself is the access gate — the
 * page is published at a public URL, and we want the page to render even
 * before the visitor signs in.
 *
 * Also performs the lazy expiration sweep: if the token's invite is
 * `pending` but past `expires_at`, flips it to `expired` before returning
 * (so the page renders the read-only "expired" surface, not the active
 * claim surface). Matches the no-cron rule from the spec.
 */
export async function fetchClaimLandingByToken(
  admin: SupabaseClient,
  token: string,
  opts?: {
    /** The signed-in viewer, when the page knows one — the host side opening its own link stamps nothing. */
    viewerUserId?: string | null;
  },
): Promise<ClaimLandingData | null> {
  // 1. Find the invite by token.
  const { data: invite, error: invErr } = await admin
    .from('vendor_invites')
    .select(
      'invite_id,public_id,vendor_id,invited_by_user_id,email,business_name,service_category,claim_token,status,source,sent_at,expires_at,claimed_by_user_id,claimed_vendor_profile_id,claimed_at,declined_at,revoked_at,first_opened_at',
    )
    .eq('claim_token', token)
    .maybeSingle();
  if (invErr) throw new Error(`fetchClaimLandingByToken: ${invErr.message}`);
  if (!invite) return null;
  const inviteRow = invite as VendorInviteRow;

  // 2. Lazy expiration sweep — flip pending→expired if past TTL.
  let resolvedInvite = inviteRow;
  if (
    inviteRow.status === 'pending' &&
    new Date(inviteRow.expires_at).getTime() <= Date.now()
  ) {
    await admin
      .from('vendor_invites')
      .update({ status: 'expired' })
      .eq('invite_id', inviteRow.invite_id);
    resolvedInvite = { ...inviteRow, status: 'expired' };
  }

  // 2026-05-21 — admin-source invites skip the parent + event lookups
  // entirely. They were never tied to an event_vendors row; the claim page
  // renders a simpler "Setnayan invited you" surface.
  let parent: NonNullable<ClaimLandingData['parentVendor']> | null = null;
  let event: NonNullable<ClaimLandingData['event']> | null = null;
  // 🔑 A COUPLE'S OWN LINK CARRIES THE COUPLE AND THE DATE (owner 2026-10-10).
  // This read ran for `source === 'couple'` alone, so the link a couple shares
  // from "Add your own" (`auto_share_link` — the only kind the Suppliers page
  // makes) opened with no inviter and no date: the page said "Setnayan" and
  // "their upcoming event". Both couple-made sources have a parent row, so both
  // load it; an admin invite still has neither.
  if (isCoupleMadeInvite(resolvedInvite.source) && resolvedInvite.vendor_id) {
    // 3. Parent event_vendors row.
    const { data: parentRow, error: parentErr } = await admin
      .from('event_vendors')
      .select('vendor_id,event_id,vendor_name,contact_email,contact_phone,category,manual_vendor_id')
      .eq('vendor_id', resolvedInvite.vendor_id)
      .maybeSingle();
    if (parentErr) throw new Error(`fetchClaimLandingByToken parent: ${parentErr.message}`);
    if (!parentRow) return null;
    // "Who they talk to" — the supplier's own name as the couple typed it. A
    // missing or unreadable contact card is simply not shown.
    let contactPerson: string | null = null;
    // 📱 The number the couple typed lives on the same card (`contact_number`): "Add your own" never writes
    // `event_vendors.contact_phone`, so the door read only that and showed "Number · Add" for a number the couple had
    // given (dec18 walk, 13 Dec 2026). The row's own phone still wins when it has one.
    let cardNumber: string | null = null;
    const manualVendorId = (parentRow as { manual_vendor_id?: string | null }).manual_vendor_id ?? null;
    if (manualVendorId) {
      const { data: card } = await admin
        .from('event_manual_vendors')
        .select('contact_person, contact_number')
        .eq('manual_vendor_id', manualVendorId)
        .maybeSingle();
      contactPerson = ((card?.contact_person as string | null) ?? '').trim() || null;
      cardNumber = ((card?.contact_number as string | null) ?? '').trim() || null;
    }
    parent = {
      vendor_id: parentRow.vendor_id as string,
      event_id: parentRow.event_id as string,
      vendor_name: parentRow.vendor_name as string,
      contact_email: (parentRow.contact_email as string | null) ?? null,
      contact_phone: ((parentRow.contact_phone as string | null) ?? '').trim() || cardNumber,
      category: parentRow.category as string,
      contact_person: contactPerson,
    };

    // 4. Event + display name (couple's chosen public-facing event name).
    const { data: ev, error: evErr } = await admin
      .from('events')
      .select('event_id,event_date,event_date_precision,display_name,bride_name,groom_name')
      .eq('event_id', parent.event_id)
      .maybeSingle();
    if (evErr) throw new Error(`fetchClaimLandingByToken event: ${evErr.message}`);
    event = {
      event_id: parent.event_id,
      event_date: (ev?.event_date as string | null) ?? null,
      event_date_precision: (ev?.event_date_precision as string | null) ?? null,
      // FIRST names only — the page's own names, else the first word of each
      // stored name (`inviterFirstNames`); never a surname.
      couple_display_name:
        inviterFirstNames(
          ev
            ? {
                display_name: (ev.display_name as string | null) ?? null,
                bride_name: (ev.bride_name as string | null) ?? null,
                groom_name: (ev.groom_name as string | null) ?? null,
              }
            : null,
        ) ?? 'A Setnayan couple',
    };
  }

  // 2b. FIRST OPENED (owner 2026-10-10: the couple IS told when the supplier
  // never opens the link). Stamped once, while the link is still pending, on
  // the same service-role path as the sweep above. Best-effort: a failed stamp
  // never stops the page — the couple's row then keeps saying "not opened yet",
  // which is the safe side of wrong.
  //
  // 👀 THE COUPLE CHECKING THEIR OWN LINK IS NOT THE SUPPLIER OPENING IT (supplier growth walk, 13 Dec 2026). The
  // couple taps the link they just made to see it, and their card then said "They opened your link" about a supplier
  // who never had. The host side of the event (the inviter, or a couple member of the event) never stamps it.
  const viewerIsHost = await isHostOfInvite(admin, resolvedInvite, parent?.event_id ?? null, opts?.viewerUserId ?? null);
  if (resolvedInvite.status === 'pending' && !resolvedInvite.first_opened_at && !viewerIsHost) {
    const openedAt = new Date().toISOString();
    const { error: openErr } = await admin
      .from('vendor_invites')
      .update({ first_opened_at: openedAt })
      .eq('invite_id', resolvedInvite.invite_id)
      .is('first_opened_at', null);
    if (openErr) console.warn('[claim] first_opened_at not stamped:', openErr.message);
    else resolvedInvite = { ...resolvedInvite, first_opened_at: openedAt };
  }

  // 5. Already-on-Setnayan detection — does this email already own a vendor?
  // Skipped for auto_share_link source (no email captured at invite time);
  // existingVendor stays null and the claim flow falls through to its
  // own branch in the claim page.
  let existingVendor: { vendor_profile_id: string; business_name: string } | null = null;
  if (resolvedInvite.email) {
    const { rows, error } = await rowsAtAddress(
      admin.from('vendor_profiles').select('vendor_profile_id,business_name,contact_email'),
      'contact_email',
      resolvedInvite.email,
    );
    if (error) console.error('[claim] shop on this email not read:', error.message);
    const row = rows[0];
    if (row) {
      existingVendor = {
        vendor_profile_id: row.vendor_profile_id as string,
        business_name: row.business_name as string,
      };
    }
  }

  return {
    invite: resolvedInvite,
    parentVendor: parent,
    event,
    existingVendor,
    viewerIsHost,
  };
}

/**
 * Is `userId` the HOST side of this invite — the account that made it, or a `couple` member of the event it hangs off?
 * Service role (the claim page has no couple session to lean on). A failed membership read answers false: the page
 * then draws the supplier's door, which is what it drew before this check existed — never a refusal on a guess.
 */
export async function isHostOfInvite(
  admin: SupabaseClient,
  invite: Pick<VendorInviteRow, 'invited_by_user_id'>,
  eventId: string | null,
  userId: string | null,
): Promise<boolean> {
  if (!userId) return false;
  if (invite.invited_by_user_id && invite.invited_by_user_id === userId) return true;
  if (!eventId) return false;
  const { data, error } = await admin
    .from('event_members')
    .select('user_id')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .eq('member_type', 'couple')
    .limit(1);
  if (error) {
    console.error('[supabase-error] lib/vendor-invites.ts · from:event_members.select (host of invite)', error);
    return false;
  }
  return (data ?? []).length > 0;
}

// ---------------------------------------------------------------------------
// Auto-share-link invites (2026-05-22) — idempotent ensure + fetch helpers
//
// Called from finalizeVendor (apps/web/app/dashboard/[eventId]/vendors/actions.ts)
// when a host locks an off-platform supplier that has no Setnayan account.
// Returns an existing pending token if one exists for this event_vendors row,
// or creates a fresh row + token. Workspace page calls
// fetchActiveAutoShareInvite to render the claim-URL CTA.
// ---------------------------------------------------------------------------

const AUTO_SHARE_INVITE_TTL_DAYS = 90;

/** True when a link's `expires_at` has passed (an unreadable date is treated as still live — never closed on a guess). */
export function isPastExpiry(expiresAt: string | null | undefined, nowMs: number): boolean {
  if (!expiresAt) return false;
  const at = new Date(expiresAt).getTime();
  return Number.isFinite(at) && at <= nowMs;
}

function computeAutoShareExpiresAt(): string {
  return new Date(Date.now() + AUTO_SHARE_INVITE_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Idempotently ensures an `auto_share_link` invite exists for an
 * event_vendors row. Returns the invite (existing or freshly-created)
 * so the caller can build the claim URL. The partial unique index
 * `vendor_invites_auto_share_live_unique` guarantees at most one pending
 * row per event_vendors id, so this is safe to call repeatedly.
 *
 * Schema gating: caller MUST verify the parent event_vendors row with
 * `canInviteSupplier()` (lib/supplier-invite-eligibility.ts) before calling. The DB doesn't enforce that linkage —
 * `vendor_id` on vendor_invites is just an FK to event_vendors.vendor_id, and
 * a marketplace-linked row already has chat unlocked + a vendor_profile for
 * the vendor to log into, so an invite would be a no-op.
 *
 * ⚠ THIS PARAGRAPH IS WHERE THE DEFECT CAME FROM, so the correction is written
 * where the copies were read. Until 2026-09-03 it said the caller must verify
 * "`manual_vendor_id IS NOT NULL` AND `marketplace_vendor_id IS NULL`", and two
 * callers dutifully did — refusing 12 of 12 eligible off-platform suppliers in
 * production with a message saying they were already on Setnayan. Only the
 * second half was ever justified, by the very next clause of this sentence; the
 * first half described how manual vendors were created in 2026-06 and was never
 * a property of the question. See `lib/supplier-invite-eligibility.ts` for the
 * full measurement and for the one definition every gate now calls.
 *
 * Failure mode: if the insert fails (RLS denial, network), returns null
 * and lets the caller decide whether to surface the error. The lock
 * itself has already succeeded by the time this is called, so silent
 * fallback is the right shape (per the auto-cascade pattern in
 * finalizeVendor's existing trailing operations).
 */
export async function ensureAutoShareInvite(
  supabase: SupabaseClient,
  args: {
    eventVendorId: string;
    invitedByUserId: string;
    businessName: string;
    serviceCategory: string | null;
  },
): Promise<VendorInviteRow | null> {
  // 1. Look for an existing pending auto_share_link invite for this row.
  const { data: existing, error: readErr } = await supabase
    .from('vendor_invites')
    .select(
      'invite_id,public_id,vendor_id,invited_by_user_id,email,business_name,service_category,claim_token,status,source,sent_at,expires_at,claimed_by_user_id,claimed_vendor_profile_id,claimed_at,declined_at,revoked_at,first_opened_at',
    )
    .eq('vendor_id', args.eventVendorId)
    .eq('source', 'auto_share_link')
    .eq('status', 'pending')
    .maybeSingle();
  if (readErr) console.error('[supabase-error] lib/vendor-invites.ts · from:vendor_invites.select', readErr);
  if (readErr) {
    // RLS or transient error — don't try to insert blindly. Caller can
    // re-run on the next finalize hit.
    return null;
  }
  if (existing) {
    const row = existing as VendorInviteRow;
    // ⏳ A LIVE LINK PAST ITS DAYS IS NOT HANDED OUT AGAIN (supplier growth walk, 13 Dec 2026). Expiry is lazy — only
    // opening the link flips it (`fetchClaimLandingByToken`) — so a link nobody opened stayed `pending` for ever and the
    // couple's Share kept sending a link that opens on "This invite link has expired". It is closed here, under the
    // couple's own write policy, and a fresh one is made below (the live-unique index frees as soon as it is closed).
    if (!isPastExpiry(row.expires_at, Date.now())) return row;
    const { error: closeErr } = await supabase
      .from('vendor_invites')
      .update({ status: 'expired' })
      .eq('invite_id', row.invite_id)
      .eq('status', 'pending');
    if (closeErr) {
      console.error('[supabase-error] lib/vendor-invites.ts · from:vendor_invites.update (expire stale link)', closeErr);
      return null;
    }
  }

  // 1b. THEY ALREADY JOINED. Since 2026-10-20 a claimed record stays unbonded
  //     (no shop on the row) until the couple approves the supplier's access, so
  //     `canInviteSupplier` still reads "no account" in that window. A second
  //     link would let someone else claim the same record — mint nothing.
  const { data: claimed, error: claimedErr } = await supabase
    .from('vendor_invites')
    .select('invite_id')
    .eq('vendor_id', args.eventVendorId)
    .eq('status', 'claimed')
    .limit(1);
  if (claimedErr) {
    console.error('[supabase-error] lib/vendor-invites.ts · from:vendor_invites.select (claimed)', claimedErr);
    return null;
  }
  if ((claimed ?? []).length > 0) return null;

  // 2. Create a new pending row. Email stays NULL (host shares manually);
  //    business_name + service_category are denormalized snapshots so the
  //    claim page renders stable identity even if the host later edits
  //    the event_vendors row.
  const claimToken = generateClaimToken();
  const { data: inserted, error: insertErr } = await supabase
    .from('vendor_invites')
    .insert({
      vendor_id: args.eventVendorId,
      invited_by_user_id: args.invitedByUserId,
      email: null,
      business_name: args.businessName,
      service_category: args.serviceCategory,
      claim_token: claimToken,
      status: 'pending',
      source: 'auto_share_link',
      expires_at: computeAutoShareExpiresAt(),
    })
    .select(
      'invite_id,public_id,vendor_id,invited_by_user_id,email,business_name,service_category,claim_token,status,source,sent_at,expires_at,claimed_by_user_id,claimed_vendor_profile_id,claimed_at,declined_at,revoked_at,first_opened_at',
    )
    .single();

  if (insertErr) {
    // 23505 = unique_violation. Another concurrent finalize call may have
    // just inserted the row — re-read and return that one.
    if (insertErr.code === '23505') {
      const { data: raced } = await supabase
        .from('vendor_invites')
        .select(
          'invite_id,public_id,vendor_id,invited_by_user_id,email,business_name,service_category,claim_token,status,source,sent_at,expires_at,claimed_by_user_id,claimed_vendor_profile_id,claimed_at,declined_at,revoked_at,first_opened_at',
        )
        .eq('vendor_id', args.eventVendorId)
        .eq('source', 'auto_share_link')
        .eq('status', 'pending')
        .maybeSingle();
      return (raced as VendorInviteRow | null) ?? null;
    }
    return null;
  }
  return inserted as VendorInviteRow;
}

/**
 * Returns the most recent auto_share_link invite for an event_vendors row,
 * regardless of status. Used by the workspace page to render either:
 *   - The active claim URL CTA when status='pending'
 *   - The "Linked on {claimed_at}" status when status='claimed'
 *   - The "Invite expired/revoked" hint when status='expired'/'revoked'
 *
 * Returns null when no invite has ever been auto-created (e.g. host hasn't
 * locked this manual vendor yet, or it was created before this feature
 * landed).
 */
export async function fetchActiveAutoShareInvite(
  supabase: SupabaseClient,
  eventVendorId: string,
): Promise<VendorInviteRow | null> {
  const { data } = await supabase
    .from('vendor_invites')
    .select(
      'invite_id,public_id,vendor_id,invited_by_user_id,email,business_name,service_category,claim_token,status,source,sent_at,expires_at,claimed_by_user_id,claimed_vendor_profile_id,claimed_at,declined_at,revoked_at,first_opened_at',
    )
    .eq('vendor_id', eventVendorId)
    .eq('source', 'auto_share_link')
    .order('sent_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as VendorInviteRow | null) ?? null;
}

/**
 * Build the public-facing claim URL for a token. Centralized so the host
 * UI + email + future SMS share-helpers all produce the same shape.
 *
 * 🔗 IT OPENS THE CLAIM DOOR (controller A6, 7 Nov; owner 2026-11-06 "THE SAME DOOR, PRE-FILLED"): `/open-shop?claim=`,
 * the redesigned sign-up door pre-filled from the couple's record — never the bare `/signup?as=vendor`. A link that is
 * no longer pending is sent on to `/vendor/claim/<token>`, whose dead ends say why; links printed before this change
 * still open that page, whose "Claim & sign up" opens the same door.
 */
export function buildClaimUrl(token: string): string {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com';
  return `${appUrl.replace(/\/$/, '')}${claimDoorHref(token)}`;
}

// ---------------------------------------------------------------------------
// Email lookup — does an email already run a Setnayan vendor account?
// ---------------------------------------------------------------------------

/**
 * 🔒 `admin` MUST BE THE SERVICE-ROLE CLIENT (20271221366210).
 *
 * A shop's `contact_email` is no longer SELECT-able by `anon` or
 * `authenticated` — not even inside a WHERE, because Postgres checks the column
 * privilege for a filter exactly as for a projection, and PostgREST then refuses
 * the WHOLE statement. So this lookup runs on the service role, and because the
 * service role is outside every RLS rule, the two rules the session used to get
 * for free are written out here instead:
 *
 *   · WHICH shops — only the ones `vendor_profiles_public_read` admits to a
 *     stranger (public_visibility = verified AND verification_state = verified).
 *     A hidden or unverified shop's existence is not confirmed to a couple who
 *     guesses its email.
 *   · WHAT it answers — the shop's id and name, never the email itself.
 *
 * And the email is matched EXACTLY (case-insensitive): `%` and `_` are ILIKE
 * wildcards, so an unescaped `a%` would turn this into a letter-by-letter
 * oracle for every verified shop's address.
 */
export async function lookupExistingVendorByEmail(
  admin: SupabaseClient,
  email: string,
): Promise<{ vendor_profile_id: string; business_name: string } | null> {
  const wanted = email.trim();
  if (!wanted) return null;
  const { rows, error } = await rowsAtAddress(
    admin
      .from('vendor_profiles')
      .select('vendor_profile_id,business_name,contact_email')
      .eq('public_visibility', 'verified')
      .eq('verification_state', 'verified'),
    'contact_email',
    wanted,
  );
  if (error) {
    // Checked, not swallowed: a refused read here used to look exactly like
    // "no such shop". Callers treat null as "not on Setnayan", which is the
    // same answer they gave before this lookup existed, so degrade — loudly.
    // eslint-disable-next-line no-console
    console.error('[lookupExistingVendorByEmail] read failed', { code: error.code, message: error.message });
    return null;
  }
  const shop = rows[0];
  if (!shop) return null;
  return {
    vendor_profile_id: shop.vendor_profile_id as string,
    business_name: shop.business_name as string,
  };
}

/**
 * 🎁 THE SETNAYAN INVITE THIS SHOP WAS CLAIMED FROM — its offer columns, or null when the shop did not come from one
 * (or the read was refused: logged, and the pages then simply say nothing about an invite — never a false gift).
 * Service role: an admin invite has no couple, so no browser policy reaches it; the shop id comes from the
 * caller's own resolved shop. Read by Your details ("from your invite") and the Plan page (the gift's end).
 */
export async function readClaimedTeamInvite(
  admin: SupabaseClient,
  vendorProfileId: string,
): Promise<{ offer_tier: string | null; offer_until: string | null; offer_photo_allowance: number | null } | null> {
  if (!vendorProfileId) return null;
  const { data, error } = await admin
    .from('vendor_invites')
    .select('offer_tier, offer_until, offer_photo_allowance')
    .eq('claimed_vendor_profile_id', vendorProfileId)
    .eq('source', 'admin')
    .eq('status', 'claimed')
    .order('claimed_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error('[supabase-error] vendor-invites · readClaimedTeamInvite', error);
    return null;
  }
  return (data as { offer_tier: string | null; offer_until: string | null; offer_photo_allowance: number | null } | null) ?? null;
}
