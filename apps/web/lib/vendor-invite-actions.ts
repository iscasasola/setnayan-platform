'use server';

import { onEventDate } from '@/lib/event-date-words';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { tellIfThisBookingIsAPlace } from '@/lib/place-moved.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendVendorInviteEmail } from '@/lib/email';
import { eventWordsForEvent } from '@/app/[slug]/_lib/event-words';
import { HOST_MEMBER_TYPES } from '@/app/[slug]/_lib/host-scope';
import { emitNotification } from '@/lib/notification-emit';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { buildClaimUrl, generateClaimToken, lookupExistingVendorByEmail } from '@/lib/vendor-invites';
import {
  SUPPLIER_ALREADY_HAS_ACCOUNT_MESSAGE,
  canInviteSupplier,
} from '@/lib/supplier-invite-eligibility';
import { routes } from '@/lib/routes';

// ---------------------------------------------------------------------------
// Result types
// ---------------------------------------------------------------------------

export type SendInviteResult =
  | { ok: true; mode: 'invited'; inviteId: string }
  | { ok: true; mode: 'connected'; vendorProfileId: string; businessName: string }
  | {
      ok: false;
      code:
        | 'NOT_AUTHENTICATED'
        | 'NOT_SECURED'
        | 'VENDOR_NOT_FOUND'
        | 'ALREADY_LINKED'
        | 'INVALID_EMAIL'
        | 'EXISTING_PENDING_INVITE'
        | 'INSERT_FAILED';
      message: string;
    };

export type SimpleResult =
  | { ok: true }
  | { ok: false; code: string; message: string };

// ---------------------------------------------------------------------------
// Email validation
// ---------------------------------------------------------------------------

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (!EMAIL_RE.test(trimmed)) return null;
  return trimmed;
}

