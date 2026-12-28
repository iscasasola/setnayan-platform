/**
 * 🕰 After the event: the month counts from the LAST day, and a day that has passed is refused or said.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eventDateCompletes, lastDayIsBefore } from './completion-handshake';
import { passedPlanDaysLine } from './accepted-quote-terms';
import { resolveSchedule } from './proposal-payment-schedule';
import { stripComments } from './strip-comments';

const src = (p: string) => stripComments(readFileSync(p, 'utf8'));

test('a three-day event is a month old only when its last day is', () => {
  const event = { event_date: '2026-11-20', event_end_date: '2026-11-22' };
  // The cutoff is 30 days ago. Counted from the first day this event would already be done.
  assert.equal(lastDayIsBefore(event, '2026-11-21T04:00:00.000Z'), false);
  assert.equal(lastDayIsBefore(event, '2026-11-22T23:00:00.000Z'), false);
  assert.equal(lastDayIsBefore(event, '2026-11-23T00:00:00.000Z'), true);
  // One day only, or an end before the start: the date itself.
  assert.equal(lastDayIsBefore({ event_date: '2026-11-20', event_end_date: null }, '2026-11-21T04:00:00.000Z'), true);
  assert.equal(lastDayIsBefore({ event_date: '2026-11-20', event_end_date: '2026-11-01' }, '2026-11-20T04:00:00.000Z'), false);
  assert.equal(lastDayIsBefore({ event_date: null, event_end_date: '2026-11-22' }, '2026-12-22T04:00:00.000Z'), false);
  assert.equal(lastDayIsBefore(null, '2026-12-22T04:00:00.000Z'), false);
});

test('the sweep reads the end date and keeps only events whose last day is a month ago', () => {
  const page = src('app/dashboard/[eventId]/vendors/page.tsx');
  assert.match(page, /event_vendors_event_id_fkey!inner\(event_date, event_date_precision, event_end_date\)/);
  assert.match(page, /\.filter\(\(r\) => lastDayIsBefore\(r\.event, cutoffIso\)\);\s*for \(const v of rows\)/);
});

test('the review still opens on day 31 from the event date', () => {
  const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
  assert.equal(eventDateCompletes('2026-11-20', day('2026-12-20') - 1), false);
  assert.equal(eventDateCompletes('2026-11-20', day('2026-12-20')), true);
});

test('a plan whose payment day has passed says so to the shop that makes it', () => {
  const before = (offsetDays: number) => ({ due: 'before_event' as const, offsetDays });
  const booking = { due: 'on_lock' as const, offsetDays: 0 };
  assert.equal(
    passedPlanDaysLine([booking, before(30)], '2026-12-31', '2026-12-26'),
    'The plan has a payment due 30 days before the event (Dec 1, 2026). That day has already passed.',
  );
  assert.equal(
    passedPlanDaysLine([before(30), before(7)], '2026-12-31', '2026-12-26'),
    'The plan has a payment due 30 days before the event (Dec 1, 2026) and 7 days before the event (Dec 24, 2026). Those days have already passed.',
  );
  // Today is not past, a payment on booking has no day, and with no event date nothing is claimed.
  assert.equal(passedPlanDaysLine([before(5), booking], '2026-12-31', '2026-12-26'), null);
  assert.equal(passedPlanDaysLine([before(30)], null, '2026-12-26'), null);
  for (const card of ['make-quote-card', 'quote-step-card']) {
    assert.match(src(`app/_components/chat/cards/${card}.tsx`), /<ReceiptPlanRow [^>]*eventDate=\{eventDate\} today=\{today\} \/>/);
  }
});

test('the full quote form says the same line, from the plan as it resolves', () => {
  const said = (total: number) =>
    passedPlanDaysLine(
      resolveSchedule({
        manual: [{ label: 'Booking', kind: 'fixed', amountPhp: 1_000, percent: 0, due: 'on_lock', offsetDays: 0 }],
        autoBalance: { label: 'Final balance', due: 'before_event', offsetDays: 30 },
        baseCentavos: total,
        creditCentavos: 0,
      })
        .installments.filter((r) => r.amount_centavos > 0)
        .map((r) => ({ due: r.due, offsetDays: r.offset_days })),
      '2026-12-31',
      '2026-12-26',
    );
  assert.equal(said(500_000), 'The plan has a payment due 30 days before the event (Dec 1, 2026). That day has already passed.');
  // Nothing is left for the last payment, so its day is not named.
  assert.equal(said(100_000), null);
  const form = src('app/_components/proposal-maker.tsx');
  assert.match(form, /passedPlanDaysLine\(\s*schedule\.installments\.filter\(\(r\) => r\.amount_centavos > 0\)/);
  assert.match(form, /data-quote-plan-passed="">\s*\{passedPlanDays\}/);
});

test('a payment asked "by" a day that has passed is refused, and each door has the words', () => {
  const actions = src('app/vendor-dashboard/clients/[eventId]/actions.ts');
  const core = actions.slice(actions.indexOf('async function askForPaymentCore'));
  const refusal = core.indexOf("if (dueDate && dueDate < manilaTodayYmd()) return { ok: false, code: 'pastdate' };");
  assert.ok(refusal > 0 && refusal < core.indexOf(".from('vendor_payment_asks').insert"), 'the past day is not refused before the write');
  const words = 'That day has already passed. Pick today or a later day.';
  for (const door of ['app/_actions/stay-registry/supClients.ts', 'app/_components/chat/cards/card-calls.ts', 'app/vendor-dashboard/clients/[eventId]/_components/payment-asks-panel.tsx']) {
    const s = src(door);
    assert.ok(s.includes('pastdate') && s.includes(words), `${door} has no words for it`);
  }
});
