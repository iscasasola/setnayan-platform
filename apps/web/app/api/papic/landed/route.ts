// POST /api/papic/landed — "this shot's file is in storage" from the app's background uploader (app 1.1, PR 2).
//
// iOS finishes a queued upload with the app in the background, where the page and its cookies are not running. The
// phone staged that phase a moment before, in the foreground, through its lane's `stage` op (cookie present; the
// lane's own sign checks ran) and was handed a ONE-TIME token. This route takes { client_capture_id, phase, token }
// and NO cookie: the token finds the staged row (only its sha-256 is stored), works once, and the row's identity goes
// to the lane's ONE record function (lib/papic-upload/landed.server.ts) — the same function the capture routes call,
// so every check and the screen run again before anything is shown.
//
// ⚠ A stage needs the `SetnayanBackgroundSend/1` user-agent, which no shipped build sends — but any client can, so
// this route is reachable. What holds it is the token (works once), the lane's own checks, the ONE claim per phase and
// the guest pass asked again (lib/papic-upload/background-send.ts). Answers carry nothing beyond whether it recorded.
//
// 🚫 JSON ONLY, and small: there are no bytes here.

import { NextResponse } from 'next/server';
import { readClientCaptureId } from '@/lib/papic-client-capture-id';
import { isCapturePhase, readLandToken } from '@/lib/papic-upload/background-send';
import { landWithToken } from '@/lib/papic-upload/landed.server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// ⏱ Ends before a staged phase's lease runs out (PENDING_RECORD_LEASE_MS, 2 minutes; lib/papic-upload/staged-claim.ts):
// a recorder stalled past its lease could otherwise record beside the next holder. A literal, for Next to read.
export const maxDuration = 60;

const MAX_JSON_BYTES = 2_000;

function json(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
    return json({ error: 'bytes_not_accepted' }, 415);
  }
  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > MAX_JSON_BYTES) return json({ error: 'bad_request' }, 413);
    body = JSON.parse(raw) as Record<string, unknown>;
    if (!body || typeof body !== 'object') throw new Error('shape');
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const clientCaptureId = readClientCaptureId(body.client_capture_id);
  const phase = body.phase;
  const token = readLandToken(body.token);
  if (!clientCaptureId || !isCapturePhase(phase) || !token) return json({ error: 'bad_request' }, 400);

  const answer = await landWithToken({ clientCaptureId, phase, token });
  switch (answer) {
    case 'recorded':
      return json({ status: 'recorded' }, 200);
    case 'waiting':
      // Not yet (a piece is not there, or a fault): the sweep records it once it is, and the app's own send on the
      // next open is still behind it.
      return json({ status: 'waiting' }, 202);
    case 'handed_back':
      // A definite no (credits, window …): the app's own send on the next open hears the reason and keeps the shot.
      return json({ status: 'handed_back' }, 200);
    case 'spent':
      return json({ error: 'token_used' }, 409);
    case 'unknown':
      return json({ error: 'unknown_token' }, 404);
    default:
      return json({ error: 'unavailable' }, 503);
  }
}
