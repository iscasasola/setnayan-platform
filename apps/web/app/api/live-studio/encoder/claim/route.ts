import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isLiveStudioSetupHost } from '@/lib/panood-control-room-access';
import { mintEncoderClaim } from '@/lib/live-studio-encoder-claims';

/**
 * S8 — mint a single-use encoder claim nonce for the HOSTED-CHANNEL add-on.
 *
 * POST /api/live-studio/encoder/claim   body: { eventId: string }
 *
 * Called from the webview (never from Rust — Rust only ever sees the resulting
 * `claimToken`, and this route never returns a stream key). It asks what the Live
 * Studio's own controls and the token route beside it ask (`isLiveStudioSetupHost`).
 * The claim is bound server-side to whichever `panood_broadcasts` row is currently
 * active for the event — the client never supplies a broadcast id, so it cannot
 * mint a claim for a broadcast it doesn't own.
 *
 * See build-sessions/encoder/S8.md and lib/live-studio-encoder-claims.ts for
 * the full flow and threat model.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const eventId =
    typeof body === 'object' && body !== null && 'eventId' in body
      ? (body as { eventId: unknown }).eventId
      : null;
  if (typeof eventId !== 'string' || eventId.length === 0) {
    return NextResponse.json({ error: 'missing_event_id' }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  if (!(await isLiveStudioSetupHost(eventId, user.id))) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const claim = await mintEncoderClaim(eventId, user.id);
  if (!claim) {
    return NextResponse.json({ error: 'no_active_broadcast' }, { status: 409 });
  }

  return NextResponse.json({
    claimToken: claim.claimToken,
    expiresAt: claim.expiresAt,
  });
}
