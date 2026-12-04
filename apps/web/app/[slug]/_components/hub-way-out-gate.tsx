import { getCurrentUser } from '@/lib/auth';
import { onTheCachedHub } from '@/lib/hub-request';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { wayOutShows } from '@/lib/leave-event';
import { HubWayOut } from './hub-way-out';

/**
 * WHO GETS ‹ SETNAYAN — a signed-in member of THIS event (any `event_members` row of their own: a guest bound to a
 * seat, a host, a coordinator). Decided on the server, never by hiding UI.
 *
 * 🗄 NEVER ON THE CACHED HUB: that route draws for "nobody" or a guest's pass and reads nothing from the request
 * (`lib/hub-view-key.ts`) — a signed-in account always gets the live render, so the cached copy needs no button and
 * must not read cookies. A refused membership read draws nothing (the page is still whole; the way out is a door,
 * not the content).
 */
export async function HubWayOutGate({ eventId, canvas }: { eventId: string; canvas: boolean }) {
  if (canvas || onTheCachedHub()) return null;
  const user = await getCurrentUser();
  if (!user) return null;
  const { data, error } = await createAdminClient()
    .from('event_members')
    .select('id')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .limit(1);
  if (error) {
    logQueryError('HubWayOutGate (event_members)', error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  return wayOutShows({ signedIn: true, member: (data ?? []).length > 0, canvas }) ? <HubWayOut /> : null;
}
