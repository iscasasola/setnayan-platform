/**
 * 💸 A PAYMENT THAT IS OPEN AGAIN ONLY BECAUSE THE SHOP GAVE THE MONEY BACK has no day: it is never due or late on either
 * side and reads "To agree". Its day comes back when the shop asks for it after the refund. A payment that was never
 * paid keeps its own day.
 */
import { planNextWords } from './chat-plan-fold';
import test from 'node:test';
import assert from 'node:assert/strict';
import { moneyStep, moneyStepLine, type AcceptedQuoteTerms } from './accepted-quote-terms';
import { withAsks, type OpenAsk } from './asked-estimates';
import { planFor } from './booked-rows';
import { withPlanDues } from './budget-page-view';
import { computeEventMoney, type MoneyInputs, type VendorMoneyRow } from './budget-truth';
import { clientNextStep, coupleNextStep } from './client-next-step';
import { clientPaymentView } from './client-payment-view';
import { planPaymentOf, type PlanPaymentRow } from './plan-payments';
import { markBeforeRefund, reopenedByRefund, takeRefundsOff, type RecordedRefund } from './refunds-taken-off';
import { priceSummaryOf } from './price-summary';
import { buildPaydayTimeline, type PaydayInstallmentRow } from './vendor-cashflow';
import { computeEventMoneyPositions } from './vendor-customers';
import { moneyPicture } from './vendor-money';
import { paydayRowsSettled } from './vendor-payday-read';
import { canClearPlan, computePlanRollup, computeStepper, markEstimated, type PlanInstance } from './vendor-service-payment-schedules';

const NOW = new Date('2026-12-30T04:00:00Z');
const TODAY = '2026-12-30';
const PLAN = [
  { seq: 0, label: 'First payment', amount_php: 15000, due_date: '2026-12-10', due_anchor: 'before_event', due_offset_days: 30 },
  { seq: 1, label: 'Balance', amount_php: 15000, due_date: '2026-12-28' },
] as unknown as PlanInstance[];
const pay = (over: Record<string, unknown> = {}) => ({
  payment_id: 'p1', vendor_id: 'v1', line_item_id: null as string | null, amount_php: 15000, paid_at: '2026-12-09', created_at: '2026-12-09T03:00:00Z',
  vendor_confirmed_at: '2026-12-09T04:00:00Z' as string | null, payment_refused_at: null, is_deposit_record: true, schedule_instance_seq: null, ...over,
});
const back = (amount_php: number, created_at = '2026-12-20T00:00:00Z'): RecordedRefund => ({ event_vendor_id: 'v1', amount_php, created_at });
const read = (payments: ReturnType<typeof pay>[], refunds: RecordedRefund[]) =>
  takeRefundsOff(markBeforeRefund(payments, refunds), new Map([['v1', refunds.reduce((n, r) => n + Number(r.amount_php) * 100, 0)]]));
const stepsOf = (payments: ReturnType<typeof pay>[], refunds: RecordedRefund[], asks: OpenAsk[] = [], estimated = false) => {
  const money = read(payments, refunds).map((p) => planPaymentOf(p as unknown as PlanPaymentRow, null));
  return withAsks(markEstimated(computeStepper(PLAN, money), estimated), asks, money);
};
const ask = (created_at: string, amount_php = 15000): OpenAsk => ({ event_vendor_id: 'v1', amount_php, due_date: '2027-01-15', created_at });
const said = (steps: ReturnType<typeof stepsOf>) => steps.map((s) => [s.state, s.due_date, Boolean(s.to_agree_since)]);

test('given back, all or a part: the payment has no day; the one never paid keeps its own', () => {
  for (const php of [15000, 5000]) assert.deepEqual(said(stepsOf([pay()], [back(php)])), [['due', null, true], ['due', '2026-12-28', false]], String(php));
  assert.deepEqual(said(stepsOf([], [])), [['due', '2026-12-10', false], ['due', '2026-12-28', false]], 'a payment nobody made lost its day');
  // Only a part was ever paid, so the payment was never done: its day stands.
  assert.deepEqual(said(stepsOf([pay({ amount_php: 9000 })], [back(9000)]))[0], ['due', '2026-12-10', false]);
});

test('paid again after the refund, only what is still open and was once paid is to agree', () => {
  const again = pay({ payment_id: 'p2', created_at: '2026-12-22T00:00:00Z', vendor_confirmed_at: '2026-12-22T01:00:00Z', is_deposit_record: false });
  assert.deepEqual(said(stepsOf([pay(), again], [back(15000)])), [['paid', '2026-12-10', false], ['due', '2026-12-28', false]], 'the second payment was never paid');
  const both = pay({ amount_php: 30000 });
  assert.deepEqual(said(stepsOf([both], [back(15000)])), [['paid', '2026-12-10', false], ['due', null, true]]);
  assert.deepEqual(said(stepsOf([both], [back(10000), back(20000, '2026-12-21T00:00:00Z')])), [['due', null, true], ['due', null, true]]);
  const waits = pay({ payment_id: 'p3', vendor_confirmed_at: null, is_deposit_record: false, created_at: '2026-12-22T00:00:00Z' });
  assert.deepEqual(said(stepsOf([pay(), waits], [back(15000)]))[0], ['pending', '2026-12-10', false]);
});

