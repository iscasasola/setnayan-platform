import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { eventRowOnce } from './event-row-once';
import { fetchPreparationAgenda, type PlanningProfile } from './preparation';
import type { PlanTaskDate } from './suppliers-face';

/**
 * lib/suppliers-face.server.ts — 📅 THE PLANNING STAGE TASKS STILL NEEDED READS ITS BOOK-BY DATES FROM (owner 1 Dec 2026,
 * brief `EVENT_DASHBOARD_SIMPLER_BRIEF_2026-12-01.md` § 3.3 ⚠ "never invent one"). A READ only: the event's date fields
 * are handed to the one list (`fetchPreparationAgenda`, its To do read) so the plan's dates are counted on the same
 * runway the Planning Stage draws; nothing here writes an event's date. The event's creation day rides along, from the
 * row the Suppliers render already opened (`eventRowOnce`).
 *
 * `null` = the task read was refused — Still needed then says "Couldn't read the date", never "No date yet".
 */
export async function readStillNeededTaskDates(
  supabase: SupabaseClient,
  eventId: string,
  opts: {
    event: {
      event_type?: string | null;
      event_date?: string | null;
      date_candidates?: string[] | null;
      date_window_start?: string | null;
      ceremony_type?: string | null;
    } | null;
    profile: PlanningProfile | null | undefined;
  },
): Promise<PlanTaskDate[] | null> {
  try {
    const row = await eventRowOnce(supabase, eventId, 'event_id, created_at', () =>
      supabase.from('events').select('event_id, created_at').eq('event_id', eventId).maybeSingle(),
    );
    const createdAt = (row as { data?: { created_at?: string | null } | null }).data?.created_at ?? null;
    const ev = opts.event;
    const agenda = await fetchPreparationAgenda({
      supabase,
      eventId,
      eventDate: ev?.event_date ?? null,
      ceremonyType: ev?.ceremony_type ?? null,
      now: new Date(),
      event: {
        event_type: ev?.event_type ?? null,
        event_date: ev?.event_date ?? null,
        date_candidates: ev?.date_candidates ?? null,
        date_window_start: ev?.date_window_start ?? null,
        created_at: createdAt,
      },
      profile: opts.profile,
      only: 'todo',
    });
    if (agenda.unread.includes('task')) return null;
    return agenda.items.filter((i) => i.source === 'task').map((i) => ({ templateKey: i.templateKey, dateIso: i.dateIso }));
  } catch {
    return null;
  }
}
