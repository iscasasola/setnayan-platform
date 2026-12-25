import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';

/** Said wherever the board is opened while the hosts keep it Off for this person. */
export const MOOD_BOARD_CLOSED = 'The Mood Board isn’t shared with you';

/**
 * Have the hosts kept the Mood Board Off for the signed-in person on this event? The database's own answer
 * (`seat_closed_event_ids`), the one the board's photos are read through. An unread answer closes nothing here and is
 * logged; the photos still ask the database.
 */
export async function moodBoardIsClosed(supabase: SupabaseClient, eventId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('seat_closed_event_ids', { p_area: 'mood_board' });
  if (error) {
    logQueryError('moodBoardIsClosed', error, { event_id: eventId }, 'graceful_degrade');
    return false;
  }
  return ((data ?? []) as string[]).includes(eventId);
}
