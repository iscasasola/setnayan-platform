import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { readGuestSessionForPassRoute } from '@/lib/guest-one-path.server';
import { readGuestClaimStubs } from '@/lib/guest-claim-stubs.server';
import { eventTimezoneFromCoords } from '@/lib/event-timezone.server';
import { logQueryError } from '@/lib/supabase/error-detect';
import type { ClaimStub } from '@/lib/claim-stubs';

/**
 * GET /api/guest/stubs?event=<uuid> — 🎟 THE GUEST'S OWN CLAIM STUBS, asked again by their open Event Hub on the event
 * day (owner answer 2, 8 Dec 2026: "a stub tears by itself while the guest is looking", within about ten seconds of
 * the booth's scan; tickets drawing `claim_stub_tickets_2026-12-08_fable.html` § 6).
 *
 * 🔑 WHO: the guest the pass routes speak for (`readGuestSessionForPassRoute` — the invite-link cookie for this event,
 * else the seat the signed-in account holds there). It never takes a guest id from the browser: the only answer it
 * can give is the caller's own stubs, for the event the session is for.
 *
 * WHAT: the same `ClaimStub[]` the page drew, from the ONE reader (`readGuestClaimStubs`) — so the page and the phone's
 * later copy never disagree. Per guest, so never cached (`private, no-store`); the Hub page itself stays cacheable.
 *
 * A failed read answers 503 and the page keeps what it has (the stub tears on the next answer that works); no session
 * answers 401 and the page stops asking.
 */
export async function GET(req: Request) {
  const eventParam = new URL(req.url).searchParams.get('event');
  const session = await readGuestSessionForPassRoute(eventParam);
  if (!session || session.event_id !== eventParam) return refuse(401, 'Open your invitation link first.');

  const admin = createAdminClient();
  const [guest, event] = await Promise.all([
    admin.from('guests').select('guest_id').eq('guest_id', session.guest_id).eq('event_id', session.event_id).is('deleted_at', null).maybeSingle(),
    admin.from('events').select('venue_latitude, venue_longitude').eq('event_id', session.event_id).maybeSingle(),
  ]);
  if (guest.error || event.error) {
    logQueryError('GuestStubsRoute', guest.error ?? event.error, { eventId: session.event_id });
    return refuse(503, 'Couldn’t read your stubs.');
  }
  if (!guest.data || !event.data) return refuse(401, 'Open your invitation link first.');

  const stubs: ClaimStub[] | null = await readGuestClaimStubs(
    session.event_id,
    session.guest_id,
    eventTimezoneFromCoords(event.data.venue_latitude, event.data.venue_longitude),
  );
  if (stubs === null) return refuse(503, 'Couldn’t read your stubs.');
  return NextResponse.json({ stubs }, { headers: { 'Cache-Control': 'private, no-store' } });
}

function refuse(status: 401 | 503, message: string) {
  return new NextResponse(message, { status, headers: { 'Cache-Control': 'private, no-store' } });
}
