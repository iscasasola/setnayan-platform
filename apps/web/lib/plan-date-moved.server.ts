import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { manilaTodayIso } from '@/lib/vendor-cashflow';
import { knownEventDay } from '@/lib/event-date-words';
import { isDateMove, stayedDueDates } from '@/lib/plan-date-moved';

type PlanFacts = { planMadeAt: string | null; steps: Parameters<typeof stayedDueDates>[0]['steps'] };

/**
 * For each plan, the payments whose due date stayed while the event's date moved (`lib/plan-date-moved.ts`). A refused
 * read is logged and says nothing: the line is a note beside a date that is drawn either way.
 */
export async function readStayedDueDates(client: SupabaseClient, eventId: string, plans: readonly PlanFacts[]): Promise<number[][]> {
  const none = plans.map(() => [] as number[]);
  if (!plans.some((p) => p.steps.some((s) => s.due_date !== null && s.state !== 'paid'))) return none;
  const [event, changes] = await Promise.all([
    client.from('events').select('event_date, event_date_precision').eq('event_id', eventId).maybeSingle(),
    client
      .from('booking_changes')
      .select('from_value, to_value, changed_at')
      .eq('event_id', eventId)
      .eq('field', 'event_date')
      .order('changed_at', { ascending: false })
      .limit(20),
  ]);
  const failed = event.error ?? changes.error;
  if (failed) {
    logQueryError('readStayedDueDates', failed, { eventId }, 'graceful_degrade');
    return none;
  }
  const ev = event.data as { event_date: string | null; event_date_precision: string | null } | null;
  const moves = (changes.data ?? []) as { from_value: string | null; to_value: string | null; changed_at: string }[];
  const dateMovedAt = moves.find((m) => isDateMove(m.from_value, m.to_value))?.changed_at ?? null;
  const eventDay = knownEventDay(ev?.event_date, ev?.event_date_precision);
  const todayIso = manilaTodayIso();
  return plans.map((p) => stayedDueDates({ ...p, dateMovedAt, eventDay, todayIso }));
}
