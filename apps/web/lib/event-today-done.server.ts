import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { manilaMidnightIso } from '@/lib/supplier-today-v2.server';
import type { EventTodayDone } from '@/lib/event-today';

/**
 * lib/event-today-done.server.ts — WHAT THIS EVENT FINISHED TODAY, for the greyed rows at the end of Today's list
 * (owner 1 Dec 2026, answer 7 on the simpler event dashboard: *"done rows stay greyed until midnight"*; drawing
 * `prototypes/event_dashboard_simpler_2026-12-01/` T2 · T3).
 *
 * Rule 0 rule 3, as the supplier's own "done today" (`lib/supplier-today-v2.server.ts` `readDoneToday`): NO table of
 * its own — each answer is read off the column that already stamps it, since Manila's midnight:
 *
 *   · a plan task ticked   — `event_checklist_items.completed_at` (the trigger stamps it on the tick);
 *   · a hand-added step    — `event_preparation_items.completed_at`;
 *   · a payment recorded   — `event_vendor_payments.created_at`, not refused (`payment_refused_at` null). The row names
 *     the supplier only: an AMOUNT is read through `event_vendor_money_read` alone, so the done row never prints one.
 *
 * Every read is the viewer's own (RLS decides what they may see). Any refusal → `null`: the list then SAYS it could not
 * read what was finished, and never claims "You're done for today" over a read that did not happen.
 */
export async function readEventDoneToday(supabase: SupabaseClient, eventId: string, todayIso: string): Promise<EventTodayDone[] | null> {
  const since = manilaMidnightIso(todayIso);
  const [tasks, steps, pays] = await Promise.all([
    supabase.from('event_checklist_items').select('item_id, title').eq('event_id', eventId).eq('status', 'done').gte('completed_at', since).order('completed_at', { ascending: true }),
    supabase.from('event_preparation_items').select('item_id, label').eq('event_id', eventId).gte('completed_at', since).order('completed_at', { ascending: true }),
    supabase.from('event_vendor_payments').select('payment_id, vendor_id').eq('event_id', eventId).is('payment_refused_at', null).gte('created_at', since).order('created_at', { ascending: true }),
  ]);
  const bad = [tasks, steps, pays].find((r) => r.error);
  if (bad) {
    logQueryError('event-today: done today', bad.error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const payRows = (pays.data ?? []) as Array<{ payment_id: string; vendor_id: string }>;
  let names = new Map<string, string>();
  if (payRows.length > 0) {
    const ids = [...new Set(payRows.map((p) => p.vendor_id))];
    const vendors = await supabase.from('event_vendors').select('vendor_id, vendor_name').in('vendor_id', ids);
    if (vendors.error) {
      logQueryError('event-today: done today (suppliers)', vendors.error, { event_id: eventId }, 'graceful_degrade');
      return null;
    }
    names = new Map(((vendors.data ?? []) as Array<{ vendor_id: string; vendor_name: string | null }>).map((v) => [v.vendor_id, v.vendor_name?.trim() || 'your supplier']));
  }
  return [
    ...payRows.map((p) => ({ key: `done:pay:${p.payment_id}`, title: `Pay ${names.get(p.vendor_id) ?? 'your supplier'}`, line: 'Paid · Done' })),
    ...((tasks.data ?? []) as Array<{ item_id: string; title: string | null }>).map((t) => ({ key: `done:task:${t.item_id}`, title: t.title?.trim() || 'A plan task', line: 'Done' })),
    ...((steps.data ?? []) as Array<{ item_id: string; label: string | null }>).map((t) => ({ key: `done:step:${t.item_id}`, title: t.label?.trim() || 'A plan step', line: 'Done' })),
  ];
}
