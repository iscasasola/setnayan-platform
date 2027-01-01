import 'server-only';

/**
 * THE CLAIM LINK'S SERVER STEPS — run by the claim's finalize page and the first-card page, after those pages have read
 * who is signed in and which shop is theirs. The person and the shop arrive as arguments, so these are server steps,
 * never actions (`lib/vendor-invite-actions.ts` keeps the ones a form presses).
 */

import { createAdminClient } from '@/lib/supabase/admin';
import { emitNotification } from '@/lib/notification-emit';
import { routes } from '@/lib/routes';


// ---------------------------------------------------------------------------
// Internal helper: atomically link a claimed invite to its parent event_vendors
// row and insert the auto-follow. Called from the signup-from-claim flow
// once the new vendor_profiles row exists. Uses the admin client because
// the signup flow runs as the freshly-created vendor (which has no read
// access to the original couple's event_vendors row).
// ---------------------------------------------------------------------------

export async function applyClaimAutoLink(args: {
  claimToken: string;
  claimedByUserId: string;
  claimedVendorProfileId: string;
}): Promise<
  | { ok: true; vendorId: string; coupleUserIds: string[]; accessRequestId: string | null }
  | { ok: false; code: string; message: string }
> {
  const admin = createAdminClient();

  // 1. Look up the invite.
  const { data: invite, error: invErr } = await admin
    .from('vendor_invites')
    .select('invite_id,vendor_id,invited_by_user_id,status,expires_at,business_name')
    .eq('claim_token', args.claimToken)
    .maybeSingle();
  if (invErr || !invite) {
    return {
      ok: false,
      code: 'INVITE_NOT_FOUND',
      message: invErr?.message ?? 'Claim token does not match any invite.',
    };
  }
  if (invite.status !== 'pending') {
    return {
      ok: false,
      code: 'INVITE_NOT_PENDING',
      message: `Invite is ${invite.status}, can't claim.`,
    };
  }
  if (new Date(invite.expires_at as string).getTime() <= Date.now()) {
    const { error: expireErr } = await admin
      .from('vendor_invites')
      .update({ status: 'expired' })
      .eq('invite_id', invite.invite_id);
    if (expireErr) console.error('[vendor-invite-actions] marking an expired invite failed:', expireErr);
    return { ok: false, code: 'INVITE_EXPIRED', message: 'This invite link has expired.' };
  }

  // 2. ASK FOR ACCESS — never take it (owner 2026-10-20, DECISION_LOG "A
  //    CLAIMED SUPPLIER ARRIVES BOOKED IF PAID, ASKS FOR ACCESS ON ITS OWN…":
  //    *"access to the event is automatic but has an approval"*).
  //
  //    🔒 THE CLAIM NO LONGER BONDS THE COUPLE'S RECORD TO THE SHOP. Every
  //    supplier-side read of the event finds the supplier through
  //    `event_vendors.marketplace_vendor_id`; writing it here handed a record the
  //    couple had marked booked its category's access before anyone approved.
  //    The claim raises ONE pending ask (`claim_ask_for_access`, migration
  //    20271280900282); the couple's Approve runs the bond — the merge-aware
  //    `claim_link_record_to_shop`, the sibling pass, a coordinator's host-level
  //    seat — inside `answer_claim_access_request`. Nothing before that.
  //    The ask refuses a record already bonded to a DIFFERENT shop (the shipped
  //    re-point guard), so a second claimer is still turned away here.
  //
  // 2a. 🔒 THE LINK IS SPENT ONCE, AND FIRST (supplier-invite walk, 12 Dec 2026). The pending check above is a
  //     read; two people opening a forwarded link at the same moment both passed it, both raised the ask (the
  //     second got the FIRST one's ask back), and the last unconditional write won `claimed_by_user_id`. The
  //     couple's Approve then refused ("no claim stands behind this ask") and nobody got in. The claim is now one
  //     conditional write — only a row still `pending` flips — so exactly one person wins, before any ask exists.
  const { data: spent, error: inviteErr } = await admin
    .from('vendor_invites')
    .update({
      status: 'claimed',
      claimed_at: new Date().toISOString(),
      claimed_by_user_id: args.claimedByUserId,
      claimed_vendor_profile_id: args.claimedVendorProfileId,
    })
    .eq('invite_id', invite.invite_id)
    .eq('status', 'pending')
    .select('invite_id');
  if (inviteErr) return { ok: false, code: 'MARK_CLAIMED_FAILED', message: inviteErr.message };
  if (!spent || spent.length === 0) {
    return { ok: false, code: 'INVITE_NOT_PENDING', message: 'This link was already used.' };
  }

  // 2b. The ask, for the one claimer who won. If it is refused (the record is bonded to another shop), the link is
  //     handed back — still pending, still theirs to retry — rather than left spent with no ask behind it.
  const { data: askId, error: askErr } = await admin.rpc('claim_ask_for_access', {
    p_record_vendor_id: invite.vendor_id,
    p_vendor_profile_id: args.claimedVendorProfileId,
    p_user_id: args.claimedByUserId,
  });
  if (askErr) {
    // The ask may have committed even though the reply failed. Hand the link back ONLY when no ask from this
    // claimer stands on the record — else a second claimer could inherit the first one's ask. (Controller, #9022.)
    const { data: standing, error: standingErr } = await admin
      .from('event_access_requests')
      .select('request_id')
      .eq('event_vendor_id', invite.vendor_id)
      .eq('kind', 'claim')
      .eq('requester_user_id', args.claimedByUserId)
      .limit(1);
    if (standingErr || (standing ?? []).length > 0) {
      return { ok: false, code: 'ASK_FAILED', message: askErr.message };
    }
    const { error: handBackErr } = await admin
      .from('vendor_invites')
      .update({ status: 'pending', claimed_at: null, claimed_by_user_id: null, claimed_vendor_profile_id: null })
      .eq('invite_id', invite.invite_id)
      .eq('status', 'claimed')
      .eq('claimed_by_user_id', args.claimedByUserId);
    if (handBackErr) console.error('[vendor-invite-actions] handing the invite back failed:', handBackErr);
    return { ok: false, code: 'ASK_FAILED', message: askErr.message };
  }
  const accessRequestId = typeof askId === 'string' && askId ? askId : null;

  // 4. Auto-insert vendor_follows for EVERY couple member of this event
  // (per 0019 § Booking-implies-follow auto-insert). Both partners get
  // the follow row so either can open the Message thread.
  const { data: parent } = await admin
    .from('event_vendors')
    .select('event_id')
    .eq('vendor_id', invite.vendor_id)
    .maybeSingle();

  let coupleUserIds: string[] = [];
  if (parent?.event_id) {
    const { data: members } = await admin
      .from('event_members')
      .select('user_id')
      .eq('event_id', parent.event_id)
      .eq('member_type', 'couple');
    coupleUserIds = (members ?? [])
      .map((m) => m.user_id as string)
      .filter(Boolean);

    if (coupleUserIds.length > 0) {
      const rows = coupleUserIds.map((uid) => ({
        follower_user_id: uid,
        vendor_profile_id: args.claimedVendorProfileId,
      }));
      const { error: followErr } = await admin
        .from('vendor_follows')
        .upsert(rows, {
          onConflict: 'follower_user_id,vendor_profile_id',
          ignoreDuplicates: true,
        });
      // The claim goes on without the follow, as before; the refusal is said in the log.
      if (followErr) console.error('[supabase-error] lib/vendor-claim-link.server.ts · from:vendor_follows.upsert', followErr);
    }

    // 4b. Tell the couple there is something to approve — IN THE APP, never an
    // email (owner 2026-10-11, "we can manage without emails?"; `vendor_joined`
    // is app-only in lib/couple-supplier-notices.ts). It opens the approval.
    if (accessRequestId && coupleUserIds.length > 0) {
      const name = ((invite.business_name as string | null) ?? '').trim() || 'Your supplier';
      try {
        await Promise.all(
          coupleUserIds.map((uid) =>
            emitNotification({
              userId: uid,
              type: 'vendor_joined',
              title: `${name} joined from your link`,
              body: 'Approve books them and lets them into your event.',
              relatedUrl: routes.dashboard.accessRequests(parent.event_id as string),
              eventId: parent.event_id as string,
            }),
          ),
        );
      } catch (e) {
        console.warn('[claim] vendor_joined (approval) notify skipped:', e);
      }
    }

    // 5. Upsert a chat_thread so the vendor's /vendor-dashboard/bookings
    // surface shows the event immediately on first login. The
    // chat_threads UNIQUE (event_id, vendor_profile_id) lets us safely
    // upsert without race conditions on multi-host events. RLS allows
    // both sides to read once the row exists (chat_threads_member_read
    // in 20260513130000_iteration_0019_communications.sql); the admin
    // client used here bypasses RLS for the insert itself.
    //
    // Without this, the vendor lands on /vendor-dashboard, sees only the
    // profile-completion prompts, and has no path back to the event
    // they just claimed until the host sends them the first chat
    // message. Pre-seeding the thread closes that gap — the vendor
    // sees the booking under "Upcoming events" via fetchVendorThreads.
    //
    // The thread is created with NO messages — chat_messages.thread_id
    // is the actual conversation, which stays empty until either side
    // posts the first message. The empty thread is acceptable: vendor
    // bookings page renders a "Say hello" empty state, and the host
    // sees the thread show up in their /messages list with a "No
    // messages yet" pill. Standard 0019 communications shape.
    const { error: threadErr } = await admin
      .from('chat_threads')
      .upsert(
        {
          event_id: parent.event_id as string,
          vendor_profile_id: args.claimedVendorProfileId,
          created_by_user_id: args.claimedByUserId,
        },
        { onConflict: 'event_id,vendor_profile_id', ignoreDuplicates: true },
      );
    // The claim goes on without the chat row, as before; the refusal is said in the log.
    if (threadErr) console.error('[supabase-error] lib/vendor-claim-link.server.ts · from:chat_threads.upsert', threadErr);

    // (6. The flat 1-token claim burn — `claim_unlock_vendor_event` — is gone,
    // 2026-11-05: the token balance is RETIRED (2026-05-11), so it could only
    // fail or spend a leftover retired token. The supplier's unlock row is
    // written for free right after this returns, by finalize's
    // `seatClaimedCoupleAsCustomer` → `unlock_vendor_event_free`.)
  }

  return { ok: true, vendorId: invite.vendor_id as string, coupleUserIds, accessRequestId };
}


