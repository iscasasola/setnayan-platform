'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { readGuestSession, setGuestSession } from '@/lib/guest-session';
import { createAdminClient } from '@/lib/supabase/admin';
import { enforceRateLimit } from '@/lib/with-rate-limit';
import { joinDoorIdent, readJoinDoorIp } from '@/lib/join-door-throttle';
import { emitNotification } from '@/lib/notification-emit';
import { envFlagEnabled } from '@/lib/env-flag';
import { routes } from '@/lib/routes';

/**
 * Guest QR self-rotation (build ④ · owner-signed 2026-07-23: rotation
 * authority includes GUESTS, self-service). Zero-account: the actor is
 * authenticated purely by their signed setnayan_guest_session cookie — the
 * server validates it, then calls the SECURITY DEFINER RPC with the admin
 * client (actor_kind='guest_self'; the RPC accepts guest_self ONLY from
 * service_role, and anon has no EXECUTE grant — mirrors the
 * papic_complete_mission cookie-validating precedent).
 *
 * FLAG: GUEST_QR_SELF_ROTATE (default OFF) — while off this action is inert
 * and the hub button never renders.
 *
 * ⚠ THIS READ AND THE ONE IN app/[slug]/page.tsx ARE A PAIR AND MUST AGREE.
 * page.tsx decides whether "Lost your QR? Get a new one" is OFFERED; this
 * decides whether pressing it WORKS. On 2026-08-09 they disagreed: page.tsx
 * had been widened to the shared reader while this line still demanded the
 * literal string 'true', so with GUEST_QR_SELF_ROTATE=TRUE a guest whose
 * invitation QR had leaked was shown the offer, typed ROTATE to confirm, and
 * got "Something went wrong" — the 'disabled' refusal renders as the generic
 * error. Both halves now read through lib/env-flag.ts, and
 * lib/env-flag.test.ts sweeps the repo for any third reader that disagrees.
 *
 * POSSESSION CHECK (always on, independent of GUEST_SESSION_TOKEN_CHECK):
 * the session's embedded qr_token must equal the guest row's CURRENT
 * qr_token. A stale session minted from an already-rotated (possibly leaked)
 * token can therefore never rotate again — only the current QR holder can.
 *
 * Rate limits: durable 3/guest/24h lives INSIDE the RPC (the real ceiling);
 * the in-memory per-IP + per-guest gates here are a cheap same-instance
 * backstop (lib/rate-limit.ts is per-instance by design).
 */

export type SelfRotateResult =
  | { ok: true }
  | { ok: false; reason: 'disabled' | 'not_signed_in' | 'rate_limited' | 'error' };

type RotateRpcResult = {
  ok: boolean;
  reason?: string;
  qr_token?: string;
  rotated_at?: string;
};

export async function rotateMyGuestQr(slug: string): Promise<SelfRotateResult> {
  if (!envFlagEnabled(process.env.GUEST_QR_SELF_ROTATE)) {
    return { ok: false, reason: 'disabled' };
  }

  const session = await readGuestSession();
  if (!session) return { ok: false, reason: 'not_signed_in' };

  // 📶 DURABLE BACKSTOPS (event-day L1·8) — the bare in-memory limiter counted
  // per warm serverless instance only. The guest's own 3 a day is unchanged.
  // The CONNECTION's was 10 an hour for one address; counted for real across
  // instances that would refuse the 11th guest at a venue sharing one Wi-Fi, so
  // it is sized for a room (100 an hour, per event) and keyed on a salted hash
  // of the address (`joinDoorIdent`), never the raw IP. The RPC keeps its own
  // durable limit as well.
  const hdrs = await headers();
  const ip = readJoinDoorIp(hdrs);
  const [ipGate, guestGate] = await Promise.all([
    enforceRateLimit('guest_qr_rotate_ip', joinDoorIdent(session.event_id, ip), { limit: 100, windowSecs: 60 * 60 }),
    enforceRateLimit('guest_qr_rotate_guest', session.guest_id, { limit: 3, windowSecs: 24 * 60 * 60 }),
  ]);
  if (!ipGate.ok || !guestGate.ok) return { ok: false, reason: 'rate_limited' };

  const admin = createAdminClient();

  // Possession check — only a session minted from the CURRENT token may rotate.
  const { data: guest, error: guestErr } = await admin
    .from('guests')
    .select('guest_id, event_id, qr_token, display_name, first_name')
    .eq('guest_id', session.guest_id)
    .is('deleted_at', null)
    .maybeSingle();
  if (guestErr) return { ok: false, reason: 'error' };
  if (!guest || guest.event_id !== session.event_id || guest.qr_token !== session.qr_token) {
    return { ok: false, reason: 'not_signed_in' };
  }

  const { data: rpcData, error: rpcError } = await admin.rpc('rotate_guest_qr_token', {
    p_guest_id: session.guest_id,
    p_actor_kind: 'guest_self',
  });
  if (rpcError) return { ok: false, reason: 'error' };
  const res = rpcData as RotateRpcResult | null;
  if (!res?.ok || typeof res.qr_token !== 'string') {
    return {
      ok: false,
      reason: res?.reason === 'rate_limited' ? 'rate_limited' : 'error',
    };
  }

  // Re-sign the actor's OWN cookie with the new token so the rotating guest is
  // not logged out — every OTHER session holding the old token dies once
  // GUEST_SESSION_TOKEN_CHECK is on (and every old QR/link dies immediately).
  await setGuestSession({
    guest_id: guest.guest_id,
    event_id: guest.event_id,
    qr_token: res.qr_token,
  });

  // Best-effort security_alert to all hosts — fire-and-forget after the
  // response; emitNotification never throws (account-security precedent).
  const guestName = guest.display_name || guest.first_name || 'A guest';
  const eventId = guest.event_id;
  after(async () => {
    try {
      const { data: hosts } = await admin
        .from('event_members')
        .select('user_id')
        .eq('event_id', eventId)
        .eq('member_type', 'couple');
      await Promise.all(
        (hosts ?? []).map((h) =>
          emitNotification({
            userId: h.user_id,
            type: 'security_alert',
            title: 'A guest replaced their QR code',
            body:
              `${guestName} issued themselves a new personal QR from their invitation page. ` +
              'Their old printed QR and previously shared links no longer work; their RSVP, ' +
              'seat, and photos are unchanged. If this seems wrong, you can replace their QR ' +
              'again from Invitations.',
            relatedUrl: routes.dashboard.invitation.index(eventId),
          }),
        ),
      );
    } catch {
      // best-effort — never surfaces to the guest
    }
  });

  // Refresh the invitation page so the new QR renders immediately. The slug is
  // path-shaped only (route param) — sanitize before interpolating.
  const safeSlug = slug.replace(/[^a-zA-Z0-9-_]/g, '');
  if (safeSlug) revalidatePath(`/${safeSlug}`);

  return { ok: true };
}
