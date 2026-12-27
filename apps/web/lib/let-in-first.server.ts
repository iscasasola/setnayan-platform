import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import { LET_IN_CHECK_FAILED, letInFirstWords, someoneStillAsks } from '@/lib/let-in-first';

/**
 * Before a host's action gives somebody something (a role, a chair, a group, access, an invitation …): is everyone it
 * names on the guest list, or is one of them still asking to join? The sentence to show, or null when it may go on.
 *
 * 🔑 ASKED IN THE ACTION, not only left out of the pickers: an old tab or a hand-made post names whoever it likes.
 * 🔑 A READ THAT FAILED IS A NO, said as "could not check" and never as "still asking".
 * An id this event does not hold is not this question's: each action has its own answer for that.
 * Accept, Link, Decline and their Undo (guests/claims/actions.ts) are the doors that DO work on somebody asking.
 */
export async function letInFirstRefusal(
  db: SupabaseClient,
  eventId: string,
  guestIds: readonly (string | null | undefined)[],
  thing?: string,
): Promise<string | null> {
  const ids = [...new Set(guestIds.filter((x): x is string => typeof x === 'string' && x.length > 0))];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db
      .from('guests')
      .select('guest_id, entry_source')
      .eq('event_id', eventId)
      .in('guest_id', ids.slice(i, i + 200));
    if (error) {
      console.error('[supabase-error] lib/let-in-first.server.ts · from:guests.select', error);
      return LET_IN_CHECK_FAILED;
    }
    if (someoneStillAsks(data ?? [])) return letInFirstWords(ids.length, thing);
  }
  return null;
}
