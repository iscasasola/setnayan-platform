import type { SupabaseClient } from '@supabase/supabase-js';
import { knownEventDay } from '@/lib/event-date-words';

/** The event's own first day, as far as the hosts chose one. Not read = none: then no part is left out (`markPartsBefore`). */
export async function readEventFirstDay(client: SupabaseClient, eventId: string): Promise<string | null> {
  const { data, error } = await client.from('events').select('event_date, event_date_precision').eq('event_id', eventId).maybeSingle();
  if (error) console.error('[supabase-error] lib/event-first-day.ts · from:events.select', error);
  const e = data as { event_date: string | null; event_date_precision: string | null } | null;
  return error || !e ? null : knownEventDay(e.event_date, e.event_date_precision);
}
