import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { eventDaysConsidered } from '@/lib/event-chat-title';
import { knownEventDay } from '@/lib/event-date-words';

/**
 * 📅 What the couple's first message says about their date, read at the moment it is sent: a day they set, or what they
 * are considering ("May 22, 2027" · "Jul 2027"), or nothing yet. A refused read answers `{}`: the message then keeps the
 * wording that claims neither.
 */
export async function datesAskedFor(supabase: SupabaseClient, eventId: string): Promise<{ dated?: boolean; candidateDays?: string | null }> {
  const { data: ev, error } = await supabase
    .from('events')
    .select('event_date, event_date_precision, date_candidates, date_window_start, date_window_end, date_mode, date_months')
    .eq('event_id', eventId)
    .maybeSingle();
  if (error || !ev) {
    if (error) console.error('[first message] the event’s date could not be read:', error.message);
    return {};
  }
  const dated = Boolean(knownEventDay(ev.event_date, ev.event_date_precision));
  return { dated, candidateDays: dated ? null : eventDaysConsidered({
    eventDate: ev.event_date,
    precision: ev.event_date_precision,
    candidates: ev.date_candidates,
    windowStart: ev.date_window_start,
    windowEnd: ev.date_window_end,
    months: ev.date_mode === 'months' ? ev.date_months : null,
  }) };
}
