/**
 * 💸 A REFUND IS READ THE SAME EVERYWHERE. ₱30,000 agreed in two halves, the first ₱15,000 confirmed; the shop gives some or
 * all of it back. Every reader that adds payments up says one figure for what is paid and for what is still to pay, the
 * payment itself stays in the list as it was logged, and an ask that was paid does not come back.
 *
 * 🔒 The rule is `lib/refunds-taken-off.ts`. The last test names every file that reads the payments and adds them up.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { computeEventMoney, type MoneyInputs, type VendorMoneyRow } from './budget-truth';
import { buildBudgetList, withPlanDues } from './budget-page-view';
import { paidToVendorPhp } from './paid-to-vendor';
import { paymentHistory } from './payment-history';
import { planPaymentOf, type PlanPaymentRow } from './plan-payments';
import { takeRefundsOff } from './refunds-taken-off';
import { refundsTakenOff } from './refunds-taken-off-read';
import { computeStepper, markEstimated, stepOpenPhp, stepReceivedPhp, type PlanInstance } from './vendor-service-payment-schedules';
import { withAsks } from './asked-estimates';
import { computeMonthlySubtotals, ledgerEarningRows, refundRows, type LedgerBooking, type LedgerPayment } from './vendor-earnings';

const NOW = new Date('2026-12-30T04:00:00Z');
const PLAN: PlanInstance[] = [
  { seq: 0, label: 'First payment', amount_php: 15000, due_date: '2026-12-29' } as PlanInstance,
  { seq: 1, label: 'Balance', amount_php: 15000, due_date: '2027-06-26' } as PlanInstance,
];
const pay = (over: Record<string, unknown> = {}) => ({
  payment_id: 'p1', vendor_id: 'v1', event_id: 'e1', line_item_id: null, amount_php: 15000, paid_at: '2026-12-29', created_at: '2026-12-29T03:00:00Z',
  vendor_confirmed_at: '2026-12-29T04:00:00Z', payment_refused_at: null, is_deposit_record: true, method: 'gcash', schedule_instance_seq: null,
  ...over,
});
const after = (backPhp: number, payments = [pay()]) => takeRefundsOff(payments, new Map(backPhp ? [['v1', backPhp * 100]] : []));

/** Every reader's own answer for one booking: [paid, still to pay]. */
function everyReader(backPhp: number) {
  const rows = after(backPhp);
  const money = computeEventMoney({
    now: NOW, targetCentavos: null, lineItems: [], orders: [], costs: [], pricing: new Map(), packageLockedCentavos: new Map(), benchmarks: [],
    vendors: [{
      vendor_id: 'v1', event_id: 'e1', category: 'catering', vendor_name: 'Rehearsal Catering Co.', status: 'contracted', total_cost_php: 30000, transport_php: null,
      food_allowance_php: null, deposit_paid_php: null, covers_plan_groups: [], archived_at: null, voided_by_fraud: false, package_role: null,
      event_vendor_package_id: null, marketplace_vendor_id: 'shop1',
    } as VendorMoneyRow],
    payments: rows,
  } as unknown as MoneyInputs);
  const supplier = buildBudgetList(money).suppliers![0]!;
  const steps = computeStepper(PLAN, rows.map((p) => planPaymentOf(p as unknown as PlanPaymentRow, null)));
  const history = paymentHistory({ rowsOrNull: rows as never, totalCentavos: 3_000_000, viewer: 'couple', otherName: 'Rehearsal Catering Co.', supplierConfirms: true });
  assert.equal(history.state, 'rows');
  const h = history as Extract<typeof history, { state: 'rows' }>;
  return {
    figures: {
      budget: [money.paid, money.stillOwed],
      'the supplier in Budget': [supplier.paidPhp, supplier.owedPhp],
      'the booking': [paidToVendorPhp(rows, null, true), 30000 - paidToVendorPhp(rows, null, true)],
      'the plan': [steps.reduce((n, s) => n + stepReceivedPhp(s), 0), steps.reduce((n, s) => n + (s.state === 'paid' ? 0 : stepOpenPhp(s)), 0)],
      'the chat': [h.paidCentavos / 100, (h.remainingCentavos ?? NaN) / 100],
    },
    supplier, history: h, steps,
  };
}

test('all of it given back: ₱0 paid and ₱30,000 still to pay, in every reader', () => {
  const r = everyReader(15000);
  for (const [who, figures] of Object.entries(r.figures)) assert.deepEqual(figures, [0, 30000], who);
  assert.equal(r.supplier.givenBackPhp, 15000, 'what went back is not said beside it');
  assert.equal(r.history.summary, '₱0 paid of ₱30,000 · ₱15,000 given back · ₱30,000 remaining');
  assert.deepEqual(r.steps.map((s) => s.state), ['due', 'due']);
});

test('a part of it given back: ₱10,000 paid and ₱20,000 still to pay, in every reader', () => {
  const r = everyReader(5000);
  for (const [who, figures] of Object.entries(r.figures)) assert.deepEqual(figures, [10000, 20000], who);
  assert.equal(r.supplier.givenBackPhp, 5000);
});

test('nothing given back: nothing says so', () => {
  const r = everyReader(0);
  for (const [who, figures] of Object.entries(r.figures)) assert.deepEqual(figures, [15000, 15000], who);
  assert.equal(r.supplier.givenBackPhp, undefined);
  assert.doesNotMatch(r.history.summary, /given back/);
});

