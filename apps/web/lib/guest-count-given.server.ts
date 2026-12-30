import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readInChunks } from '@/lib/read-all-pages';
import { logQueryError } from '@/lib/supabase/error-detect';
import { nobodyGaveACount, type GivenCountRow } from '@/lib/guest-count-given';

/** Enough names to find one who is not a host, whatever the size of the list. */
const NAMES_LOOKED_AT = 60;

/**
 * 👥 The events whose hosts gave no guest count: no number, no closed list, and nobody on the list but the hosts
 * themselves, with how many names those are. A supplier reads "Not set yet" for them, never "2", and a new per-guest quote
 * waits for a "Bill at least" (`pricedCounts`, `heldPax`). `resolveLivePax` is unchanged, and so is every quote already
 * sent. An unread event is not in the answer (its count stays as it was said before).
 */
export async function eventsWithNoCountGiven(admin: SupabaseClient, eventIds: readonly string[]): Promise<Map<string, number>> {
  const { rows, error } = await readInChunks<GivenCountRow>(eventIds, (part) =>
    admin
      .from('events')
      .select(
        'event_id, estimated_pax, final_pax, guest_count_locked_at, guests!guests_event_id_fkey(guest_id, role), event_members!event_members_event_id_fkey(guest_id, member_type)',
      )
      .in('event_id', part)
      .is('estimated_pax', null)
      .is('guests.deleted_at', null)
      .limit(NAMES_LOOKED_AT, { referencedTable: 'guests' }),
  );
  if (error) logQueryError('lib/guest-count-given.server.ts eventsWithNoCountGiven', error, { events: eventIds.length }, 'graceful_degrade');
  return new Map((error ? [] : rows).filter(nobodyGaveACount).map((r) => [r.event_id, (r.guests ?? []).length]));
}
