/**
 * A plan nobody agreed to (Setnayan's own 50/50 split) says "Estimated" wherever its amount or its day stands on the shop's
 * side, and is never late, never sorted as due and never asked for by its amount. An agreed plan reads as it always did.
 */
import { buildPinFacts } from './chat-pin-facts';
import { planNextWords } from './chat-plan-fold';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { clientPaymentView } from './client-payment-view';
import { chatStrip, suggestedStep } from './client-chat-strip';
import { clientNextStep } from './client-next-step';
import { clientScheduleDays } from './schedule-days';
import { formatPhp } from './php';
import { priceSummaryOf } from './price-summary';
import { quotePlanLine } from './quote-top-lines';
import { buildPaydayTimeline, type PaydayInstallmentRow } from './vendor-cashflow';
import { computeEventMoneyPositions } from './vendor-customers';
import { moneyPicture } from './vendor-money';
import { computePlanRollup, computeStepper, estimatedAsks, markEstimated, type PlanInstance } from './vendor-service-payment-schedules';
import { paydayRowsSettled } from './vendor-payday-read';
import { yourBookingView } from './your-booking';
import { withAsks, type OpenAsk } from './asked-estimates';

const TODAY = '2027-01-10';
const plan = [
  { seq: 1, label: 'First payment (estimated)', amount_kind: 'fixed', amount_php: 15000, percent_bps: null, due_date: '2026-12-30' },
  { seq: 2, label: 'Balance (estimated)', amount_kind: 'fixed', amount_php: 15000, percent_bps: null, due_date: '2027-06-01' },
] as unknown as PlanInstance[];
const guess = markEstimated(computeStepper(plan, []), true);
const agreed = markEstimated(computeStepper(plan, []), false);
const view = (steps: typeof guess) =>
  clientPaymentView({ steps, clearedAt: null, ledgerMoney: { rows: [], receivedPhp: 0, expectedPhp: 0 }, ledgerUnreadable: false, today: TODAY });

test('the client page: the next line, Details and the rows say Estimated and are not late', () => {
  const next = view(guess).next!;
  assert.deepEqual([next.late, next.estimated, next.dueText], [false, true, 'Estimated · Dec 30, 2026']);
  assert.equal(yourBookingView({ pay: view(guess), peso: formatPhp, notTracked: false, quoteLines: undefined } as never).next!.status, 'Estimated · Dec 30, 2026');
  assert.deepEqual(priceSummaryOf(guess, 'couple', { today: TODAY }).rows.map((r) => r.badge), [
    { text: 'Estimated · Dec 30, 2026', tone: 'soft' },
    { text: 'Estimated · Jun 1', tone: 'soft' },
  ]);
  assert.equal(view(agreed).next!.dueText, 'Was due Dec 30, 2026', 'an agreed plan is still late when it is');
  assert.equal(view(guess).collectPhp, 30000, 'the figures do not change');
});

test('the box on top of the chat and its button', () => {
  const box = (steps: typeof guess) =>
    chatStrip({ isBooked: true, todayIso: TODAY, peso: formatPhp, paid: { ...view(steps) }, quote: undefined, theirAsk: undefined, next: undefined, forms: null })[0]!.sub!.text;
  assert.equal(box(guess), 'Estimated · ₱15,000 · Dec 30, 2026');
  assert.equal(box(agreed), '₱15,000 · Was due Dec 30, 2026');
  const button = (nextDue: { amountPhp: number; estimated?: true }) =>
    suggestedStep({ hasThread: true, isBooked: true, peso: formatPhp, hasQuote: true, hasMeetingAhead: true, nextDue })!.label;
  assert.equal(button({ amountPhp: 15000, estimated: true }), 'Ask for a payment');
  assert.equal(button({ amountPhp: 15000 }), 'Ask for ₱15,000');
});

test('an estimate is nobody’s next step, and its line on the quote and the schedule says so', () => {
  const step = (steps: typeof guess) =>
    clientNextStep({ todayIso: TODAY, eventDate: '2027-07-01', isBooked: true, quoteWaiting: false, nextDue: computePlanRollup(steps).next, crewCallAt: null, handoverSent: false });
  assert.equal(step(guess), null);
  assert.match(step(agreed)!.line, /^₱15,000 due/);
  assert.deepEqual(quotePlanLine(true, guess, computePlanRollup(guess).next), { paid: 0, total: 2, nextDue: '2026-12-30', estimated: true });
  const day = (payments: typeof guess) => clientScheduleDays({ eventDate: null, chapters: [], meetings: [], payments })[0]!;
  assert.deepEqual([day(guess).title, day(guess).chip], ['First payment', 'Estimated']);
  assert.deepEqual([day(agreed).title, day(agreed).chip], ['First payment (estimated) due', 'Not paid yet']);
});

