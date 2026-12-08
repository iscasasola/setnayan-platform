import { NextResponse } from 'next/server';
import { readGuestSession } from '@/lib/guest-session';
import { runGuestCaptureOp } from '@/lib/papic-upload/guest-lane.server';
import { hasBackgroundSend } from '@/lib/papic-upload/background-send';
import { stageCapturePhase } from '@/lib/papic-upload/stage.server';

// POST /api/papic/guest-capture
//
// The guest-camera capture endpoint for PAPIC_GUEST. The guest is identified by
// their setnayan_guest_session cookie (guest_id + event_id) — no sign-in, so
// /api/upload (which 401s anonymous callers) can't be used.
//
// ── 🚫 NO FILE BYTES COME THROUGH HERE (2026-10-23) ─────────────────────────
// MEASURED in production: a 6 MB POST to this route answered 413
// FUNCTION_PAYLOAD_TOO_LARGE from Vercel before this code ran — a Vercel
// function refuses any request body over 4.5 MB, and a 10-second guest clip is
// designed at ~12.5 MB, so EVERY normal clip failed. This route now takes a
// small JSON body only; a multipart body is refused (415 bytes_not_accepted).
// The phone saves a shot first (IndexedDB) and sends it later in pieces, each
// PUT straight to R2 on a URL minted here (lib/papic-upload/). Three ops:
//
//   sign   — "may I upload this piece?" Checks the session, the terms, the
//            window, put-away and the credits BEFORE minting one presigned PUT
//            for one tier of one shot (key bound to the clientCaptureId + tier,
//            Content-Type + Content-Length signed, minutes to live).
//   record — the shot's first piece landed (photo: its thumbnail · clip: its
//            poster + first playable). Verify the objects, then the SAME one
//            transaction as before books the points and writes the row
//            (papic_record_guest_capture_and_spend). Screened before answering.
//   attach — a later piece landed (tile + display, the original, a clip's raw).
//            Verified and SCREENED before its key is written onto the row, so
//            nothing reaches another person unscreened.
//
// Guarded by lib/papic-upload/no-capture-route-takes-file-bytes.test.ts.
// Returns the same statuses the camera always read: 'ok' | 'quota_exhausted' |
// 'camera_points_exhausted' | 'event_put_away' | 'blocked' | 'terms_required' …
//
// ── 📲 RECORD WHEN IT LANDS (app 1.1, PR 2) ────────────────────────────────
// The ops above run in lib/papic-upload/guest-lane.server.ts (`runGuestCaptureOp`), the ONE guest recorder this
// route and the cookie-less /api/papic/landed share. A fourth op, `stage`, exists only for a build that announces
// `SetnayanBackgroundSend/1` (lib/papic-upload/background-send.ts): without it `stage` is an unknown op, as before.

export const runtime = 'nodejs';
// ⏱ Ends before a staged phase's lease runs out (PENDING_RECORD_LEASE_MS, 2 minutes; lib/papic-upload/staged-claim.ts):
// a recorder stalled past its lease could otherwise record beside the next holder. A literal, for Next to read.
export const maxDuration = 60;

// The JSON body carries at most the on-device face vectors (mode_a events) —
// 200 KB covers dozens of 128-d descriptors; anything bigger is not ours.
const MAX_JSON_BYTES = 256_000;

type Body = Record<string, unknown>;

const json = (body: Record<string, unknown>, status = 200) => NextResponse.json(body, { status });

export async function POST(req: Request) {
  // 🚫 JSON ONLY. A multipart body is the old byte path, which Vercel cuts at
  // 4.5 MB before this line runs; refusing it here keeps it from coming back.
  const contentType = req.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().startsWith('application/json')) {
    return json({ error: 'bytes_not_accepted' }, 415);
  }
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(declared) && declared > MAX_JSON_BYTES) {
    return json({ error: 'bad_request' }, 413);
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

  // 🔒 THE SHOT'S OWN EVENT (review 2026-10-23, blocker 2): a queued shot names
  // the event it was taken at, and only THAT event's pass may record it. A phone
  // whose pass now speaks for another event answers `other_event` — the shot
  // waits; it is never recorded elsewhere and never dropped.
  const askedEventId = typeof body.event_id === 'string' && body.event_id.trim() ? body.event_id.trim() : null;
  const session = await readGuestSession(askedEventId ? { eventId: askedEventId } : undefined);
  if (!session) {
    return NextResponse.json({ error: 'no_session' }, { status: 401 });
  }
  if (askedEventId && session.event_id !== askedEventId) {
    return json({ error: 'other_event' }, 409);
  }
  // 📲 A background stage — only for a build whose plugin can finish the send without the page.
  if (body.op === 'stage' && hasBackgroundSend(req.headers.get('user-agent'))) {
    return stageCapturePhase({
      lane: 'guest',
      eventId: session.event_id,
      ownerId: session.guest_id,
      actorUserId: null,
      guestPassToken: session.qr_token,
      body,
      sign: (signBody, opts) => runGuestCaptureOp(session, signBody, opts),
    });
  }
  return runGuestCaptureOp(session, body);
}