test('an ask made after the refund gives it a day again; an older one does not', () => {
  const asked = stepsOf([pay()], [back(15000)], [ask('2026-12-21T00:00:00Z')]);
  assert.deepEqual([asked[0]!.due_date, asked[0]!.asked, asked[0]!.to_agree_since], ['2027-01-15', true, undefined]);
  assert.equal(asked[1]!.due_date, '2026-12-28');
  assert.deepEqual(said(stepsOf([pay()], [back(15000)], [ask('2026-12-15T00:00:00Z')]))[0], ['due', null, true], 'an ask from before the refund asked for the money again');
  assert.deepEqual(said(stepsOf([pay()], [back(5000)], [ask('2026-12-21T00:00:00Z', 5000)]))[0], ['due', '2027-01-15', false], 'an ask for the rest was not read');
  assert.equal(stepsOf([pay()], [back(15000)], [ask('2026-12-21T00:00:00Z')], true)[0]!.estimated, false);
});

test('the chat’s folded plan row says it in the page’s own words', () => {
  const next = { label: 'First payment', amountPhp: 15000, dueDate: null };
  const say = (n: object) => planNextWords({ received: 0, total: 30000, pending: 0, next: { ...next, ...n } } as never, '2026-12-30');
  assert.equal(say({ toAgree: true, estimated: true }), 'next ₱15,000 to agree');
  assert.equal(say({ estimated: true }), 'next estimated ₱15,000');
});

test('both sides read "To agree" and never a day, a "late" or an "estimated"', () => {
  for (const estimated of [false, true]) {
    const steps = stepsOf([pay()], [back(15000)], [], estimated);
    for (const who of ['couple', 'supplier'] as const) {
      const row = priceSummaryOf(steps, who, { today: TODAY }).rows[0]!;
      assert.deepEqual([row.badge.text, row.badge.tone, row.dueDate], ['To agree', 'soft', null], who);
    }
    const next = clientPaymentView({ steps, clearedAt: null, ledgerMoney: { rows: [] } as never, ledgerUnreadable: false, today: TODAY }).next!;
    assert.deepEqual([next.amountPhp, next.dueText, next.late, next.toAgree], [15000, 'To agree', false, true]);
    assert.equal(computePlanRollup(steps).next!.toAgree, true);
    assert.equal(canClearPlan(steps), false, 'an open payment let the plan be cleared');
  }
  const steps = stepsOf([pay()], [back(15000)]);
  const plan = planFor({ steps, clearedAt: null }, true, null, true, true, NOW) as Extract<ReturnType<typeof planFor>, { kind: 'plan' }>;
  assert.deepEqual(plan.rows.map((r) => [r.toAgree ?? false, r.late]), [[true, false], [false, true]]);
  const nextDue = { amountPhp: 15000, dueDate: null, toAgree: true as const };
  const couple = { todayIso: TODAY, eventDate: '2027-07-10', isBooked: true, quoteToDecide: false, nextDue, handoverWaiting: false };
  assert.equal(coupleNextStep(couple)!.line, 'Next payment ₱15,000 · to agree');
  assert.equal(clientNextStep({ todayIso: TODAY, eventDate: '2027-07-10', isBooked: true, quoteWaiting: false, nextDue, crewCallAt: null, handoverSent: false })!.line, '₱15,000 to agree');
});

test('Due next lists only the payment that still has a day', () => {
  const none = { rows: [], overduePhp: 0, dueSoonPhp: 0 };
  const due = withPlanDues(none, [{ vendorId: 'v1', name: 'A shop', service: 'Catering', owedPhp: 30000 }], new Map([['v1', { steps: stepsOf([pay()], [back(15000)]) }]]), NOW);
  assert.deepEqual([due.rows.map((r) => r.label), due.overduePhp], [['Balance'], 15000]);
});

