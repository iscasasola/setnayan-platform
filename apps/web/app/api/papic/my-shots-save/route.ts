import { NextResponse } from 'next/server';
import { readGuestSession } from '@/lib/guest-session';
import { getGuestOwnShots, ownShotsPageAfter, OWN_SHOTS_SHOWN } from '@/lib/guest-live-gallery';
import { freshShotAddress } from '@/lib/fresh-shot-address.server';
import { readOwnSaveCopies } from '@/lib/papic-own-save-copies';

// GET /api/papic/my-shots-save?event=<event id>
//
// 📲 SAVE TO PHOTOS (owner 14 Dec 2026). The guest camera's My shots hands the guest's OWN shots to the phone's share
// sheet ("Save Images" → the camera roll). It prefers the shot as taken while the phone still holds it (the uploader's
// `localOriginal`); a shot already sent was dropped from the phone, so this answers where its served copy is — keyed by
// the phone's id and the server's (`readOwnSaveCopies`, lib/papic-own-save-copies.ts: clean, not hidden, blur-gated).
//
// GET /api/papic/my-shots-save?event=<event id>&after=<page mark>
//
// 📸 THE NEXT PAGE OF THEIR OWN SHOTS (26 Dec 2026: only the newest 30 were ever listed, so a guest could not reach, or
// delete, an older one). The same read and the same shape the page itself drew its first 30 from.
//
// GET /api/papic/my-shots-save?event=<event id>&fresh=<shot id>&src=<seat|guest>[&clip=1]
//
// 🖼 A PICTURE WHOSE ADDRESS HAS ENDED (27 Dec 2026). The Hub's pictures carry addresses that last an hour; on a page left
// open longer, one that fails asks here and is sent on to a fresh address of the same small copy (`freshShotAddress`).
//
// Who: the guest pass for THIS event only (`readGuestSession`, the signed cookie) — the same identity the camera shoots
// as. No pass → 401 and the sheet saves the copies it already holds. A refused read → 503, never an empty list.
// Never cached (`private, no-store`): the answer is this guest's.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NOT_HELD = { 'Cache-Control': 'private, no-store' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: Request) {
  const asked = new URL(req.url).searchParams;
  const eventId = asked.get('event') ?? '';
  const mark = asked.get('after');
  const after = mark === null ? null : ownShotsPageAfter(mark);
  const fresh = asked.get('fresh');
  const src = asked.get('src');
  const freshOk = fresh === null || (UUID.test(fresh) && (src === 'seat' || src === 'guest'));
  if (!UUID.test(eventId) || !freshOk || (mark !== null && !after)) return NextResponse.json({ error: 'bad_request' }, { status: 400, headers: NOT_HELD });
  try {
    const session = await readGuestSession({ eventId });
    if (!session || session.event_id !== eventId) {
      return NextResponse.json({ error: 'no_guest_pass' }, { status: 401, headers: NOT_HELD });
    }
    if (fresh) {
      const shot = { id: fresh, sourceTable: src === 'seat' ? ('papic_photos' as const) : ('papic_guest_captures' as const) };
      const address = await freshShotAddress(eventId, session.guest_id, shot, asked.get('clip') === '1');
      if (!address) return NextResponse.json({ error: 'unreadable' }, { status: 503, headers: NOT_HELD });
      if (address === 'gone') return NextResponse.json({ error: 'not_found' }, { status: 404, headers: NOT_HELD });
      return NextResponse.redirect(address, { status: 302, headers: NOT_HELD });
    }
    if (after) {
      const page = await getGuestOwnShots(eventId, session.guest_id, OWN_SHOTS_SHOWN, after);
      if (!page) return NextResponse.json({ error: 'unreadable' }, { status: 503, headers: NOT_HELD });
      return NextResponse.json({ shots: page.shots, next: page.next ?? null }, { headers: NOT_HELD });
    }
    const copies = await readOwnSaveCopies(eventId, session.guest_id);
    if (!copies) return NextResponse.json({ error: 'unreadable' }, { status: 503, headers: NOT_HELD });
    return NextResponse.json({ copies }, { headers: NOT_HELD });
  } catch {
    return NextResponse.json({ error: 'unreadable' }, { status: 503, headers: NOT_HELD });
  }
}
