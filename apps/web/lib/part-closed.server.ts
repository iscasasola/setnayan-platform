import 'server-only';

import { getCurrentUser } from '@/lib/auth';
import { eventMemberTypeOnce } from '@/lib/event-membership-once';
import { opensThePart, standingOnEvent } from '@/lib/events';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';

/** The parts whose rows and pages follow `seat_closed_event_ids` (migrations 20271403608614 · 20271403615161). */
export type ClosablePart = 'invitations' | 'mood_board' | 'photos' | 'guest_list' | 'seat_plan' | 'schedule' | 'papers';

export const PART_CLOSED_TITLE: Readonly<Record<ClosablePart, string>> = {
  invitations: 'The Hub isn’t shared with you',
  mood_board: 'The Mood Board isn’t shared with you',
  photos: 'Photos and videos aren’t shared with you',
  guest_list: 'The guest list isn’t shared with you',
  seat_plan: 'The seat plan isn’t shared with you',
  schedule: 'The schedule isn’t shared with you',
  // Belongs to no part of its own: closed to a seat with no part open to it.
  papers: 'The papers aren’t shared with you',
};

/**
 * Have the hosts kept this part Off for the signed-in person? The database's own answer (`seat_closed_event_ids`), the
 * one the rows behind the part are read through. A host is known from the read the layout already made, so they pay no
 * trip. An unread answer closes nothing here and is logged; the rows still ask the database. Photos are read as the
 * server, so there an unread answer stops the page (its own "try again") instead of opening it.
 */
export async function partIsClosed(eventId: string, part: ClosablePart): Promise<boolean> {
  return closedFor('seat_closed_event_ids', eventId, part);
}

/**
 * Are the photos and videos open to the signed-in person? Asked as Memories and Story ask it (`storyDoor`): a host is
 * let in, any other seat only when the part was opened to it — a seat that was never given an answer is not. What could
 * not be read does not open. Memory lane and its stories are photos too, so their pages ask this beside `partIsClosed`.
 */
export async function photosAreOpen(eventId: string): Promise<boolean> {
  const user = await getCurrentUser();
  if (!user) return false;
  return opensThePart(createClient, eventId, await standingOnEvent(createAdminClient(), user.id, eventId), 'photos');
}

/**
 * The same question for a TOOL of a part (the playlist, the logo maker, photo delivery, Live Watch setup): closed to a
 * helper whose part the hosts turned Off, and to nobody else. A supplier or a coordinator works with these tools, so
 * their seats keep them whatever parts are open to them.
 */
export async function toolIsClosed(eventId: string, part: ClosablePart): Promise<boolean> {
  return closedFor('helper_off_event_ids', eventId, part);
}

async function closedFor(rule: 'seat_closed_event_ids' | 'helper_off_event_ids', eventId: string, part: ClosablePart): Promise<boolean> {
  const [supabase, user] = await Promise.all([createClient(), getCurrentUser()]);
  if (!user) return false;
  const { data: me } = await eventMemberTypeOnce(supabase, eventId, user.id);
  if ((me as { member_type?: string | null } | null)?.member_type === 'couple') return false;
  const { data, error } = await supabase.rpc(rule, { p_area: part === 'papers' ? null : part });
  if (error) {
    logQueryError(rule, error, { event_id: eventId, part }, 'graceful_degrade');
    if (part === 'photos') throw new Error('partIsClosed: could not read which parts are open');
    return false;
  }
  return ((data ?? []) as string[]).includes(eventId);
}