test('the shop’s Money list: to agree, not overdue, and asked for from the client', () => {
  const rows = PLAN.map((p) => ({ event_vendor_id: 'v1', event_id: 'e1', event_name: 'A wedding', event_date: '2027-07-10', seq: p.seq, label: p.label, amount_php: 15000, due_date: p.due_date, confirmed: false })) as PaydayInstallmentRow[];
  const list = (refunds: RecordedRefund[], asks: OpenAsk[] = []) =>
    paydayRowsSettled(rows, { planned: new Set(['v1']), payments: read([pay()], refunds) as unknown as (PlanPaymentRow & { vendor_id: string })[], declinedAt: new Map(), asks: new Map([['v1', asks]]) });
  const part = list([back(5000)]);
  assert.deepEqual(part.map((r) => [r.amount_php, r.confirmed, r.due_date, r.to_agree ?? false]), [[10000, true, '2026-12-10', false], [5000, false, null, true], [15000, false, '2026-12-28', false]]);
  assert.deepEqual([buildPaydayTimeline(part, TODAY).totals.overdueCount, buildPaydayTimeline(part, TODAY).totals.owedPhp], [1, 20000]);
  // The clients list names the reopened one as next, before the balance that has a day.
  const next = (r: PaydayInstallmentRow[]) => computeEventMoneyPositions(r).get('e1')!.nextDue;
  assert.deepEqual(next(part), { amountPhp: 5000, dueDate: null, toAgree: true });
  assert.deepEqual(next([...part].reverse()), { amountPhp: 5000, dueDate: null, toAgree: true });
  assert.deepEqual(next(list([])), { amountPhp: 15000, dueDate: '2026-12-28' });
  const row = moneyPicture(part, 'all', TODAY).rows.find((r) => r.amountPhp === 5000)!;
  assert.deepEqual([row.badge?.word, row.line], ['To agree', 'First payment · open the client to ask']);
  assert.equal(list([back(15000)], [ask('2026-12-21T00:00:00Z')])[0]!.due_date, '2027-01-15');
});

test('a dated line of the couple’s own ledger: the same, in Budget and in every reminder', () => {
  const money = (refunds: RecordedRefund[]) => computeEventMoney({
    now: NOW, targetCentavos: null, orders: [], costs: [], pricing: new Map(), packageLockedCentavos: new Map(), benchmarks: [],
    lineItems: PLAN.map((p, i) => ({ line_item_id: `l${i}`, vendor_id: 'v1', label: p.label, amount_php: 15000, due_date: p.due_date })),
    vendors: [{ vendor_id: 'v1', event_id: 'e1', category: 'catering', vendor_name: 'A shop', status: 'contracted', total_cost_php: null, transport_php: null, food_allowance_php: null, deposit_paid_php: null, covers_plan_groups: [], archived_at: null, voided_by_fraud: false, package_role: null, event_vendor_package_id: null, marketplace_vendor_id: 'shop1' } as VendorMoneyRow],
    payments: read([pay({ line_item_id: 'l0' })], refunds),
  } as unknown as MoneyInputs);
  const lines = (m: ReturnType<typeof money>) => m.lines.filter((l) => l.source === 'vendor_line_item').map((l) => [l.dueDate, l.dueState, l.toAgree ?? false, l.stillOwedPhp]);
  assert.deepEqual(lines(money([back(15000)])), [[null, 'none', true, 15000], ['2026-12-28', 'overdue', false, 15000]]);
  assert.equal(money([back(15000)]).due.overduePhp, 15000);
  assert.deepEqual(lines(money([]))[0], ['2026-12-10', 'settled', false, 0]);
  assert.ok(reopenedByRefund(15000, read([pay()], [back(1)])));
  assert.equal(reopenedByRefund(15000, read([pay({ amount_php: 14000 })], [back(14000)])), null);
  assert.equal(reopenedByRefund(15000, read([pay()], [])), null);
});

test('the money step beside the quote: nothing due now, to agree; asked for, it is due on the day asked', () => {
  const row = (label: string, first: boolean, iso: string) => ({ label, amountCentavos: 1_500_000, due: 'before_event', offsetDays: 30, isFirstPayment: first, dueText: iso, dueOn: iso, dueOnISO: iso });
  const terms = { totalCentavos: 3_000_000, schedule: [row('First payment', true, '2026-12-10'), row('Balance', false, '2026-12-28')], firstPaymentCentavos: 1_500_000 } as unknown as AcceptedQuoteTerms;
  const step = (reopened: { asked: boolean; dayISO: string | null } | null) =>
    moneyStep({ terms, booked: true, today: TODAY, deposit: { recordedAt: 'x', acknowledgedAt: 'x', declinedAt: null }, ledger: { count: 1, paidCentavos: 0, recordedFirstCentavos: 1_500_000 }, reopened });
  assert.equal(moneyStepLine(step({ asked: false, dayISO: null }), 'couple', 'A shop'), 'Nothing due now · First payment ₱15,000 · to agree');
  assert.equal(moneyStepLine(step({ asked: false, dayISO: null }), 'vendor', 'the couple'), 'Nothing due from the couple now · First payment ₱15,000 · to agree');
  assert.match(moneyStepLine(step({ asked: true, dayISO: '2027-01-15' }), 'couple', 'A shop')!, /Nothing due now · First payment ₱15,000 due Jan 15, 2027/);
  assert.match(moneyStepLine(step(null), 'couple', 'A shop')!, /^Overdue/, 'a payment that was never paid lost its day');
});