const row = (id: string, seq: number, php: number, due: string | null): PaydayInstallmentRow =>
  ({ event_vendor_id: id, event_id: id, event_name: id, seq, label: `Payment ${seq}`, amount_php: php, due_date: due, confirmed: false }) as PaydayInstallmentRow;
const settled = paydayRowsSettled([row('guess', 1, 15000, '2026-12-30'), row('guess', 2, 15000, '2027-06-01'), row('sure', 1, 8000, '2027-01-05')], {
  planned: new Set(['guess', 'sure']),
  estimated: new Set(['guess']),
  payments: [{ vendor_id: 'guess', schedule_instance_seq: 1, amount_php: 14000, vendor_confirmed_at: '2027-01-01', vendor_declined_at: null, is_deposit: false } as never],
  declinedAt: new Map(),
});

test('the shop’s money: same rows and total, never overdue, last in the order, and the total says how much is estimated', () => {
  const t = buildPaydayTimeline(settled, TODAY);
  assert.deepEqual(t.overdue.map((r) => r.event_vendor_id), ['sure']);
  assert.equal(t.totals.expectedPhp, 38000);
  assert.equal(t.totals.estimatedPhp + t.totals.confirmedPhp + 8000, 38000, 'an estimated row that came in is not an estimate any more');
  assert.equal(t.months.at(-1)!.installments.every((r) => r.estimated), true);
  const m = moneyPicture(settled, 'all', TODAY);
  assert.equal(m.totals!.overdue, 1);
  assert.equal(m.rows[0]!.eventId, 'sure');
  assert.deepEqual([...new Set(m.rows.filter((r) => r.eventId === 'guess').map((r) => r.badge!.word))], ['Estimated']);
  assert.ok(m.rows.every((r) => r.eventId !== 'guess' || !/due/.test(r.line)));
  assert.equal(computeEventMoneyPositions(settled).get('guess')!.nextDue!.estimated, true);
  assert.equal(computeEventMoneyPositions(settled).get('sure')!.nextDue!.estimated, undefined);
});

test('part of a payment came in: what is left of it is asked, not the whole', () => {
  const part = markEstimated(computeStepper(plan, [{ schedule_instance_seq: 1, vendor_confirmed: true, amount_php: 14000 } as never]), true);
  assert.equal(view(part).next!.amountPhp, 1000);
  assert.equal(priceSummaryOf(part, 'supplier', { today: TODAY }).rows[0]!.openPhp, 1000);
});

test('the chat’s plan row and Details’ Balance say estimated, and never overdue', () => {
  const rollup = (estimated: boolean) => ({ next: { amountPhp: 1250, dueDate: '2028-02-01', estimated } }) as unknown as Parameters<typeof planNextWords>[0];
  assert.equal(planNextWords(rollup(true), '2028-03-01'), 'next estimated ₱1,250 Feb 1');
  assert.equal(planNextWords(rollup(false), '2028-03-01'), '₱1,250 overdue since Feb 1');
});

