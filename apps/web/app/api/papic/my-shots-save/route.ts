import { NextResponse } from 'next/server';
import { readGuestSession } from '@/lib/guest-session';
import { readOwnSaveCopies } from '@/lib/papic-own-save-copies';

// GET /api/papic/my-shots-save?event=<event id>
//
// 📲 SAVE TO PHOTOS (owner 14 Dec 2026). The guest camera's My shots hands the guest's OWN shots to the phone's share
// sheet ("Save Images" → the camera roll). It prefers the shot as taken while the phone still holds it (the uploader's
// `localOriginal`); a shot already sent was dropped from the phone, so this answers where its served copy is — keyed by
// the phone's id and the server's (`readOwnSaveCopies`, lib/papic-own-save-copies.ts: clean, not hidden, blur-gated).
//
// Who: the guest pass for THIS event only (`readGuestSession`, the signed cookie) — the same identity the camera shoots
// as. No pass → 401 and the sheet saves the copies it already holds. A refused read → 503, never an empty list.
// Never cached (`private, no-store`): the answer is this guest's.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NOT_HELD = { 'Cache-Control': 'private, no-store' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: Request) {
  const eventId = new URL(req.url).searchParams.get('event') ?? '';
  if (!UUID.test(eventId)) return NextResponse.json({ error: 'bad_request' }, { status: 400, headers: NOT_HELD });
  try {
    const session = await readGuestSession({ eventId });
    if (!session || session.event_id !== eventId) {
      return NextResponse.json({ error: 'no_guest_pass' }, { status: 401, headers: NOT_HELD });
    }
    const copies = await readOwnSaveCopies(eventId, session.guest_id);
    if (!copies) return NextResponse.json({ error: 'unreadable' }, { status: 503, headers: NOT_HELD });
    return NextResponse.json({ copies }, { headers: NOT_HELD });
  } catch {
    return NextResponse.json({ error: 'unreadable' }, { status: 503, headers: NOT_HELD });
  }
}
