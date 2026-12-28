/**
 * 💳📅 With only a month picked a payment counted from the event says its rule: no date, never due, never late, and the
 * plan says once why. A date already stored stays; a chosen day reads as before.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { knownEventDay } from './event-date-words';
import { acceptedQuoteTerms, moneyStep, moneyStepLine, passedPlanDaysLine, scheduleDueText } from './accepted-quote-terms';
import { computePlanInstances, computeStepper, type PaymentScheduleItemRow } from './vendor-service-payment-schedules';
import { DATES_SHOW_ONCE_CHOSEN, beforeEventWords, datesWaitLine, waitingDueWords } from './payment-day-waits';
import { buildCouplePaymentPlan } from './self-added-payment-plan';
import { planInstancesToRows } from './self-added-payment-plan';
import { postedRule, rowWaits, rowsFromRules } from './record-card-plan';
import { replotInstances, type ReplotInstance } from './plan-replot';
import { priceSummaryOf } from './price-summary';
import { stripComments } from './strip-comments';

const MONTH = knownEventDay('2027-07-01', 'month');
const DAY = knownEventDay('2027-07-18', 'day');
const TODAY = '2027-07-10';
const quote = [
  {
    status: 'accepted', public_id: 'q', title: 'Photos', total_centavos: 2_000_000, line_items: [],
    payment_schedule: {
      version: 1,
      total_centavos: 2_000_000,
      installments: [
        { seq: 0, label: 'First payment', kind: 'fixed', value: 500_000, amount_centavos: 500_000, due: 'on_lock', offset_days: 0, is_downpayment: true, is_auto_balance: false },
        { seq: 1, label: 'Final balance', kind: 'fixed', value: 1_500_000, amount_centavos: 1_500_000, due: 'before_event', offset_days: 30, is_downpayment: false, is_auto_balance: true },
      ],
    },
  },
] as unknown as Parameters<typeof acceptedQuoteTerms>[0];

test('the accepted quote: the rule without a date, the reason once, and nothing due', () => {
  const terms = acceptedQuoteTerms(quote, MONTH)!;
  assert.equal(terms.schedule.length, 2, 'the fixture is read');
  assert.equal(scheduleDueText(terms.schedule[1]!, TODAY), '30 days before the event');
  assert.equal(terms.datesWait, DATES_SHOW_ONCE_CHOSEN);
  const paidFirst = { booked: true, today: TODAY, deposit: { recordedAt: 'x', acknowledgedAt: 'x', declinedAt: null }, ledger: { count: 1, paidCentavos: 500_000, recordedFirstCentavos: 500_000 } };
  const step = moneyStep({ ...paidFirst, terms });
  assert.equal(step.kind, 'installment_not_due_yet');
  assert.equal('action' in step ? step.action : null, 'log_payment', 'they can still pay any time');
  assert.equal(moneyStepLine(step, 'couple', 'Lea'), 'Nothing due now · Final balance ₱15,000 due 30 days before the event');
  assert.equal(passedPlanDaysLine([{ due: 'before_event', offsetDays: 30 }], MONTH, TODAY), null);
  // The day chosen: as before.
  const dated = acceptedQuoteTerms(quote, DAY)!;
  assert.equal(dated.datesWait, null);
  assert.equal(dated.schedule[1]!.dueOnISO, '2027-06-18');
  assert.equal(moneyStep({ ...paidFirst, terms: dated }).kind, 'installment_due');
});

const row = (seq: number, due_anchor: 'on_lock' | 'before_event', due_offset_days: number) =>
  ({ seq, label: `Payment ${seq + 1}`, amount_kind: 'percent', percent_bps: 5000, amount_centavos: null, due_anchor, due_offset_days }) as unknown as PaymentScheduleItemRow;

test('the stored plan: an empty date keeps its rule beside it; a date has none', () => {
  const freeze = (eventDateIso: string | null) => computePlanInstances({ scheduleRows: [row(0, 'on_lock', 0), row(1, 'before_event', 30)], totalCostPhp: 20_000, lockDateIso: '2027-01-05', eventDateIso });
  const waits = freeze(MONTH);
  assert.deepEqual(waits.map((i) => [i.due_date, i.due_anchor, i.due_offset_days]), [['2027-01-05', undefined, undefined], [null, 'before_event', 30]]);
  assert.deepEqual(freeze(DAY).map((i) => [i.due_date, i.due_anchor]), [['2027-01-05', undefined], ['2027-06-18', undefined]]);
  assert.equal(waitingDueWords(waits[1]!), '30 days before the event');
  // A date the two sides hold stays, whatever its rule was.
  assert.equal(waitingDueWords({ due_date: '2027-06-01', due_anchor: 'before_event', due_offset_days: 30 }), null);
  assert.equal(waitingDueWords({ due_date: null }), null, '"to be agreed" has no rule');
  assert.equal(beforeEventWords(1), '1 day before the event');
  assert.equal(beforeEventWords(0), 'on the event day');

  const steps = computeStepper(waits, []);
  for (const side of ['couple', 'supplier'] as const) {
    const said = priceSummaryOf(steps, side, { today: '2027-12-01' });
    assert.deepEqual(said.rows[1]!.badge, { text: '30 days before the event', tone: 'soft' }, 'never late, however late it gets');
    assert.equal(said.datesWait, DATES_SHOW_ONCE_CHOSEN);
  }
  assert.equal(datesWaitLine(steps.map((s) => ({ ...s, state: 'paid' }))), null, 'paid: nothing to wait for');
});

test('a plan the hosts write: "before the event" is kept as a rule with a month, refused with no date at all', () => {
  const rows = [
    { label: 'First', amount_kind: 'percent', value: '50', due_anchor: 'on_lock', due_offset_days: '0' },
    { label: 'Rest', amount_kind: 'percent', value: '50', due_anchor: 'before_event', due_offset_days: '14' },
  ] as Parameters<typeof buildCouplePaymentPlan>[0]['rows'];
  const base = { rows, totalPhp: 80_000, lockDateIso: '2027-01-05' };
  const month = buildCouplePaymentPlan({ ...base, eventDateIso: MONTH, dayWillBeChosen: true });
  assert.ok(month.ok);
  assert.equal(month.instances[1]!.due_date, null);
  assert.equal(waitingDueWords(month.instances[1]!), '14 days before the event');
  assert.equal(buildCouplePaymentPlan({ ...base, eventDateIso: null }).ok, false);
  const day = buildCouplePaymentPlan({ ...base, eventDateIso: DAY, dayWillBeChosen: true });
  assert.ok(day.ok);
  assert.equal(day.instances[1]!.due_date, '2027-07-04');
});

test('the record card opens a waiting payment as its rule and posts the same rule back', () => {
  const stored = computePlanInstances({ scheduleRows: [row(0, 'on_lock', 0), row(1, 'before_event', 30)], totalCostPhp: 20_000, lockDateIso: '2027-01-05', eventDateIso: MONTH });
  const dates = { lockIso: '2027-01-05', eventIso: MONTH, dayToCome: true };
  const [, rest] = rowsFromRules(planInstancesToRows(stored), { dates, totalPhp: 20_000 });
  assert.equal(rest!.dueIso, '');
  assert.equal(rowWaits(rest!, dates), '30 days before the event');
  assert.deepEqual(postedRule(rest!, dates, 20_000), { kind: 'percent', value: '50', anchor: 'before_event', days: '30' });
  assert.equal(rowWaits(rest!, { lockIso: '2027-01-05', eventIso: null }), null, 'no date at all: they pick one, as before');
});

test('a price that goes up after everything open is paid: the added Balance waits like the last payment', () => {
  const stored = computePlanInstances({ scheduleRows: [row(0, 'on_lock', 0), row(1, 'before_event', 30)], totalCostPhp: 20_000, lockDateIso: '2027-01-05', eventDateIso: MONTH }) as unknown as ReplotInstance[];
  const added = replotInstances(stored, [0, 1], 26_000).instances[2]!;
  assert.deepEqual([added.amount_php, added.due_date, added.due_anchor, added.due_offset_days], [6_000, null, 'before_event', 30]);
  const dated = stored.map((i) => ({ ...i, due_date: i.due_date ?? '2027-06-18' }));
  assert.equal(replotInstances(dated, [0, 1], 26_000).instances[2]!.due_date, '2027-06-18');
});

test('every screen and every save counts payments from the chosen day', () => {
  const src = (p: string) => stripComments(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
  const dash = 'app/dashboard/[eventId]';
  for (const p of [
    `${dash}/vendors/[vendorId]/workspace/page.tsx`, `${dash}/vendors/_actions/pay-sheet.ts`, `${dash}/messages/[threadId]/page.tsx`,
    `${dash}/vendors/[vendorId]/workspace/payment-plan-actions.ts`, 'lib/booking-payment-plan.server.ts',
    'app/vendor-dashboard/clients/[eventId]/page.tsx', 'app/vendor-dashboard/messages/[threadId]/page.tsx',
  ]) assert.match(src(p), /knownEventDay\(/, p);
  assert.match(src('app/vendor-dashboard/clients/[eventId]/page.tsx'), /acceptedQuoteTerms\(proposals, payDay\)/);
  assert.match(src('app/vendor-dashboard/messages/[threadId]/page.tsx'), /eventDate: eventError \? null : knownEventDay\(/);
  // A plan saved while the day was being chosen, or left waiting, is filled by the database.
  assert.match(src('lib/booking-payment-plan.server.ts'), /await fillPaymentDatesFromTheDay\(planAdmin, eventId\)/);
  assert.equal(src('lib/vendor-service-payment-schedules.server.ts').match(/await withChosenDates\(/g)?.length, 2, 'both sides');
});