const TTL_DAYS = 90;
function computeExpiresAt(): string {
  return new Date(Date.now() + TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

// ---------------------------------------------------------------------------
// Couple-side: send a fresh invite (or short-circuit to Connect if the
// invited email already runs a Setnayan vendor account).
//
// ⚠ NO CALLER TODAY (2026-08-06). Their only UI was vendors/invite-modal.tsx,
// deleted as redundant: the live "Add a contact" modal
// (_components/new-manual-vendor-modal.tsx, mounted from plan-budget-accordion
// and shortlist-categories) covers inviting a supplier via
// createManualVendorInvite, which returns a claim URL + QR the couple copies or
// shares themselves — the right shape for PH couples, who send these over
// Messenger and Viber, not email.
//
// These THREE — sendVendorInvite, revokeVendorInvite and
// connectExistingVendorProfile — are KEPT rather than deleted because emailing
// the invite directly is a capability nothing else provides;
// createManualVendorInvite does not send mail. If email invites are ever wanted
// again, mount them; do not rebuild them.
//
// 🔑 THIS SAID "these two" UNTIL 2026-09-03, WHILE GUARDING THREE. A dead-code
// sweep reached revokeVendorInvite, found a preservation note that named a
// count instead of the symbols, and could not tell whether it was covered. Name
// what you are protecting: a sweep that trusts the count deletes the odd one
// out — and a sender you cannot take back is worse than neither half.
// (Revoking is not orphaned meanwhile: admins keep their own revoke at
// app/admin/vendors/actions.ts.)
//
// ⚠ They have NO test coverage either (checked 2026-08-06), so nothing will
// tell you if they rot. Anyone re-mounting them should exercise them first.
// ---------------------------------------------------------------------------

async function sendVendorInvite(formData: FormData): Promise<SendInviteResult> {
  const vendorId = String(formData.get('vendor_id') ?? '').trim();
  const eventId = String(formData.get('event_id') ?? '').trim();
  const email = normalizeEmail(formData.get('email'));

  if (!email) {
    return { ok: false, code: 'INVALID_EMAIL', message: 'Enter a valid email address.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false,
      code: 'NOT_AUTHENTICATED',
      message: 'Sign in to invite suppliers.',
    };
  }
  // Anon-draft guard: inviting a vendor emails them and pulls them into a thread
  // where the couple identity would degrade to a placeholder. Require securing
  // the account first.
  if (user.is_anonymous) {
    return {
      ok: false,
      code: 'NOT_SECURED',
      message: 'Secure your account first to invite suppliers.',
    };
  }

  // Read the parent event_vendors row (RLS scopes to current couple's events).
  const { data: parent, error: parentErr } = await supabase
    .from('event_vendors')
    .select('vendor_id,event_id,vendor_name,category,marketplace_vendor_id')
    .eq('vendor_id', vendorId)
    .maybeSingle();
  if (parentErr || !parent) {
    return {
      ok: false,
      code: 'VENDOR_NOT_FOUND',
      message: 'Supplier not found or not accessible.',
    };
  }
  // The fifth gate on "may this supplier be invited?", and the one that was
  // ALREADY RIGHT — it asks only about the account. It now asks through the
  // shared predicate so there is one definition rather than one correct copy
  // and three that drifted. Its message was also the only TRUE use of that
  // sentence: here it fires precisely when the supplier does have an account.
  if (!canInviteSupplier(parent)) {
    return {
      ok: false,
      code: 'ALREADY_LINKED',
      message: SUPPLIER_ALREADY_HAS_ACCOUNT_MESSAGE,
    };
  }

  // Already-on-Setnayan short-circuit: if the email matches an existing
  // vendor account, surface the Connect path instead of creating an invite.
  // Service role: a shop's contact email is not session-readable (20271221366210).
  const existing = await lookupExistingVendorByEmail(createAdminClient(), email);
  if (existing) {
    return {
      ok: true,
      mode: 'connected',
      vendorProfileId: existing.vendor_profile_id,
      businessName: existing.business_name,
    };
  }

  const claimToken = generateClaimToken();
  const { data: inserted, error: insertErr } = await supabase
    .from('vendor_invites')
    .insert({
      vendor_id: parent.vendor_id,
      invited_by_user_id: user.id,
      email,
      business_name: parent.vendor_name,
      service_category: parent.category,
      claim_token: claimToken,
      status: 'pending',
      expires_at: computeExpiresAt(),
    })
    .select('invite_id')
    .single();

  if (insertErr) {
    // 23505 = unique_violation on the partial index — there's already a
    // pending invite for this (vendor_id, email).
    if (insertErr.code === '23505') {
      return {
        ok: false,
        code: 'EXISTING_PENDING_INVITE',
        message:
          'A pending invite already exists for this email. Revoke it first, then re-send.',
      };
    }
    return { ok: false, code: 'INSERT_FAILED', message: insertErr.message };
  }

  // Fire the email. Best-effort: if Resend isn't configured, the row
  // already lives in the DB and the couple can still revoke / re-send.
  // The claim door, through the ONE builder (A6) — the same address the couple's QR and Share carry.
  const claimUrl = buildClaimUrl(claimToken);
  await sendVendorInviteEmail({
    to: email,
    businessName: parent.vendor_name,
    coupleDisplayName: await resolveCoupleDisplayName(supabase, parent.event_id),
    serviceCategory: parent.category as string,
    onDate: await eventDateSentence(supabase, parent.event_id),
    claimUrl,
    eventWord: (await eventWordsForEvent(parent.event_id).catch(() => null))?.eventWord,
  });

  if (eventId) revalidatePath(`/dashboard/${eventId}/vendors`);
  return { ok: true, mode: 'invited', inviteId: inserted.invite_id as string };
}

// ---------------------------------------------------------------------------
// Couple-side: revoke a pending invite.
// ---------------------------------------------------------------------------

// Called from a <form action> on the vendors page — returns void so it
// satisfies React's form-action signature. Errors fall through to console
// (the row just keeps its 'pending' state on failure, which is also what
// the couple sees in the UI).
async function revokeVendorInvite(formData: FormData): Promise<void> {
  const inviteId = String(formData.get('invite_id') ?? '').trim();
  const eventId = String(formData.get('event_id') ?? '').trim();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  const { error } = await supabase
    .from('vendor_invites')
    .update({ status: 'revoked', revoked_at: new Date().toISOString() })
    .eq('invite_id', inviteId)
    .eq('status', 'pending');
  if (error) {
    console.error('[vendor-invite-actions] revoke failed:', error);
    return;
  }
  if (eventId) revalidatePath(`/dashboard/${eventId}/vendors`);
}

// ---------------------------------------------------------------------------
// Couple-side: confirm the Already-on-Setnayan Connect path. Atomically:
//  • write event_vendors.marketplace_vendor_id ← existing vendor_profile_id
//  • insert a vendor_follows row per 0019 § Booking-implies-follow
//  • mark no invite (Connect path skips vendor_invites entirely)
// ---------------------------------------------------------------------------

async function connectExistingVendorProfile(
  formData: FormData,
): Promise<SimpleResult> {
  const vendorId = String(formData.get('vendor_id') ?? '').trim();
  const eventId = String(formData.get('event_id') ?? '').trim();
  const vendorProfileId = String(formData.get('vendor_profile_id') ?? '').trim();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, code: 'NOT_AUTHENTICATED', message: 'Sign in to connect suppliers.' };
  }
  // Anon-draft guard: connecting links the couple to a real vendor profile
  // (follow + chat unlock) — a vendor-contact surface where the couple identity
  // would degrade to a placeholder. Require securing the account first, mirroring
  // sendVendorInvite above.
  if (user.is_anonymous) {
    return {
      ok: false,
      code: 'NOT_SECURED',
      message: 'Secure your account first to connect suppliers.',
    };
  }

  await tellIfThisBookingIsAPlace(vendorId);
  const { error: linkErr } = await supabase
    .from('event_vendors')
    .update({ marketplace_vendor_id: vendorProfileId })
    .eq('vendor_id', vendorId);
  if (linkErr) return { ok: false, code: 'LINK_FAILED', message: linkErr.message };

  // Auto-insert vendor_follows per 0019 § Booking-implies-follow auto-insert.
  // Idempotent — onConflict ignoreDuplicates handles re-runs.
  await supabase.from('vendor_follows').upsert(
    {
      follower_user_id: user.id,
      vendor_profile_id: vendorProfileId,
    },
    { onConflict: 'follower_user_id,vendor_profile_id', ignoreDuplicates: true },
  );

  if (eventId) revalidatePath(`/dashboard/${eventId}/vendors`);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Vendor-side: decline an invite from the claim page (no auth — token IS
// the access gate, same as the read).
// ---------------------------------------------------------------------------

// Called from a <form action> on the public claim page — returns void
// via redirect(). Same-route redirect forces Next.js to re-render the
// page; the now-declined invite renders its terminal "Declined" surface.
export async function declineVendorInviteByToken(formData: FormData): Promise<void> {
  const token = String(formData.get('claim_token') ?? '').trim();
  if (!token) return;
  const admin = createAdminClient();
  // The row back, so a zero-row update (already declined, claimed, run out)
  // never tells anybody anything.
  const { data: declined, error } = await admin
    .from('vendor_invites')
    .update({ status: 'declined', declined_at: new Date().toISOString() })
    .eq('claim_token', token)
    .eq('status', 'pending')
    .select('vendor_id, business_name');
  if (error) {
    console.error('[vendor-invite-actions] decline failed:', error);
  }
  const row = (declined ?? [])[0] as { vendor_id: string | null; business_name: string | null } | undefined;
  if (row?.vendor_id) await tellCoupleTheirLinkWasDeclined(admin, row.vendor_id, row.business_name);
  redirect(`/vendor/claim/${token}`);
}

/**
 * THE COUPLE IS TOLD WHEN THE SUPPLIER DECLINES THEIR LINK (owner 2026-10-10,
 * "4-6 do as you recommend": the couple IS told when the supplier declines or
 * never opens the link). In the app only — the type is not on the email
 * allowlist (owner 2026-10-11: no new emails). EVERY HOST of the event —
 * owner 2026-11-06, verbatim: "all hosts get the notification" — so the
 * coordinator is told too, not only the couple. "Host" is `HOST_MEMBER_TYPES`
 * (host-scope.ts), never a list of our own. Fail-soft: the decline itself
 * already stands; the couple's row also says it on every visit
 * (`lib/supplier-invite-status.ts`).
 */
async function tellCoupleTheirLinkWasDeclined(
  admin: ReturnType<typeof createAdminClient>,
  eventVendorId: string,
  businessName: string | null,
): Promise<void> {
  try {
    const { data: ev } = await admin
      .from('event_vendors')
      .select('event_id, vendor_name')
      .eq('vendor_id', eventVendorId)
      .maybeSingle();
    const eventId = (ev?.event_id as string | null) ?? null;
    if (!eventId) return;
    const name = ((ev?.vendor_name as string | null) ?? businessName ?? '').trim() || 'Your supplier';
    const { data: members } = await admin
      .from('event_members')
      .select('user_id')
      .eq('event_id', eventId)
      .in('member_type', [...HOST_MEMBER_TYPES]);
    const hostUserIds = [...new Set((members ?? []).map((m) => m.user_id as string).filter(Boolean))];
    await Promise.all(
      hostUserIds.map((uid) =>
        emitNotification({
          userId: uid,
          type: 'vendor_invite_declined',
          title: `${name} declined your link`,
          body: 'They said they are not this supplier. Their record is still yours.',
          relatedUrl: routes.dashboard.vendors.index(eventId),
          eventId,
        }),
      ),
    );
  } catch (e) {
    console.warn('[claim] vendor_invite_declined notify skipped:', e);
  }
}

export type RegisterClaimedServiceResult =
  | { ok: true; registered: boolean; reason?: 'already_registered' | 'category_mismatch' }
  | { ok: false; code: string; message: string };

/**
 * Cross-actor link: stamp the couple's event_vendors.service_id with the
 * service the claimed vendor just created. Runs as the vendor; the target row
 * is COUPLE-owned (couple-RLS) so the write MUST use the admin client.
 *
 * IDENTITY IS DERIVED FROM THE SESSION, NOT THE CALLER. This function is
 * exported from a 'use server' module, so Next.js could expose it as a server-
 * action endpoint a client invokes with arbitrary args. We therefore resolve
 * the calling user from the auth cookie and the vendor profile from THAT user
 * (fetchOwnVendorProfile) — the caller only supplies the claim token and the
 * just-created service id, both of which are re-verified below. There is no
 * caller-supplied user/profile id to forge.
 *
 * SECURITY CHAIN (all must hold, or we refuse the write):
 *   1. There is an authenticated session → a vendor_profile for that user.
 *   2. The invite identified by claimToken is in status 'claimed'.
 *   3. invite.claimed_by_user_id === the session user's id
 *      (the signed-in user actually owns this claim).
 *   4. invite.claimed_vendor_profile_id === the session user's vendor profile
 *      (the claim resolved to THIS profile).
 *   5. event_vendors.marketplace_vendor_id === the session user's vendor profile
 *      (the couple's row is already linked to this exact vendor profile — the
 *      auto-link step established this; it's the couple↔vendor bond that proves
 *      the couple invited THIS vendor).
 *   6. The candidate vendor_service belongs to the session user's vendor profile
 *      (a vendor can only register its OWN service).
 *
 * Together these guarantee a vendor can only ever link to a couple who actually
 * invited them, with a service they actually own.
 *
 * IDEMPOTENT: if event_vendors.service_id is already set, we DO NOT clobber it
 * — we return { registered: false, reason: 'already_registered' } so a retry /
 * double-submit is a safe no-op (the couple may have hand-picked a different
 * service in the meantime).
 */
export async function registerClaimedServiceToCouple(args: {
  claimToken: string;
  vendorServiceId: string;
}): Promise<RegisterClaimedServiceResult> {
  // (1) Session-derived identity — never trust caller-supplied ids.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, code: 'NOT_AUTHENTICATED', message: 'Sign in first.' };
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) {
    return { ok: false, code: 'NO_VENDOR_PROFILE', message: 'No supplier profile for this user.' };
  }
  const vendorProfileId = profile.vendor_profile_id;

  const admin = createAdminClient();

  // (2)(3)(4) Invite must be claimed BY this user TO this vendor profile.
  const { data: invite, error: invErr } = await admin
    .from('vendor_invites')
    .select('invite_id,vendor_id,status,service_category,claimed_by_user_id,claimed_vendor_profile_id')
    .eq('claim_token', args.claimToken)
    .maybeSingle();
  if (invErr) return { ok: false, code: 'INVITE_LOOKUP_FAILED', message: invErr.message };
  if (!invite) return { ok: false, code: 'INVITE_NOT_FOUND', message: 'Claim not found.' };
  if (invite.status !== 'claimed') {
    return { ok: false, code: 'INVITE_NOT_CLAIMED', message: 'This claim is not active.' };
  }
  if (invite.claimed_by_user_id !== user.id) {
    return { ok: false, code: 'NOT_CLAIM_OWNER', message: 'This claim is not yours.' };
  }
  if (invite.claimed_vendor_profile_id !== vendorProfileId) {
    return {
      ok: false,
      code: 'PROFILE_MISMATCH',
      message: 'This claim resolved to a different supplier profile.',
    };
  }
  const eventVendorId = invite.vendor_id as string | null;
  if (!eventVendorId) {
    return { ok: false, code: 'NO_PARENT_ROW', message: 'Nothing to register against.' };
  }

  // (6) The service must belong to this vendor profile.
  const { data: svc } = await admin
    .from('vendor_services')
    .select('vendor_service_id,category')
    .eq('vendor_service_id', args.vendorServiceId)
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  if (!svc) {
    return { ok: false, code: 'SERVICE_NOT_OWNED', message: 'That service is not yours.' };
  }

  // (7) The service's category must match the category the couple invited this
  //     vendor for. A vendor who hand-navigates to /services/new/<other-cat>?
  //     claim=<token> can create a real, owned service in the WRONG category;
  //     linking it into the couple's plan row would silently mis-categorize the
  //     booking. We skip (best-effort, consistent with the idempotent path) the
  //     cross-actor write rather than throwing — the service still exists for the
  //     vendor; it just isn't auto-registered to this claim.
  const inviteCategory = (invite.service_category as string | null) ?? null;
  const svcCategory = (svc.category as string | null) ?? null;
  if (inviteCategory && svcCategory !== inviteCategory) {
    return { ok: true, registered: false, reason: 'category_mismatch' };
  }

  // (5) The couple's row must already be linked to THIS vendor profile, and
  //     not already carry a service_id (idempotency / don't-clobber).
  const { data: parent, error: parentErr } = await admin
    .from('event_vendors')
    .select('vendor_id,event_id,marketplace_vendor_id,service_id')
    .eq('vendor_id', eventVendorId)
    .maybeSingle();
  if (parentErr) return { ok: false, code: 'PARENT_LOOKUP_FAILED', message: parentErr.message };
  if (!parent) return { ok: false, code: 'PARENT_NOT_FOUND', message: 'Couple row not found.' };
  // Since 2026-10-20 the claim leaves the record UNBONDED until the couple
  // approves the supplier's access (`applyClaimAutoLink` step 2), so a fresh
  // claimant's record still reads null here. The invite checks above (claimed BY
  // this user, TO this shop) are the proof the couple invited them; a record
  // bonded to a DIFFERENT shop is still refused.
  if (parent.marketplace_vendor_id != null && parent.marketplace_vendor_id !== vendorProfileId) {
    return {
      ok: false,
      code: 'LINK_MISMATCH',
      message: 'The couple is not linked to this supplier profile.',
    };
  }
  if (parent.service_id) {
    // Already registered (this run, a prior retry, or a couple hand-pick) —
    // never clobber an existing pick.
    return { ok: true, registered: false, reason: 'already_registered' };
  }

  // All checks pass — stamp the link. The .is('service_id', null) guard makes
  // the write itself idempotent against a concurrent register racing us, and
  // the .eq('marketplace_vendor_id', …) re-asserts the couple↔vendor bond at
  // write time (so a couple re-linking to a different vendor mid-flight can't
  // be silently overwritten).
  const { data: updated, error: updErr } = await admin
    .from('event_vendors')
    .update({ service_id: args.vendorServiceId })
    .eq('vendor_id', eventVendorId)
    .or(`marketplace_vendor_id.is.null,marketplace_vendor_id.eq.${vendorProfileId}`)
    .is('service_id', null)
    .select('vendor_id')
    .maybeSingle();
  if (updErr) return { ok: false, code: 'LINK_WRITE_FAILED', message: updErr.message };
  if (!updated) {
    // A racing register won → treat as already-registered, not an error.
    return { ok: true, registered: false, reason: 'already_registered' };
  }

  // The couple's plan row just upgraded from a manual placeholder to the
  // vendor's real service card. Refresh the couple's vendors page so they see
  // the upgraded vendor instead of the stale placeholder. revalidatePath is a
  // no-op-if-nothing-to-do call and never throws in a request context (this
  // runs inside the service-create server action), so it's safe here. Best-
  // effort: wrapped so a revalidation hiccup never turns a successful link into
  // a failure the vendor sees.
  const eventId = (parent.event_id as string | null) ?? null;
  if (eventId) {
    try {
      revalidatePath(`/dashboard/${eventId}/vendors`, 'layout');
    } catch (e) {
      console.warn('[claim] revalidate couple vendors page skipped:', e);
    }

    // Notify the couple that their vendor joined + linked a service. Uses the
    // existing `vendor_joined` type ("couple: an invited vendor claimed their
    // profile" — notifications.ts §NotificationType) via emitNotification, which
    // fails soft and is NOT on the email allowlist, so this is an in-app
    // notice only (never a push either — this comment used to say
    // "in-app/push"). Owner 2026-10-11: we manage without new emails. Fan out
    // to every couple member of the event (both partners), mirroring the
    // auto-follow fan-out in applyClaimAutoLink.
    try {
      const { data: members } = await admin
        .from('event_members')
        .select('user_id')
        .eq('event_id', eventId)
        .eq('member_type', 'couple');
      const coupleUserIds = (members ?? [])
        .map((m) => m.user_id as string)
        .filter(Boolean);
      await Promise.all(
        coupleUserIds.map((uid) =>
          emitNotification({
            userId: uid,
            type: 'vendor_joined',
            title: 'Your supplier joined Setnayan',
            body: 'A supplier you added has linked their service to your plan.',
            relatedUrl: routes.dashboard.vendors.index(eventId),
            // Named, not left to be worked out of the URL: the notice belongs
            // to this event, and its email states the event and the date.
            eventId,
          }),
        ),
      );
    } catch (e) {
      console.warn('[claim] vendor_joined notify skipped:', e);
    }
  }

  return { ok: true, registered: true };
}

// ---------------------------------------------------------------------------
// Helpers — pull display-friendly strings for the invite email.
// ---------------------------------------------------------------------------

async function resolveCoupleDisplayName(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
): Promise<string> {
  const { data } = await supabase
    .from('events')
    .select('display_name')
    .eq('event_id', eventId)
    .maybeSingle();
  const name = ((data?.display_name as string | null) ?? '').trim();
  return name || 'A Setnayan couple';
}

/** The date as the email's sentence says it: "on July 18, 2027" · "in July 2027". */
async function eventDateSentence(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
): Promise<string | null> {
  const { data } = await supabase
    .from('events')
    .select('event_date, event_date_precision')
    .eq('event_id', eventId)
    .maybeSingle();
  return onEventDate(data?.event_date as string | null, data?.event_date_precision as string | null, 'en-PH') || null;
}
