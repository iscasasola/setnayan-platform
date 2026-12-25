import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { fetchNotificationEventPlaces } from '@/lib/notification-places';
import { readInvitedEvents } from '@/lib/invited-event-reads.server';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * GET /api/notifications/places?ids=<event ids> — the events behind the bell's rows, as `/dashboard/notifications` reads
 * them on the server. Only events this login holds a notice about are answered; `places: null` = the read was refused.
 */
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STORE = { headers: { 'Cache-Control': 'private, no-store' } };

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const ids = (req.nextUrl.searchParams.get('ids') ?? '').split(',').filter((id) => UUID.test(id)).slice(0, 20);
  if (ids.length === 0) return NextResponse.json({ places: [] }, NO_STORE);

  const { data, error } = await supabase.from('notifications').select('event_id').eq('user_id', user.id).in('event_id', ids);
  if (error) {
    logQueryError('GET /api/notifications/places', error, { user_id: user.id }, 'graceful_degrade');
    return NextResponse.json({ places: null }, NO_STORE);
  }
  const places = await fetchNotificationEventPlaces(supabase, user.id, (data ?? []) as { event_id: string | null }[], readInvitedEvents);
  return NextResponse.json({ places: places ? [...places.values()] : null }, NO_STORE);
}
