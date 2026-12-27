import { NextResponse } from 'next/server';
import { readGuestSession } from '@/lib/guest-session';
import { markPhotoSeen } from '@/lib/guest-photo-seen.server';
import { createAdminClient } from '@/lib/supabase/admin';

// POST /api/papic/seen — a guest opened a photo of them in Memories of you (the viewer opens in the page, so the server
// is told here). The guest is their pass's cookie, never the body; a photo they are not tagged in changes nothing.
//
// Body: { eventId, sourceTable: 'papic_photos' | 'papic_guest_captures', id } → 204

export const runtime = 'nodejs';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { eventId?: unknown; sourceTable?: unknown; id?: unknown } | null;
  const { eventId, sourceTable, id } = body ?? {};
  if (
    typeof eventId !== 'string' || !UUID_RE.test(eventId) ||
    typeof id !== 'string' || !UUID_RE.test(id) ||
    (sourceTable !== 'papic_photos' && sourceTable !== 'papic_guest_captures')
  ) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }
  const session = await readGuestSession({ eventId });
  if (!session || session.event_id !== eventId) return NextResponse.json({ error: 'no_session' }, { status: 401 });
  await markPhotoSeen(createAdminClient(), { eventId, guestId: session.guest_id, sourceTable, sourceId: id });
  return new NextResponse(null, { status: 204 });
}
