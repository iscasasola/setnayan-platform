import 'server-only';

import { getCurrentUser } from '@/lib/auth';
import { eventMemberTypeOnce } from '@/lib/event-membership-once';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';

/** The parts whose rows and pages follow `seat_closed_event_ids` (migrations 20271403608614 · 20271403615161). */
export type ClosablePart = 'invitations' | 'mood_board' | 'photos';

export const PART_CLOSED_TITLE: Readonly<Record<ClosablePart, string>> = {
  invitations: 'The Hub isn’t shared with you',
  mood_board: 'The Mood Board isn’t shared with you',
  photos: 'Photos and videos aren’t shared with you',
};

/**
 * Have the hosts kept this part Off for the signed-in person? The database's own answer (`seat_closed_event_ids`), the
 * one the rows behind the part are read through. A host is known from the read the layout already made, so they pay no
 * trip. An unread answer closes nothing here and is logged; the rows still ask the database. Photos are read as the
 * server, so there an unread answer stops the page (its own "try again") instead of opening it.
 */
export async function partIsClosed(eventId: string, part: ClosablePart): Promise<boolean> {
  const [supabase, user] = await Promise.all([createClient(), getCurrentUser()]);
  if (!user) return false;
  const { data: me } = await eventMemberTypeOnce(supabase, eventId, user.id);
  if ((me as { member_type?: string | null } | null)?.member_type === 'couple') return false;
  const { data, error } = await supabase.rpc('seat_closed_event_ids', { p_area: part });
  if (error) {
    logQueryError('partIsClosed', error, { event_id: eventId, part }, 'graceful_degrade');
    if (part === 'photos') throw new Error('partIsClosed: could not read which parts are open');
    return false;
  }
  return ((data ?? []) as string[]).includes(eventId);
}
