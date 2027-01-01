import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { manilaMidnightIso } from '@/lib/supplier-today-v2.server';
import { readChecklistDoneSince } from '@/lib/checklist';
import type { EventTodayDone } from '@/lib/event-today';
import { paymentWaitsForConfirm } from '@/lib/paid-to-vendor';
import { describeSupplierBalance, fetchVendorBudgetSummary, type SupplierBalance, type VendorBudgetSummary } from '@/lib/budget';
import { endedForNow } from '@/lib/booked-by-payment';
import { formatPhp } from '@/lib/php';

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
 *     the supplier and, to somebody who may see amounts (`money_shown`), what is left to pay by Budget's own answer.
 *
 * Every read is the viewer's own (RLS decides what they may see). Any refusal → `null`: the list then SAYS it could not
 * read what was finished, and never claims "You're done for today" over a read that did not happen.
 */
export async function readEventDoneToday(supabase: SupabaseClient, eventId: string, todayIso: string): Promise<EventTodayDone[] | null> {
  const since = manilaMidnightIso(todayIso);
  const [tasks, steps, pays] = await Promise.all([
    // The plan's own table is read beside its one reader (`lib/checklist.ts`), never here.
    readChecklistDoneSince(supabase, eventId, since),
    supabase.from('event_preparation_items').select('item_id, label').eq('event_id', eventId).gte('completed_at', since).order('completed_at', { ascending: true }),
    supabase.from('event_vendor_payments').select('payment_id, vendor_id, vendor_confirmed_at, payment_refused_at, is_deposit_record').eq('event_id', eventId).is('payment_refused_at', null).gte('created_at', since).order('created_at', { ascending: true }),
  ]);
  if (tasks === null) return null;
  const bad = [steps, pays].find((r) => r.error);
  if (bad) {
    logQueryError('event-today: done today', bad.error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const payRows = (pays.data ?? []) as Array<{ payment_id: string; vendor_id: string; vendor_confirmed_at: string | null; payment_refused_at: string | null; is_deposit_record: boolean | null }>;
  let names = new Map<string, string>();
  const shopConfirms = new Set<string>();
  const refusedFirst = new Set<string>();
  const balances = new Map<string, SupplierBalance>();
  if (payRows.length > 0) {
    const ids = [...new Set(payRows.map((p) => p.vendor_id))];
    const vendors = await supabase.from('event_vendors').select('vendor_id, vendor_name, marketplace_vendor_id, deposit_declined_at').in('vendor_id', ids);
    if (vendors.error) {
      logQueryError('event-today: done today (suppliers)', vendors.error, { event_id: eventId }, 'graceful_degrade');
      return null;
    }
    for (const v of (vendors.data ?? []) as Array<{ vendor_id: string; marketplace_vendor_id: string | null; deposit_declined_at: string | null }>) {
      if (v.marketplace_vendor_id) shopConfirms.add(v.vendor_id);
      if (v.deposit_declined_at) refusedFirst.add(v.vendor_id);
    }
    names = new Map(((vendors.data ?? []) as Array<{ vendor_id: string; vendor_name: string | null }>).map((v) => [v.vendor_id, v.vendor_name?.trim() || 'your supplier']));
  }
  // Budget's own answer for each supplier paid today, asked only of a payment that is not waiting for the shop.
  await Promise.all(
    [...new Set(payRows.filter((p) => !paymentWaitsForConfirm(p, shopConfirms.has(p.vendor_id))).map((p) => p.vendor_id))].map(async (id) => {
      balances.set(id, balanceToSay(await fetchVendorBudgetSummary(supabase, eventId, id).catch(() => null)));
    }),
  );
  return [
    // A first payment the shop said never came is not done (its "no" sits on the booking, not on the row); one it has not
    // answered yet is recorded, not paid: Budget beside this read ₱0 paid (couple walk, 24 Dec 2026).
    ...payRows
      .filter((p) => !(p.is_deposit_record && refusedFirst.has(p.vendor_id)))
      .map((p) => ({
        key: `${PAID_ROW}${p.payment_id}`,
        ...finishedPayment(names.get(p.vendor_id) ?? 'your supplier', paymentWaitsForConfirm(p, shopConfirms.has(p.vendor_id)) ? 'waits' : balances.get(p.vendor_id)),
      })),
    ...tasks.map((t) => ({ key: `done:task:${t.item_id}`, title: t.title?.trim() || 'A plan task', line: 'Done' })),
    ...((steps.data ?? []) as Array<{ item_id: string; label: string | null }>).map((t) => ({ key: `done:step:${t.item_id}`, title: t.label?.trim() || 'A plan step', line: 'Done' })),
  ];
}

const PAID_ROW = 'done:pay:';

/** The same rows for somebody who can't record a payment (a coordinator): what the hosts paid is not on their list. */
export function doneWithoutPayments(done: EventTodayDone[] | null): EventTodayDone[] | null {
  return done?.filter((d) => !d.key.startsWith(PAID_ROW)) ?? null;
}

/** Budget's balance for this supplier, or `unknown` where the viewer may not see amounts or a read did not answer. */
function balanceToSay(s: VendorBudgetSummary | null): SupplierBalance {
  const v = s?.vendor as { money_shown?: boolean; package_role?: string | null } | undefined;
  if (!s || v?.money_shown !== true) return { state: 'unknown' };
  const balance = describeSupplierBalance({ ...s, ended: endedForNow(s.vendor) });
  if (balance.state !== 'settled' && balance.state !== 'overpaid') return balance;
  if (s.itemizedTotal > 0) return balance;
  // Nothing agreed to measure against. A part of a package has its total on the package.
  return { state: v.package_role === 'covered' ? 'unknown' : 'no_total' };
}

/**
 * The row is struck through, so it says "Pay …" only when nothing is left to pay. Otherwise it names what was finished:
 * recording a payment.
 */
export function finishedPayment(who: string, balance: SupplierBalance | 'waits' | undefined): { title: string; line: string } {
  if (balance === 'waits') return { title: `Pay ${who}`, line: 'Recorded · waiting for them to confirm' };
  const recorded = (line: string) => ({ title: `Record a payment to ${who}`, line });
  switch (balance?.state) {
    case 'settled':
    case 'overpaid':
      return { title: `Pay ${who}`, line: 'Paid · Done' };
    case 'owing':
      return recorded(`Recorded · ${formatPhp(balance.amountPhp)} left`);
    case 'no_total':
      return recorded('Recorded · no agreed total yet');
    default:
      return recorded('Recorded'); // hidden, unread, ended, or a booking whose payments are not tracked
  }
}