test('the payment stays as it was logged; the newest confirmed one gives first; a waiting or refused one never does', () => {
  const second = pay({ payment_id: 'p2', amount_php: 4000, vendor_confirmed_at: '2026-12-30T01:00:00Z', is_deposit_record: false });
  const waiting = pay({ payment_id: 'p3', amount_php: 9000, vendor_confirmed_at: null, is_deposit_record: false });
  const refused = pay({ payment_id: 'p4', amount_php: 9000, payment_refused_at: '2026-12-30T02:00:00Z', is_deposit_record: false });
  const rows = after(6000, [pay(), second, waiting, refused]);
  assert.deepEqual(rows.map((p) => [p.payment_id, p.amount_php, (p as { given_back_php?: number }).given_back_php ?? 0]), [['p1', 15000, 2000], ['p2', 4000, 4000], ['p3', 9000, 0], ['p4', 9000, 0]]);
});

test('an ask that was paid stays answered after the refund, and the estimate it stood for is an estimate again', () => {
  const ask = { event_vendor_id: 'v1', amount_php: 15000, due_date: '2026-12-31', created_at: '2026-12-29T01:00:00Z' };
  const at = (rows: ReturnType<typeof after>) => {
    const payments = rows.map((p) => planPaymentOf(p as unknown as PlanPaymentRow, null));
    return withAsks(markEstimated(computeStepper(PLAN, payments), true), [ask], payments).map((s) => Boolean(s.asked));
  };
  assert.deepEqual(at([]), [true, false], 'before it was paid the ask is a payment due');
  assert.deepEqual(at(after(0)), [false, false]);
  assert.deepEqual(at(after(15000)), [false, false], 'a refund asked for the money again');
});

test('the year: the refund counts in the month it was recorded, by the day in Manila, and the payment keeps its month', () => {
  const bookings = [{ vendor_id: 'v1', event_id: 'e1', category: 'catering' }] as unknown as LedgerBooking[];
  const payments = [pay({ paid_at: '2026-10-05' })] as unknown as LedgerPayment[];
  // 11 pm UTC on Nov 30 is Dec 1 in Manila.
  const refunds = [{ refund_id: 'r1', event_vendor_id: 'v1', event_id: 'e1', amount_php: 15000, created_at: '2026-11-30T23:00:00Z' }];
  const { ytdTotal, months } = computeMonthlySubtotals([...ledgerEarningRows(bookings, payments, new Map()), ...refundRows(bookings, refunds, new Map())], NOW);
  const month = (ym: string) => months.find((m) => m.ym === ym)!;
  assert.equal(ytdTotal, 0);
  assert.deepEqual([month('2026-10').total_php, month('2026-10').order_count], [15000, 1]);
  assert.equal(month('2026-11').total_php, 0);
  assert.deepEqual([month('2026-12').total_php, month('2026-12').given_back_php, month('2026-12').order_count], [-15000, 15000, 0]);
});

test('refunds that could not be read are not "nothing was given back"; with no confirmed payment none are asked for', async () => {
  const answer = (res: object) => ({ from: () => ({ select: () => ({ in: () => ({ is: async () => res }) }) }) }) as unknown as SupabaseClient;
  assert.equal(await refundsTakenOff([pay()], answer({ data: null, error: { message: 'refused' } })), null);
  const read = await refundsTakenOff([pay()], answer({ data: [{ event_vendor_id: 'v1', amount_php: '5000.00' }], error: null }));
  assert.equal((read![0] as { given_back_php?: number }).given_back_php, 5000);
  const never = { from: () => assert.fail('asked') } as unknown as SupabaseClient;
  assert.equal((await refundsTakenOff([pay({ vendor_confirmed_at: null })], never))!.length, 1);
});

test('Due next lists the days of an agreed plan; an estimate has none, and never more than is still owed', () => {
  const none = { rows: [], overduePhp: 0, dueSoonPhp: 0 };
  const who = (owedPhp: number) => [{ vendorId: 'v1', name: 'Rehearsal Catering Co.', service: 'Catering', owedPhp }];
  const paid = after(0).map((p) => planPaymentOf(p as unknown as PlanPaymentRow, null));
  const steps = computeStepper(PLAN, paid);
  const due = withPlanDues(none, who(15000), new Map([['v1', { steps }]]), NOW);
  assert.deepEqual(due.rows.map((r) => [r.dueDate, r.label, r.amountPhp]), [['2027-06-26', 'Balance', 15000]]);
  assert.deepEqual(withPlanDues(none, who(15000), new Map([['v1', { steps: markEstimated(steps, true) }]]), NOW).rows, []);
  assert.deepEqual(withPlanDues(none, who(4000), new Map([['v1', { steps }]]), NOW).rows.map((r) => r.amountPhp), [4000]);
  assert.deepEqual(withPlanDues(due, who(15000), new Map([['v1', { steps }]]), NOW).rows.length, 1, 'a supplier already in the list is there twice');
});

test('whoever adds payments up takes the refunds off', () => {
  const read = (f: string) => readFileSync(join(process.cwd(), f), 'utf8');
  for (const f of [
    'lib/budget.ts', 'lib/budget-truth.ts', 'lib/booked-plans.server.ts', 'lib/booked-money-step.server.ts', 'lib/package-line-payments.ts',
    'lib/vendor-service-payment-schedules.server.ts', 'lib/vendor-payday-read.ts', 'lib/preparation.ts', 'lib/setnayan-ai-snapshot.ts', 'lib/upcoming-items.ts',
  ]) assert.match(read(f), /await refundsTakenOff\(/, f);
  // Whoever says when a line of the couple's own ledger is due asks whether it is open again only because of a refund.
  for (const f of ['lib/budget.ts', 'lib/preparation.ts', 'lib/setnayan-ai-snapshot.ts', 'lib/upcoming-items.ts']) assert.match(read(f), /reopenedByRefund\(/, f);
});
