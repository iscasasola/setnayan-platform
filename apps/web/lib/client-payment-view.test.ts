/**
 * client-payment-view.test.ts — 💸 ONE CLIENT'S PAYMENT FIGURES ARE THE ROWS' OWN FOLD (THE ONE BUILD B2 §2.3, guard).
 *
 *   1 · with a plan: Agreed · Paid · To collect = `priceSummaryOf`'s total · paid · left — the same fold the rows read;
 *       the Next line is the first payment not received, "Check" when the couple logged it;
 *   2 · an amount not set yet: no total ("—") and To collect is a floor;
 *   3 · no plan: the payday ledger; refused → every figure null + partial — never ₱0, never a smaller total;
 *   4 · booked with no plan and nothing logged → no figures at all (the page says so) — never "₱0 · all paid".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { clientPaymentView } from './client-payment-view';
import { bookingMoney } from './vendor-cashflow';
import { priceSummaryOf } from './price-summary';
import type { StepperInstallment } from './vendor-service-payment-schedules';

const step = (seq: number, label: string, amount: number | null, due: string | null, state: StepperInstallment['state']): StepperInstallment =>
  ({ seq, label, amount_php: amount, due_date: due, amount_kind: 'fixed', percent_bps: null, state }) as StepperInstallment;
const NO_LEDGER = { rows: [], receivedPhp: 0, expectedPhp: 0 };

test('1 · a plan: the figures are priceSummaryOf’s, and Next is the first payment not received', () => {
  const steps = [step(1, 'Downpayment', 8000, '2026-10-01', 'paid'), step(2, 'Balance', 30000, '2026-11-01', 'pending'), step(3, 'Final payment', 8000, '2026-11-08', 'due')];
  const v = clientPaymentView({ steps, clearedAt: null, ledgerMoney: NO_LEDGER, ledgerUnreadable: false, today: '2026-11-07' });
  const plan = priceSummaryOf(steps, 'supplier', { clearedAt: null, today: '2026-11-07' });
  assert.deepEqual([v.agreedPhp, v.paidPhp, v.collectPhp], [plan.totalPhp, plan.paidPhp, plan.leftPhp]);
  assert.deepEqual([v.agreedPhp, v.paidPhp, v.collectPhp], [46000, 8000, 38000]);
  assert.deepEqual(v.next, { amountPhp: 30000, name: 'Balance', dueDate: '2026-11-01', check: true, late: false, dueText: null }, 'a logged payment is not "Check"');
  assert.equal(Math.round(v.meter.paidPct), 17);
  const asked = clientPaymentView({ steps: [step(1, 'Balance', 30000, '2026-11-01', 'due')], clearedAt: null, ledgerMoney: NO_LEDGER, ledgerUnreadable: false, today: '2026-11-07' });
  assert.equal(asked.next?.check, false, 'a payment nobody logged is "Ask", not "Check"');
});

test('2 · an amount not set yet: no total, and To collect is a floor', () => {
  const v = clientPaymentView({ steps: [step(1, 'Down', 8000, null, 'paid'), step(2, 'Balance', null, null, 'due')], clearedAt: null, ledgerMoney: NO_LEDGER, ledgerUnreadable: false, today: '2026-11-07' });
  assert.equal(v.agreedPhp, null);
  assert.equal(v.collectAtLeast, true);
  assert.equal(v.next, null, 'a Next line names an amount that is not set');
});

test('3 · no plan: the ledger; a refused ledger is partial — never ₱0', () => {
  const ledger = { rows: [{ event_vendor_id: 'v', event_id: 'e', event_name: 'E', event_date: null, seq: 1, label: 'Deposit', amount_php: 2000, due_date: '2026-10-01', confirmed: true }, { event_vendor_id: 'v', event_id: 'e', event_name: 'E', event_date: null, seq: 2, label: 'Balance', amount_php: 8170, due_date: '2026-12-01', confirmed: false }], receivedPhp: 2000, expectedPhp: 10170 };
  const v = clientPaymentView({ steps: null, clearedAt: null, ledgerMoney: ledger, ledgerUnreadable: false });
  assert.deepEqual([v.agreedPhp, v.paidPhp, v.collectPhp], [10170, 2000, 8170]);
  assert.equal(v.next?.name, 'Balance');
  const refused = clientPaymentView({ steps: null, clearedAt: null, ledgerMoney: NO_LEDGER, ledgerUnreadable: true });
  assert.deepEqual([refused.agreedPhp, refused.paidPhp, refused.collectPhp, refused.partial], [null, null, null, true]);
});

test('4 · booked, no plan, nothing logged: no figures — never "₱0 · all paid"', () => {
  const v = clientPaymentView({ steps: null, clearedAt: null, ledgerMoney: NO_LEDGER, ledgerUnreadable: false });
  assert.deepEqual([v.agreedPhp, v.paidPhp, v.collectPhp, v.next], [null, null, null, null]);
  assert.equal(v.partial, false);
});

test('5 · B2-E refunds the shop gave: Paid drops by them, To collect is Agreed less that; refused refunds are partial', () => {
  const steps = [step(1, 'Downpayment', 8000, '2026-10-01', 'paid'), step(2, 'Balance', 30000, '2026-11-01', 'due')];
  const none = clientPaymentView({ steps, clearedAt: null, ledgerMoney: NO_LEDGER, ledgerUnreadable: false, today: '2026-11-07' });
  const v = clientPaymentView({ steps, clearedAt: null, ledgerMoney: NO_LEDGER, ledgerUnreadable: false, today: '2026-11-07', refundedPhp: 3000 });
  assert.deepEqual([v.agreedPhp, v.paidPhp, v.collectPhp], [38000, 5000, 33000]);
  assert.equal(Math.round(v.meter.paidPct), 13);
  assert.equal(v.partial, false);
  assert.deepEqual(clientPaymentView({ steps, clearedAt: null, ledgerMoney: NO_LEDGER, ledgerUnreadable: false, today: '2026-11-07', refundedPhp: 0 }), none, 'no refund changed a figure');
  const unread = clientPaymentView({ steps, clearedAt: null, ledgerMoney: NO_LEDGER, ledgerUnreadable: false, today: '2026-11-07', refundedPhp: null });
  assert.equal(unread.partial, true, 'a refused refunds read drew a Paid figure that ignores them, silently');
});

test('no plan: a payment they logged is "to confirm", as one sum, and never "to collect"', () => {
  const row = (seq: number, label: string, amount_php: number, confirmed = false) =>
    ({ event_vendor_id: 'v', event_id: 'e', event_name: 'E', event_date: null, seq, label, amount_php, due_date: null, confirmed });
  const next = (rows: ReturnType<typeof row>[]) =>
    clientPaymentView({ steps: null, clearedAt: null, ledgerMoney: bookingMoney(rows, 'e', 'v'), ledgerUnreadable: false, today: '2026-11-07' }).next;
  const waits = ' · awaiting your confirmation';
  const one = next([row(1001, `Payment${waits}`, 3000), row(9999, 'Balance', 77000)]);
  assert.deepEqual([one?.amountPhp, one?.name, one?.check, one?.dueText], [3000, 'Payment', true, null]);
  const two = next([row(1001, `Deposit${waits}`, 20000), row(1002, `Payment${waits}`, 3000), row(9999, 'Balance', 57000)]);
  assert.deepEqual([two?.amountPhp, two?.name, two?.check], [23000, '2 payments', true]);
  const left = next([row(1001, 'Payment', 3000, true), row(9999, 'Balance', 77000)]);
  assert.deepEqual([left?.amountPhp, left?.name, left?.check], [77000, 'Balance', false], 'what is left is still to collect');
});

test('🔗 the numbers the ledger counts by are the ones the database gives', () => {
  const dir = join(process.cwd(), '../../supabase/migrations');
  const last = readdirSync(dir).sort().filter((f) => f.endsWith('.sql') && readFileSync(join(dir, f), 'utf8').includes('FUNCTION public.vendor_payday_installments')).pop()!;
  const sql = readFileSync(join(dir, last), 'utf8');
  assert.match(sql, /\(1000 \+ row_number\(\)/);
  assert.match(sql, /SELECT 9999, 'Balance'/);
});

test('what waits for the shop is one sum on every line: the list handed in, never the first row alone', () => {
  const steps = [step(1, 'First payment', 20000, '2027-01-10', 'pending'), step(2, 'Balance', 60000, '2027-03-10', 'due')];
  const v = clientPaymentView({ steps, clearedAt: null, ledgerMoney: NO_LEDGER, ledgerUnreadable: false, today: '2026-12-27', pending: [{ amountPhp: 20000 }, { amountPhp: 3000 }] });
  assert.equal(v.waitingPhp, 23000);
  assert.deepEqual([v.collectPhp, v.next?.amountPhp, v.next?.name], [80000, 20000, 'First payment'], 'the total stands, and Next names the one payment it shows');
  assert.equal(clientPaymentView({ steps, clearedAt: null, ledgerMoney: NO_LEDGER, ledgerUnreadable: false }).waitingPhp, 0);
  const page = readFileSync(join(__dirname, '..', 'app/vendor-dashboard/clients/[eventId]/_pages/payment.tsx'), 'utf8');
  assert.match(page, /view\.waitingPhp > 0 \? \([\s\S]{0,260}to confirm/, 'said under the total, and only when something waits');
  assert.match(readFileSync(join(__dirname, '..', 'app/vendor-dashboard/clients/[eventId]/page.tsx'), 'utf8'), /pending: awaitingPayments,/);
});