// ---------------------------------------------------------------------------
// PR-C — guided first-service setup for a claimed off-platform vendor.
//
// After a manually-added (off-platform) vendor scans the couple's claim QR,
// signs up, and runs applyClaimAutoLink, we route them into the EXISTING
// services-creation wizard carrying the claim token. When they create their
// first service, registerClaimedServiceToCouple links that new service back to
// the couple's plan (event_vendors.service_id) — the same column a marketplace
// pick stamps. This closes the loop: the couple sees the vendor's real service
// card where their manual placeholder used to be.
// ---------------------------------------------------------------------------

/**
 * Resolve a CLAIMED invite by its claim_token, for the guided first-service
 * surface. Returns just the fields the banner + registration need. Uses the
 * admin client — the parent event_vendors / events rows are couple-owned and
 * the freshly-created vendor has no RLS read on them.
 *
 * Returns null on any miss (unknown token, not-claimed, admin-source with no
 * event). Never throws — the wizard must render even if the claim context is
 * stale (the vendor can still build a service, it just won't auto-register).
 */
export async function resolveClaimContextForService(claimToken: string): Promise<{
  inviteId: string;
  eventVendorId: string;
  serviceCategory: string | null;
  claimedByUserId: string | null;
  claimedVendorProfileId: string | null;
  coupleDisplayName: string;
  alreadyRegistered: boolean;
} | null> {
  if (!claimToken) return null;
  const admin = createAdminClient();

  const { data: invite } = await admin
    .from('vendor_invites')
    .select(
      'invite_id,vendor_id,source,status,service_category,claimed_by_user_id,claimed_vendor_profile_id',
    )
    .eq('claim_token', claimToken)
    .maybeSingle();
  if (!invite || invite.status !== 'claimed') return null;
  // Couple/auto_share_link invites carry a parent event_vendors row; admin-
  // source ones don't (nothing to register against).
  const eventVendorId = invite.vendor_id as string | null;
  if (!eventVendorId) return null;

  const { data: parent } = await admin
    .from('event_vendors')
    .select('vendor_id,event_id,service_id')
    .eq('vendor_id', eventVendorId)
    .maybeSingle();
  if (!parent) return null;

  let coupleDisplayName = 'the couple';
  if (parent.event_id) {
    const { data: ev } = await admin
      .from('events')
      .select('display_name')
      .eq('event_id', parent.event_id as string)
      .maybeSingle();
    const name = ((ev?.display_name as string | null) ?? '').trim();
    if (name) coupleDisplayName = name;
  }

  return {
    inviteId: invite.invite_id as string,
    eventVendorId,
    serviceCategory: (invite.service_category as string | null) ?? null,
    claimedByUserId: (invite.claimed_by_user_id as string | null) ?? null,
    claimedVendorProfileId: (invite.claimed_vendor_profile_id as string | null) ?? null,
    coupleDisplayName,
    alreadyRegistered: Boolean(parent.service_id),
  };
}
