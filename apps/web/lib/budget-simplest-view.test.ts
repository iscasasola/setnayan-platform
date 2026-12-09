/**
 * The simplest Budget's pure readers (owner-approved 3 Dec 2026): Due next per payment, By category against the
 * suggested share, and where a logged payment stands. Executed, not grepped.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeEventMoney, type MoneyInputs } from './budget-truth';
import { buildBudgetLedger } from './budget-ledger';
import {
  categoryBars,
  dueDayWords,
  groupTotals,
  buildBudgetList,
  paymentRemovable,
  paymentStanding,
  pickDueNext,
  standingWords,
} from './budget-page-view';
import type { VendorPricingLookup } from './budget';

const NOW = new Date('2026-01-01T00:00:00.000Z');
const money = (over: Partial<MoneyInputs> = {}) =>
  computeEventMoney({
    now: NOW,
    targetCentavos: 100_000_000,
    vendors: [
      { vendor_id: 'a', event_id: 'e', category: 'venue', vendor_name: 'Alpha Hall', status: 'contracted', total_cost_php: 100_000 },
    ],
    lineItems: [
      { line_item_id: 'a1', vendor_id: 'a', label: 'Half', amount_php: 50_000, due_date: '2025-12-20' },
      { line_item_id: 'a2', vendor_id: 'a', label: 'Balance', amount_php: 50_000, due_date: '2026-01-05' },
    ],
    payments: [],
    orders: [],
    costs: [
      { cost_id: 'c1', plan_group_id: 'other', label: 'Tips for the crew', amount_php: 5_000, paid_php: 0, due_date: '2026-01-03' },
      { cost_id: 'c2', plan_group_id: 'other', label: 'Church offering', amount_php: 2_000, paid_php: 0, due_date: null },
    ],
    pricing: new Map() as VendorPricingLookup,
    packageLockedCentavos: new Map(),
    benchmarks: [],
    ...over,
  });

test('Due next lists EVERY dated payment still owed, per payment, earliest first — expenses with a date included', () => {
  const rows = pickDueNext(money().lines);
  assert.deepEqual(
    rows.map((r) => [r.dueDate, r.name, r.label, r.amountPhp, r.overdue]),
    [
      ['2025-12-20', 'Alpha Hall', 'Half', 50_000, true],
      ['2026-01-03', 'Tips for the crew', null, 5_000, false],
      ['2026-01-05', 'Alpha Hall', 'Balance', 50_000, false],
    ],
  );
  assert.equal(rows[1]!.costId, 'c1');
  assert.equal(rows[0]!.vendorId, 'a');
});

test('a paid line leaves Due next', () => {
  const rows = pickDueNext(
    money({ payments: [{ payment_id: 'p', vendor_id: 'a', line_item_id: 'a1', amount_php: 50_000, paid_at: '2025-12-19' }] }).lines,
  );
  assert.equal(rows.some((r) => r.label === 'Half'), false);
});

test('day words spell the resolver’s count and add no threshold', () => {
  assert.equal(dueDayWords(-5), '5 days late');
  assert.equal(dueDayWords(-1), '1 day late');
  assert.equal(dueDayWords(0), 'today');
  assert.equal(dueDayWords(2), 'in 2 days');
  assert.equal(dueDayWords(null), null);
});

test('By category measures agreed against the suggested share; no share → no percentage', () => {
  const m = money();
  const venueBucket = m.lines.find((l) => l.vendorId === 'a')!.bucket;
  const ledger = buildBudgetLedger({ money: m, savedPlanPhp: new Map([[venueBucket, 80_000]]) });
  const { booked } = categoryBars(ledger.rows, m.lines);
  const venue = booked.find((b) => b.bucketId === venueBucket)!;
  assert.equal(venue.sharePhp, 80_000);
  assert.equal(venue.ofSharePct, 125, '100,000 agreed against an 80,000 share');
  assert.equal(venue.count, 1);
  assert.equal(venue.countWord, 'supplier');
  const other = booked.find((b) => b.bucketId === 'other')!;
  assert.equal(other.sharePhp, null);
  assert.equal(other.ofSharePct, null, 'never a percentage against ₱0');
});

test('a category with a share and nothing agreed waits under "the other categories"', () => {
  const m = money();
  const ledger = buildBudgetLedger({ money: m, savedPlanPhp: new Map([['catering', 300_000]]) });
  const { others } = categoryBars(ledger.rows, m.lines);
  assert.deepEqual(others.map((b) => b.bucketId), ['catering']);
});

test('group totals are sums of the list’s own rows', () => {
  const list = buildBudgetList(money());
  const t = groupTotals(list);
  assert.equal(t.suppliersOwedPhp, 100_000);
  assert.equal(t.expensesOwedPhp, 7_000);
  assert.equal(t.ordersPaidPhp, 0);
});

test('a payment’s standing, and who may remove it', () => {
  assert.equal(paymentStanding({ onSetnayan: true, vendorConfirmedAt: null, paymentRefusedAt: null }), 'waiting');
  assert.equal(paymentStanding({ onSetnayan: true, vendorConfirmedAt: '2026-01-01', paymentRefusedAt: null }), 'confirmed');
  assert.equal(paymentStanding({ onSetnayan: true, vendorConfirmedAt: null, paymentRefusedAt: '2026-01-01' }), 'refused');
  assert.equal(paymentStanding({ onSetnayan: false, vendorConfirmedAt: null, paymentRefusedAt: null }), 'own');
  assert.equal(paymentRemovable('confirmed'), false, 'a confirmed payment stays');
  assert.equal(paymentRemovable('waiting'), true);
  assert.equal(standingWords('waiting', 'Alpha Hall'), 'Logged · waiting for Alpha Hall to confirm');
  assert.equal(standingWords('refused', 'Alpha Hall'), 'Alpha Hall says it hasn’t arrived');
});
