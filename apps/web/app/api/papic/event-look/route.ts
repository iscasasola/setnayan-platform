import { NextResponse } from 'next/server';
import { readGuestSession } from '@/lib/guest-session';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { readCameraAgain } from '@/lib/papic-camera-again';
import { asPapicStyle } from '@/lib/papic-photo-styles';
import { guestCaptureGate, GUEST_CAPTURE_GATE_COLUMNS } from '@/lib/papic-guest-window';

// GET /api/papic/event-look[?seat=<claim token>][&shut=credits|host][&open=1]
//
// 📸 The event's CURRENT Papic look, for a camera that is already open (owner ruling 13 Dec 2026: *"They can set it
// anytime. So if in the middle of the event they changed the filter, everybody gets that filter."*). The camera asks
// on a jittered minute, on coming back to the page, and at the shutter when its copy is stale (lib/papic-live-look.ts).
//
// Who may ask, and for which event, is never the client's word:
//   · a guest camera — the setnayan_guest_session cookie names the event;
//   · a seat camera  — `?seat=` is the claim token, read under the claimer's OWN session: RLS
//     (paparazzi_seats_claimer_read) returns the row only to its claimer, exactly as the seat page reads it.
// One tiny read of `events.papic_style` on the admin client (a guest has no RLS session). Nothing is written.
//
// 🔁 A camera that is shut adds why (`shut=`), and the answer says whether it may start again (lib/papic-camera-again.ts):
// one read while nothing changed. It opens the screen only — the record step still judges every shot.
//
// 🚪 The decorator asks `open=1` before a guest starts and again before the photo is sent: may the guest camera take a
// shot now? The camera's own gate (`guestCaptureGate`), a courtesy; the record step still judges every shot.
//
// → { style, camera?, open? } · 401 no session · 404 no such seat · 500 a failed read (the camera keeps its last look).

export const dynamic = 'force-dynamic';

function json(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function seatEventId(token: string): Promise<{ eventId: string } | { status: number; error: string }> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id ?? null;
  if (!userId) return { status: 401, error: 'no_session' };
  const { data: seat, error } = await supabase
    .from('paparazzi_seats')
    .select('event_id, revoked_at, claimer_user_id')
    .eq('claim_qr_token', token)
    .maybeSingle();
  if (error) {
    console.error('[supabase-error] app/api/papic/event-look/route.ts · paparazzi_seats.select', error);
    return { status: 500, error: 'unreadable' };
  }
  const row = seat as { event_id?: string | null; revoked_at?: string | null; claimer_user_id?: string | null } | null;
  if (!row?.event_id || row.claimer_user_id !== userId || row.revoked_at) return { status: 404, error: 'not_found' };
  return { eventId: row.event_id };
}

export async function GET(req: Request) {
  const asked = new URL(req.url).searchParams;
  const seat = asked.get('seat');
  const shut = asked.get('shut');
  const asksOpen = asked.get('open') === '1';
  let eventId: string;
  let guestId: string | null = null;
  if (seat) {
    if (seat.length > 200) return json({ error: 'bad_request' }, 400);
    const who = await seatEventId(seat);
    if ('error' in who) return json({ error: who.error }, who.status);
    eventId = who.eventId;
  } else {
    const session = await readGuestSession();
    if (!session) return json({ error: 'no_session' }, 401);
    eventId = session.event_id;
    guestId = session.guest_id;
  }

  const admin = createAdminClient();
  const [{ data, error }, camera] = await Promise.all([
    admin.from('events').select(`papic_style, ${GUEST_CAPTURE_GATE_COLUMNS}`).eq('event_id', eventId).maybeSingle(),
    shut === 'credits' || shut === 'host' ? readCameraAgain(admin, eventId, guestId, shut) : null,
  ]);
  // 🔌 A failed read is a failure, never "ORIG": the camera keeps the look it has.
  if (error) {
    console.error('[supabase-error] app/api/papic/event-look/route.ts · events.select', error);
    return json({ error: 'unreadable' }, 500);
  }
  if (!data) return json({ error: 'not_found' }, 404);
  // An unset look is the event's real look (ORIG), exactly as the camera page reads it at load.
  const open = asksOpen
    ? guestCaptureGate({ earlyAllowed: data.papic_guest_capture_early, eventDate: data.event_date, eventDatePrecision: data.event_date_precision, eventEndDate: data.event_end_date, dateMode: data.date_mode, dateMonths: data.date_months, windowStart: data.papic_window_start, windowEnd: data.papic_window_end }).state
    : null;
  return json({ style: asPapicStyle((data as { papic_style?: string | null }).papic_style), ...(camera ? { camera } : {}), ...(open ? { open } : {}) }, 200);
}
