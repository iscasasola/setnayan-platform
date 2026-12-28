/**
 * 🧾📅 COMPLETED THIRTY DAYS AFTER THE LAST DAY THE EVENT CAN STILL BE — a month counts from its last day, several days
 * from the last one, a chosen day as before. Every reader hands the same day in, and the database counts it the same
 * (tests/db/completion-after-the-last-day.db.test.ts).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { completionDay, eventDateCompletes, lastDayIsBefore } from './completion-handshake';
import { supplierCompletionStage } from './supplier-completion-card';
import { stripComments } from './strip-comments';

const month = { event_date: '2027-07-01', event_date_precision: 'month', event_end_date: null };
const day = { event_date: '2027-07-18', event_date_precision: 'day', event_end_date: null };
const days = { event_date: '2027-07-18', event_date_precision: 'day', event_end_date: '2027-07-20' };
const at = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

test('the day it counts from', () => {
  assert.equal(completionDay(month), '2027-07-31');
  assert.equal(completionDay(day), '2027-07-18');
  assert.equal(completionDay(days), '2027-07-20');
  assert.equal(completionDay({ ...days, event_end_date: '2027-07-01' }), '2027-07-18', 'an end before the start says nothing');
  assert.equal(completionDay({ event_date: null, event_end_date: '2027-07-20' }), null);
  assert.equal(completionDay(null), null);
});

test('thirty days, to the day', () => {
  for (const [event, opens] of [[month, '2027-08-30'], [day, '2027-08-17'], [days, '2027-08-19']] as const) {
    assert.equal(eventDateCompletes(completionDay(event), at(opens) - 1), false, `${opens}: not a moment earlier`);
    assert.equal(eventDateCompletes(completionDay(event), at(opens)), true, opens);
  }
  assert.equal(lastDayIsBefore(month, '2027-07-31T04:00:00.000Z'), false);
  assert.equal(lastDayIsBefore(month, '2027-08-01T04:00:00.000Z'), true);
});

test('the supplier: with a month the button waits for the month to end, and is never locked for good', () => {
  const open = { status: 'contracted', completion_status: 'awaiting_vendor', service_marked_complete_at: null, customer_confirmed_received_at: null, supplier_took_part: true };
  const stage = (event: typeof month | typeof days, today: string) => supplierCompletionStage(open, event, today, at(today));
  assert.equal(stage(month, '2027-07-30'), 'before_day');
  assert.equal(stage(month, '2027-07-31'), 'ready');
  assert.equal(stage(month, '2027-08-30'), 'review_open');
  assert.equal(stage(day, '2027-07-17'), 'before_day');
  assert.equal(stage(day, '2027-07-18'), 'ready');
  // Several days: from the first one, as before; the month after counts from the last one.
  assert.equal(stage(days, '2027-07-18'), 'ready');
  assert.equal(stage(days, '2027-08-18'), 'ready');
  assert.equal(stage(days, '2027-08-19'), 'review_open');
});

test('every reader hands in the day it counts from', () => {
  const src = (p: string) => stripComments(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
  const readers = [
    'app/dashboard/[eventId]/vendors/page.tsx',
    'app/dashboard/[eventId]/vendors/[vendorId]/review/page.tsx',
    'app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx',
    'app/vendor-dashboard/clients/[eventId]/page.tsx',
    'app/vendor-dashboard/on-the-day/page.tsx',
    'lib/shop-review-door.ts',
    'lib/editorial-vendor-media.ts',
  ];
  for (const p of readers) {
    assert.match(src(p), /completionDay\(/, p);
    for (const [, given] of src(p).matchAll(/\b(?:reviewState|isReviewable)\([^,]+,\s*([\w.]+)/g)) {
      assert.match(given!, /^(?:countsFrom|handshakeDate|eventDates\.get)$/, `${p}: ${given}`);
    }
  }
  const mark = src('app/vendor-dashboard/clients/[eventId]/actions.ts');
  assert.match(mark, /\.select\(COMPLETION_EVENT_COLUMNS\)[\s\S]{0,400}isBeforeEventDay\(markableFrom\(/);
});
