/**
 * AN ENDED BOOKING ASKS FOR NOTHING MORE. What was paid stays on record and so do the dates the hosts wrote down, but no list of
 * what is due and no reminder names them: Today, the calendar file, the supplier's own "still to pay", the assistant.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { bookingEnded, endedForNow, type EndedFacts } from './booked-by-payment';
import { describeSupplierBalance, renderBudgetIcs, type VendorBudgetSummary } from './budget';
import { computeEventMoney, type VendorMoneyRow } from './budget-truth';
import { stripComments } from './strip-comments';
import { fetchUpcomingItems } from './upcoming-items';

const E = '00000000-0000-4000-8000-000000000000';
/** One supplier per standing. Only those that ended, and were not booked again, are out. */
const ROWS: (EndedFacts & { vendor_id: string; vendor_name: string })[] = [
  { vendor_id: 'booked', vendor_name: 'booked', status: 'contracted', booking_ends: [], date_answers: [] },
  { vendor_id: 'undecided', vendor_name: 'undecided', status: 'considering', booking_ends: [{ state: 'taken_back' }], date_answers: [] },
  { vendor_id: 'agreed', vendor_name: 'agreed', status: 'considering', booking_ends: [{ state: 'agreed' }], date_answers: [] },
  { vendor_id: 'released', vendor_name: 'released', status: 'considering', booking_ends: [], date_answers: [{ answer: 'dropped' }] },
  { vendor_id: 'again', vendor_name: 'again', status: 'contracted', booking_ends: [{ state: 'ended_by_setnayan' }], date_answers: [] },
];
const STAND = ['booked', 'undecided', 'again'];

test('ended, and not booked again since', () => {
  assert.deepEqual(ROWS.filter((r) => !endedForNow(r)).map((r) => r.vendor_id), STAND);
  assert.equal(ROWS.filter(bookingEnded).length, 3);
});

test('Today lists no payment due to them', async () => {
  const rows: Record<string, unknown[]> = {
    event_vendor_line_items: ROWS.map((r) => ({ line_item_id: `l-${r.vendor_id}`, vendor_id: r.vendor_id, label: 'Balance', amount_php: 15_000, due_date: '2027-03-24' })),
    event_vendors: ROWS,
  };
  const client = {
    from: (table: string) => {
      let marked = false;
      const q: Record<string, unknown> = {
        then: (ok: (v: unknown) => unknown) => ok({ data: marked ? [] : (rows[table] ?? []), error: null, count: 0 }),
        maybeSingle: () => Promise.resolve({ data: null, error: null }),
      };
      for (const m of ['select', 'eq', 'neq', 'in', 'is', 'gte', 'lte', 'gt', 'lt', 'or', 'order', 'limit', 'range']) q[m] = () => q;
      q.not = (col: string) => ((marked ||= col === 'work_credit_id'), q);
      return q;
    },
    rpc: () => Promise.resolve({ data: null, error: null }),
  } as unknown as SupabaseClient;
  const up = await fetchUpcomingItems({ supabase: client, eventId: E, eventDate: '2027-06-01', ceremonyType: null, now: new Date('2027-01-01T04:00:00Z'), remindersEnabled: false, statutory: false, limit: 50 } as unknown as Parameters<typeof fetchUpcomingItems>[0]);
  assert.deepEqual(up.items.filter((i) => i.source === 'vendor_payment').map((i) => i.id).sort(), STAND.map((id) => `vendor_payment:l-${id}`).sort());
});

test('the calendar file of payments due leaves them out', () => {
  const vendors = ROWS.map((vendor) => ({ vendor, payments: [], lineItems: [{ line_item_id: vendor.vendor_id, label: 'Balance', amount_php: 15_000, due_date: '2027-03-24' }] })) as unknown as VendorBudgetSummary[];
  assert.deepEqual(renderBudgetIcs({ eventName: 'Lab', vendors }).match(/lineitem-\w+/g), STAND.map((id) => `lineitem-${id}`));
});

test('the Budget counts what was paid and does not say "not marked as booked yet"', () => {
  const vendors = ROWS.filter((r) => r.status === 'considering').map((r) => ({ ...r, event_id: E, category: 'venue', total_cost_php: 30_000 })) as unknown as VendorMoneyRow[];
  const money = computeEventMoney({ vendors, lineItems: [], payments: vendors.map((v) => ({ vendor_id: v.vendor_id, line_item_id: null, amount_php: 10_000 })), orders: [], costs: [], targetCentavos: null, pricing: new Map(), packageLockedCentavos: new Map(), benchmarks: [] } as unknown as Parameters<typeof computeEventMoney>[0]);
  assert.deepEqual([money.paid, money.stillOwed], [30_000, 0]);
  assert.deepEqual(money.warnings.filter((w) => w.code === 'payment_without_commitment').map((w) => w.vendorId), ['undecided']);
});

test('the supplier’s own "still to pay" and the assistant’s reminders ask the same question', () => {
  const src = (p: string) => stripComments(readFileSync(p, 'utf8'));
  assert.equal(src('lib/budget.ts').match(/\|\| endedForNow\(vendor\) \? \{ remaining: 0 \}/g)?.length, 2);
  const ai = src('lib/setnayan-ai-snapshot.ts');
  assert.match(ai, /event_vendors\(vendor_name, status, \$\{BOOKING_ENDS_EMBED\}\)/);
  assert.match(ai, /const owedLines = registered && payments \? [^;]*&& !over\(r\)\)/);
});

test('on the supplier’s own page and in Today’s finished rows nothing is left to pay', () => {
  const b = { itemizedTotal: 40_000, paidTotal: 10_000, paymentsMeasured: true, lineItemsMeasured: true };
  assert.deepEqual(describeSupplierBalance({ ...b, ended: true }), { state: 'ended', amountPhp: 0 });
  assert.deepEqual(describeSupplierBalance({ ...b, ended: false }), { state: 'owing', amountPhp: 30_000 });
  const src = (p: string) => stripComments(readFileSync(p, 'utf8'));
  assert.match(src('app/dashboard/[eventId]/_components/vendor-itemization-card.tsx'), /ended: endedForNow\(vendor\)/);
  assert.match(src('lib/event-today-done.server.ts'), /describeSupplierBalance\(\{ \.\.\.s, ended: endedForNow\(s\.vendor\) \}\)/);
});
