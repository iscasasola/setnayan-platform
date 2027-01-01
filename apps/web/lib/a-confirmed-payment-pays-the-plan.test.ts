/**
 * 💰 A CONFIRMED PAYMENT PAYS THE PLAN DOWN, ON BOTH SIDES (walk, 24 Dec 2026).
 *
 * A booking made from an accepted quote: the couple paid ₱7,000 of ₱35,000 and the shop confirmed it. The shop's own
 * Book & Budget went on reading "Paid ₱0 · To collect ₱35,000", offered "Ask for ₱7,000", and its Money page read
 * "₱0 received" over "This year ₱7,000 received". The couple's plan never ticked "First payment". The payment names no
 * instalment (`schedule_instance_seq` null) and the plan was matched by that name alone.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  canClearPlan,
  computePlanRollup,
  computeStepper,
  installmentAPaymentFinishes,
  paymentsToName,
  type PaymentSeqState,
  type PlanInstance,
} from './vendor-service-payment-schedules';
import { planPaymentOf } from './plan-payments';
import { priceSummaryOf } from './price-summary';
import { paydayRowsSettled } from './vendor-payday-read';
import type { PaydayInstallmentRow } from './vendor-cashflow';

const inst = (seq: number, label: string, amount: number | null, due: string | null): PlanInstance =>
  ({ seq, label, amount_kind: 'fixed', amount_php: amount, percent_bps: null, due_date: due }) as unknown as PlanInstance;
const PLAN = [inst(0, 'First payment', 7000, '2026-12-25'), inst(1, 'Final balance', 28000, '2028-10-31')];
const pay = (amount: number, over: Partial<PaymentSeqState> = {}): PaymentSeqState => ({
  schedule_instance_seq: null,
  vendor_confirmed: true,
  amount_php: amount,
  ...over,
});
const states = (p: PaymentSeqState[], plan = PLAN) => computeStepper(plan, p).map((s) => s.state);

test('a confirmed first payment that names no instalment ticks the first one', () => {
  assert.deepEqual(states([pay(7000)]), ['paid', 'due']);
  const r = computePlanRollup(computeStepper(PLAN, [pay(7000)]));
  assert.equal(r.received, 7000);
  assert.deepEqual(r.next, { label: 'Final balance', amountPhp: 28000, dueDate: '2028-10-31' });
});

test('only a confirmed one is paid: a logged one waits, a refused one is neither', () => {
  assert.deepEqual(states([pay(7000, { vendor_confirmed: false })]), ['pending', 'due']);
  assert.deepEqual(states([pay(7000, { vendor_confirmed: false, refused: true })]), ['due', 'due']);
});

test('part of an instalment is counted, and leaves it due for the rest', () => {
  const steps = computeStepper(PLAN, [pay(7000), pay(5000)]);
  assert.deepEqual(steps.map((s) => s.state), ['paid', 'due']);
  const r = computePlanRollup(steps);
  assert.equal(r.received, 12000);
  assert.equal(r.next?.amountPhp, 23000);
  const s = priceSummaryOf(steps, 'supplier', { today: '2026-12-26' });
  assert.equal(s.paidPhp, 12000);
  assert.equal(s.leftPhp, 23000);
});

test('part confirmed and the rest logged: it waits, and only the rest is what waits', () => {
  const steps = computeStepper(PLAN, [pay(7000), pay(5000), pay(23000, { vendor_confirmed: false })]);
  assert.deepEqual(steps.map((s) => s.state), ['paid', 'pending']);
  const r = computePlanRollup(steps);
  assert.equal(r.received, 12000);
  assert.equal(r.pending, 23000);
  assert.equal(r.next?.amountPhp, 23000);
});

test('a payment that names its instalment stays on it, and what it does not need carries on', () => {
  const plan = [inst(0, 'A', 10000, null), inst(1, 'B', 10000, null), inst(2, 'C', 10000, null)];
  assert.deepEqual(states([pay(10000, { schedule_instance_seq: 1 })], plan), ['due', 'paid', 'due']);
  assert.deepEqual(states([pay(15000, { schedule_instance_seq: 0 }), pay(5000)], plan), ['paid', 'paid', 'due']);
  assert.deepEqual(states([pay(4000, { schedule_instance_seq: 0 })], plan), ['due', 'due', 'due']);
});

test('more than the price never reads as more than the plan', () => {
  const r = computePlanRollup(computeStepper(PLAN, [pay(50000)]));
  assert.equal(r.received, 35000);
  assert.equal(r.next, null);
});

test('an instalment with no amount yet stops an unnamed payment', () => {
  assert.deepEqual(states([pay(50000)], [inst(0, 'A', null, null), inst(1, 'B', 10000, null)]), ['due', 'due']);
});

test('"Mark payment cleared" opens only when the database would accept it: confirmed payments cover every instalment', () => {
  assert.equal(canClearPlan(computeStepper(PLAN, [pay(7000), pay(5000)])), false, 'not paid in full');
  assert.equal(canClearPlan(computeStepper(PLAN, [pay(35000)])), true, 'one payment may cover the whole plan');
  assert.equal(canClearPlan(computeStepper(PLAN, [pay(7000, { schedule_instance_seq: 0 }), pay(28000, { schedule_instance_seq: 1 })])), true);
});

test('the payments that went unnamed are given the instalment they paid, before the plan is cleared', () => {
  const rows = [pay(7000), pay(5000, { vendor_confirmed: false, refused: true }), pay(5000), pay(23000, { schedule_instance_seq: 1 })];
  assert.deepEqual(paymentsToName(PLAN, rows), [{ index: 0, seq: 0 }]);
  assert.equal(canClearPlan(computeStepper(PLAN, rows)), true);
  const act = readFileSync('app/vendor-dashboard/messages/[threadId]/pay-confirm-actions.ts', 'utf8');
  assert.ok(act.indexOf('paymentsToName(') > act.indexOf('ev.marketplace_vendor_id !== profile.vendor_profile_id') && act.indexOf('paymentsToName(') < act.indexOf("rpc('clear_vendor_payment_plan'"));
});

test('a payment logged now takes the name of the instalment it finishes', () => {
  assert.equal(installmentAPaymentFinishes(PLAN, [], 7000), 0);
  assert.equal(installmentAPaymentFinishes(PLAN, [pay(7000, { schedule_instance_seq: 0 })], 5000), null);
  assert.equal(installmentAPaymentFinishes(PLAN, [pay(7000, { schedule_instance_seq: 0 }), pay(5000)], 23000), 1);
  const src = readFileSync('app/dashboard/[eventId]/vendors/actions.ts', 'utf8');
  assert.match(src, /schedule_instance_seq: instalmentSeq/);
  assert.match(readFileSync('app/dashboard/[eventId]/budget/actions.ts', 'utf8'), /scheduleInstanceSeq \?\?= await installmentForPayment/);
});

test("the first payment's refusal stands on the booking, and is read there", () => {
  const row = { schedule_instance_seq: null, amount_php: '7000.00', is_deposit_record: true, vendor_confirmed_at: null, payment_refused_at: null };
  assert.equal(planPaymentOf(row, '2026-12-24T00:00:00Z').refused, true);
  assert.equal(planPaymentOf(row, null).refused, false);
  assert.equal(planPaymentOf({ ...row, is_deposit_record: false }, '2026-12-24T00:00:00Z').refused, false);
  assert.equal(planPaymentOf({ ...row, vendor_confirmed_at: 'x' }, '2026-12-24T00:00:00Z').refused, false);
});

const BOOKING = 'b1';
const paydayRow = (seq: number, amount: number, confirmed = false): PaydayInstallmentRow =>
  ({ event_vendor_id: BOOKING, event_id: 'e1', event_name: 'E', event_date: null, seq, label: `P${seq}`, amount_php: amount, due_date: null, confirmed }) as PaydayInstallmentRow;
const led = (amount: number, confirmed = true) => ({
  vendor_id: BOOKING,
  schedule_instance_seq: null,
  amount_php: amount,
  is_deposit_record: false,
  vendor_confirmed_at: confirmed ? 'x' : null,
  payment_refused_at: null,
});

test("the shop's Money page counts the same money: what came in, and the rest still to come", () => {
  const rows = paydayRowsSettled([paydayRow(0, 7000), paydayRow(1, 28000)], {
    planned: new Set([BOOKING]),
    payments: [led(7000), led(5000), led(1000, false)],
    declinedAt: new Map(),
  });
  assert.deepEqual(rows.map((r) => [Number(r.amount_php), r.confirmed]), [[7000, true], [5000, true], [23000, false]]);
  assert.equal(new Set(rows.map((r) => `${r.event_vendor_id}:${r.seq}`)).size, 3);
});

test('a booking with no plan keeps the rows the database wrote', () => {
  const rows = [paydayRow(1, 7000, true), paydayRow(2, 28000)];
  assert.deepEqual(paydayRowsSettled(rows, { planned: new Set(), payments: [led(7000)], declinedAt: new Map() }), rows);
});

test('every screen that lists what is to come hands the ledger in', () => {
  for (const f of [
    'app/vendor-dashboard/customers/_components/money-segment.tsx',
    'app/vendor-dashboard/customers/page.tsx',
    'app/vendor-dashboard/clients/[eventId]/page.tsx',
    'lib/vendor-overview.ts',
    'lib/vendor-store-graphs.server.ts',
  ]) assert.match(readFileSync(f, 'utf8'), /readVendorPaydayInstallments\([^)]*ledgerAdmin: /, f);
});

test("the supplier page's payment rows say the answer, and a confirmed one has no Delete to swipe to", () => {
  const card = readFileSync('app/dashboard/[eventId]/_components/vendor-itemization-card.tsx', 'utf8');
  assert.match(card, /standingWords\(standing, vendorName\)/);
  assert.match(card, /answered \|\| standing === 'own'\s*\?\s*paymentNoteLabel\(p\.notes\)/);
  assert.match(card, /if \(!paymentRemovable\(standing\)\) return <li/);
});

test('the opened plan in the chat gets room under the pins, as an opened pin does', () => {
  const live = readFileSync('app/vendor-dashboard/messages/[threadId]/_components/vendor-payment-live.tsx', 'utf8');
  assert.match(live, /data-chat-pin-open=\{foldOpen \? '' : undefined\}/);
  assert.match(live, /Paid \{formatLongTimestamp\(p\.paidAt\)\}/, 'the day a payment was made is a raw date again');
});
