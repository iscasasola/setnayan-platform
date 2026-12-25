import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * EVENT ROWS FOR SOMEONE WHO IS INVITED, NOT HOSTING — read on the server, with only the columns the screen draws.
 *
 * 🔒 `eventIds` must be ids the caller has ALREADY proven are this person's: their own seat, their own order, their own
 * consent. This read asks nothing itself.
 */
export async function readInvitedEvents<T>(
  eventIds: readonly string[],
  columns: string,
  client?: SupabaseClient,
): Promise<{ data: T[]; error: PostgrestError | null }> {
  const ids = [...new Set(eventIds)].filter(Boolean);
  if (ids.length === 0) return { data: [], error: null };
  const { data, error } = await (client ?? createAdminClient()).from('events').select(columns).in('event_id', ids);
  return { data: (data ?? []) as unknown as T[], error };
}

/** One event's name, for a line about something this person already owns (their order, their receipt). */
export async function readOwnedEventName(eventId: string): Promise<string | null> {
  const { data, error } = await readInvitedEvents<{ display_name: string | null }>([eventId], 'display_name');
  if (error) console.error('[supabase-error] lib/invited-event-reads.server.ts · from:events.select(name)', error);
  return data[0]?.display_name?.trim() || null;
}
