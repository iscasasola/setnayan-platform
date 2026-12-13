// app/api/papic/seat-capture/route.ts — a claimed SEAT camera's lane on the ONE Papic camera.
//
// 📷 OWNER 2026-11-22: *"we only have one camera interface and that should be it"* · *"a no scroll full screen
// camera page"*. A seat camera (the host's own camera, and every camera a host hands out) used to run its own,
// older screen (`papic-seat-capture.tsx`) with its own sender. It now shoots on the approved camera
// (`app/papic/guest/_components/papic-guest-capture.tsx`, prototype papic_camera_complete_2026-10-24) and sends
// through the shared uploader (`lib/papic-upload/`), whose 'seat' lane calls THIS route.
//
// 🔑 NOTHING ABOUT WHAT A SEAT SHOT COSTS OR WHO MAY TAKE ONE MOVED HERE. The record step calls
// `recordSeatCapture` (app/papic/actions.ts) — the seat's whole fence: the burst limiter, the 10-second clip cap,
// the capture window, the paid-order gate, the put-away gate, the RA 10173 geo control, the uploads switch, and
// the credit reservation + insert in ONE transaction (`papic_record_seat_capture`). This route only:
//   · sign   — presigns the ONE object a tier may be written to, in the seat's own folder
//              (`papic/event-<event>/seat-<seat>/…`, the folder `/api/upload`'s seat branch has always minted and
//              `papicSeatCapturePolicy` pins the recorded ref to);
//   · record — checks the object landed, then hands its ref to `recordSeatCapture`, and the phone's face
//              vectors to `autoTagSeatCapture` (the old screen's two calls, unchanged);
//   · attach — nothing: a seat sends its original alone and the server makes the copies, as it always has.
//
// 🔒 IDEMPOTENT ON THE SHUTTER'S OWN ID. The key carries the shot's client capture id, so a retry whose first
// answer was lost finds the row that already holds that key and is answered with it — it is never recorded (or
// charged) twice. The old seat screen had no such check.
//
// 📲 RECORD WHEN IT LANDS (app 1.1, PR 2): the ops run in lib/papic-upload/seat-lane.server.ts (`runSeatCaptureOp`),
// the ONE seat recorder this route and the cookie-less /api/papic/landed share. A fourth op, `stage`, exists only for
// a build that announces `SetnayanBackgroundSend/1` (lib/papic-upload/background-send.ts); without it `stage` is an
// unknown op, as before.

import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { readClientCaptureId, CLIENT_CAPTURE_ID_FIELD } from '@/lib/papic-client-capture-id';
import { runSeatCaptureOp } from '@/lib/papic-upload/seat-lane.server';
import { hasBackgroundSend } from '@/lib/papic-upload/background-send';
import { stageCapturePhase } from '@/lib/papic-upload/stage.server';

export const dynamic = 'force-dynamic';
// ⏱ Ends before a staged phase's lease runs out (PENDING_RECORD_LEASE_MS, 2 minutes; lib/papic-upload/staged-claim.ts):
// a recorder stalled past its lease could otherwise record beside the next holder. A literal, for Next to read.
export const maxDuration = 60;

const MAX_JSON_BYTES = 64 * 1024;

type Body = Record<string, unknown>;

function json(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
    return json({ error: 'bytes_not_accepted' }, 415);
  }
  let body: Body;
  try {
    const raw = await req.text();
    if (raw.length > MAX_JSON_BYTES) return json({ error: 'bad_request' }, 413);
    body = JSON.parse(raw) as Body;
    if (!body || typeof body !== 'object') throw new Error('shape');
  } catch {
    return json({ error: 'bad_request' }, 400);
  }

  const token = typeof body.owner_tag === 'string' ? body.owner_tag.trim() : '';
  const eventId = typeof body.event_id === 'string' ? body.event_id.trim() : '';
  const clientCaptureId = readClientCaptureId(body[CLIENT_CAPTURE_ID_FIELD]);
  if (!token || !eventId || !clientCaptureId) return json({ error: 'bad_request' }, 400);
  const media: 'photo' | 'clip' = body.media_type === 'clip' ? 'clip' : 'photo';

  // 1. The seat's claimer, signed in. RLS returns the row only to its claimer, so the read is the authorization.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return json({ error: 'unauthenticated' }, 401);
  const { data: seat, error: seatErr } = await supabase
    .from('paparazzi_seats')
    .select('seat_id, event_id, revoked_at, claimer_user_id')
    .eq('claim_qr_token', token)
    .maybeSingle();
  if (seatErr) {
    console.error('[supabase-error] app/api/papic/seat-capture/route.ts · from:paparazzi_seats.select', seatErr);
    return json({ error: 'lookup_failed' }, 503);
  }
  // Another person's camera on this phone: the shot waits for its own camera to be open again (never recorded here).
  if (!seat || seat.claimer_user_id !== user.id) return json({ error: 'other_owner' }, 409);
  if (seat.event_id !== eventId) return json({ error: 'other_event' }, 409);
  if (seat.revoked_at) return json({ error: 'revoked' }, 403);

  const who = { seatId: seat.seat_id as string, token, eventId, clientCaptureId, media };
  // 📲 A background stage — only for a build whose plugin can finish the send without the page.
  if (body.op === 'stage' && hasBackgroundSend(req.headers.get('user-agent'))) {
    return stageCapturePhase({
      lane: 'seat',
      eventId,
      ownerId: who.seatId,
      actorUserId: user.id,
      body,
      sign: (signBody, opts) => runSeatCaptureOp(who, signBody, opts),
    });
  }
  return runSeatCaptureOp(who, body);
}