test('a plan with no amount and no day keeps nobody waiting; the host’s next step never names an estimate', () => {
  const step = { kind: 'installment_due', action: 'log_payment', label: 'Next payment', installmentLabel: 'Next payment', amountCentavos: null, firstConfirmed: true, dueOn: null, overdue: false } as const;
  const pins = (over: object) =>
    buildPinFacts({
      side: 'vendor', themName: 'Maria', supplierName: 'Lumina', nowMs: Date.parse('2026-12-30T02:00:00Z'), mayReadMoney: true, money: { step: { ...step, ...over }, schedule: [] }, callTime: null,
      eventDay: null, accessAsks: null, feeBills: null, coordinatorAgree: null, quote: null, decisions: null, todayPh: '2026-12-30',
    }).filter((p) => p.kind === 'payment_due');
  assert.deepEqual(pins({}), []);
  assert.equal(pins({ amountCentavos: 100000 }).length, 1);
  const page = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx'), 'utf8');
  assert.match(page, /nextDueStep && !nextDueStep\.estimated \? \{ amountPhp/);
});

test('the payment card offers each estimate still open, with what is left of it; an agreed plan has none to offer', () => {
  const steps = (estimated: boolean) => markEstimated([
    { seq: 1, label: 'First payment (estimated)', amount_kind: 'fixed', amount_php: 15000, percent_bps: null, due_date: '2026-12-30', state: 'due', received_php: 14000 },
    { seq: 2, label: 'Balance (estimated)', amount_kind: 'fixed', amount_php: 15000, percent_bps: null, due_date: null, state: 'due' },
    { seq: 3, label: 'Paid', amount_kind: 'fixed', amount_php: 5, percent_bps: null, due_date: null, state: 'paid' },
  ] as Parameters<typeof markEstimated>[0], estimated);
  assert.deepEqual(estimatedAsks(steps(true)), [{ seq: 1, label: 'First payment', amountPhp: 1000 }, { seq: 2, label: 'Balance', amountPhp: 15000 }]);
  assert.deepEqual(estimatedAsks(steps(false)), []);
  const card = readFileSync(join(process.cwd(), 'app/_components/chat/cards/payment-step-card.tsx'), 'utf8');
  assert.match(card, /· estimated`/);
  assert.match(card, /const guesses = ledger \? \[\] : estimates;/);
});

const ask = (php: number, due: string | null, at = '2027-01-02T02:00:00Z'): OpenAsk => ({ event_vendor_id: 'guess', amount_php: String(php), due_date: due, created_at: at });
const paidAt = (at: string) => [{ schedule_instance_seq: null, vendor_confirmed: true, amount_php: 15000, logged_at: at }];

test('an amount the shop has asked for is a real one: its day, no "Estimated", and the button does not ask twice', () => {
  const steps = withAsks(guess, [ask(15000, '2027-01-20')], []);
  assert.deepEqual(steps.map((s) => [s.label, s.due_date, Boolean(s.estimated)]), [
    ['First payment', '2027-01-20', false],
    ['Balance (estimated)', '2027-06-01', true],
  ], 'one ask makes one payment real, never both');
  const next = view(steps).next!;
  assert.deepEqual([next.dueText, next.estimated, next.asked], ['Asked · due Jan 20', undefined, true]);
  assert.equal(suggestedStep({ hasThread: true, isBooked: true, peso: formatPhp, hasQuote: true, hasMeetingAhead: true, nextDue: { amountPhp: 15000, asked: true } }), null);
  assert.equal(view(withAsks(guess, [ask(15000, '2027-01-05')], [])).next!.dueText, 'Was due Jan 5', 'what was asked for can be late');
  assert.equal(view(withAsks(guess, [ask(15000, null)], [])).next!.dueText, 'Asked');
  assert.deepEqual(estimatedAsks(steps).map((s) => s.label), ['Balance'], 'the card does not offer it a second time');
  assert.equal(withAsks(guess, [ask(999, null)], [])[0]!.estimated, true, 'an ask for another amount changes no payment');
  assert.deepEqual(withAsks(agreed, [ask(15000, null)], []), agreed, 'an agreed plan reads as it did');
});

test('an ask that was paid does not make the next payment look asked for', () => {
  const after = markEstimated(computeStepper(plan, paidAt('2027-01-03T02:00:00Z')), true);
  assert.deepEqual(after.map((s) => s.state), ['paid', 'due']);
  assert.equal(withAsks(after, [ask(15000, '2027-01-20')], paidAt('2027-01-03T02:00:00Z'))[1]!.estimated, true);
  const again = withAsks(after, [ask(15000, '2027-05-01', '2027-02-01T00:00:00Z')], paidAt('2027-01-03T02:00:00Z'))[1]!;
  assert.deepEqual([again.estimated, again.due_date], [false, '2027-05-01'], 'asked for after that payment, it is');
});

test('the shop’s money list reads an ask the same way, and it can be overdue', () => {
  const rows = paydayRowsSettled([row('guess', 1, 15000, '2026-12-30'), row('guess', 2, 15000, '2027-06-01')], {
    planned: new Set(['guess']), estimated: new Set(['guess']), asks: new Map([['guess', [ask(15000, '2027-01-05')]]]), payments: [], declinedAt: new Map(),
  });
  assert.deepEqual(rows.map((r) => [r.due_date, r.estimated]), [['2027-01-05', undefined], ['2027-06-01', true]]);
  assert.equal(buildPaydayTimeline(rows, TODAY).overdue.length, 1);
});

test('a first payment without an amount keeps nobody waiting', () => {
  const pins = (amount: number | null) =>
    buildPinFacts({
      side: 'couple', themName: 'Lumina', supplierName: 'Lumina', nowMs: Date.parse('2026-12-30T02:00:00Z'), mayReadMoney: true,
      money: { step: { kind: 'first_payment_due', label: 'First payment', amountCentavos: amount, minimumCentavos: null } as never, schedule: [] }, callTime: null,
      eventDay: null, accessAsks: null, feeBills: null, coordinatorAgree: null, quote: null, decisions: null, todayPh: '2026-12-30',
    }).filter((p) => p.kind === 'payment_due');
  assert.deepEqual(pins(null), []);
  assert.equal(pins(1500000)[0]!.title, 'First payment · ₱15,000');
});
