import { NextResponse, type NextRequest } from 'next/server';
import { readControlRoom, type RoomAnswer } from '@/lib/panood-control-room-access';

/**
 * GET /api/live-studio/room?event_id=<id> · may this person's open control room be drawn again: yes, no, or "unread" when
 * a check did not answer. Asked by the control room's heartbeat before it refreshes (`channel-freshness.tsx`). It says
 * nothing about the event.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const eventId = req.nextUrl.searchParams.get('event_id');
  if (!eventId) return NextResponse.json({ error: 'event_id required' }, { status: 400 });
  const room: RoomAnswer = await readControlRoom(eventId).catch((err) => {
    console.error('[live-studio/room] not checked', err);
    return 'unread';
  });
  return NextResponse.json({ room }, { headers: { 'Cache-Control': 'no-store' } });
}
