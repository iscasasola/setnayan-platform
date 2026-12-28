/**
 * The suppliers' pages, notices, emails and the partner API say the hosts' date as far as it is chosen: "July 2027", or
 * the day. The first of a month stands in for the month (`event_date_precision`), and it is never read as a wish for that
 * day, a booking on it, or a reason to write "tomorrow". A chosen day, a "year" row and a row read without its precision
 * are as before.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { apiEventDate, knownEventDate, onEventDate } from './event-date-words';
import { pendingInquiryDates } from './vendor-inquiry-dates';
import { openAsksOf } from './vendor-dates';
import { dayWords, eventDateWords as agreedDate } from './agreed-now';
import { agreedEventFact } from './agreed-facts';

test('the date inside a sentence', () => {
  assert.equal(onEventDate('2027-07-01', 'month'), 'in July 2027');
  assert.equal(onEventDate('2027-07-18', 'day'), 'on July 18, 2027');
  assert.equal(onEventDate('2027-01-01', 'year'), 'on January 1, 2027');
  assert.equal(onEventDate('2027-07-18', undefined), 'on July 18, 2027');
  assert.equal(onEventDate(null, 'month'), '');
});

test('the API gives a day only when one is chosen, and says the month beside it', () => {
  const of = (event_date: string | null, event_date_precision?: string | null) => apiEventDate({ event_date, event_date_precision });
  assert.deepEqual(of('2027-07-01', 'month'), { event_date: null, event_month: '2027-07' });
  assert.deepEqual(of('2027-07-18', 'day'), { event_date: '2027-07-18', event_month: '2027-07' });
  assert.deepEqual(of('2027-01-01', 'year'), { event_date: '2027-01-01', event_month: '2027-01' });
  assert.deepEqual(of(null, 'year'), { event_date: null, event_month: null });
  assert.deepEqual(apiEventDate(undefined), { event_date: null, event_month: null });
});

test('a month is asked for no day of the calendar', () => {
  const ask = (event_date: string, event_date_precision?: string | null) => ({ inquiry_status: 'pending', event: { event_date, event_date_precision } });
  assert.deepEqual(pendingInquiryDates([ask('2027-07-01', 'month'), ask('2027-07-01', 'day'), ask('2027-07-01')]), [{ requestedDate: '2027-07-01', count: 2 }]);
  const thread = (event_id: string) => ({ thread_id: `t-${event_id}`, event_id, inquiry_status: 'pending', created_at: '2026-12-01' });
  const events = new Map([
    ['month', { date: knownEventDate('2027-07-01', 'month'), name: 'A' }],
    ['day', { date: knownEventDate('2027-07-01', 'day'), name: 'B' }],
  ]);
  assert.deepEqual(openAsksOf([thread('month'), thread('day')], events, new Set()).map((a) => a.eventId), ['day']);
});

test('Agreed now', () => {
  assert.equal(dayWords('2027-07'), 'Jul 2027');
  assert.equal(dayWords('2027-07-18'), 'Jul 18, 2027');
  assert.equal(agreedDate({ eventDate: knownEventDate('2027-07-01', 'month'), estimatedPax: null, finalPax: null }), 'Jul 2027');
  assert.match(agreedEventFact('wedding', knownEventDate('2027-07-01', 'month')).value, /· Jul 2027$/);
});

test('every read below takes the precision with the date', () => {
  const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
  for (const p of [
    'app/vendor-dashboard/customers/open-asks.ts',
    'app/vendor-dashboard/contracts/[contractId]/page.tsx',
    'lib/supplier-billing.server.ts',
    'lib/supplier-event-lines.server.ts',
    'lib/vendor-couple-invite.ts',
    'lib/vendor-email-triggers.ts',
    'lib/vendor-waitlist.ts',
    'lib/vendor-invite-actions.ts',
    'lib/booking-cancelled-notice.server.ts',
    'app/_components/negotiation-actions.ts',
    'app/_components/chat/agreed-now.tsx',
    'app/api/v1/vendor/leads/route.ts',
    'app/api/v1/vendor/bookings/route.ts',
    'app/api/v1/events/route.ts',
  ]) {
    assert.match(src(p), /event_date_precision/, p);
  }
  // "Tomorrow" and "others want this day" are counted by the database, so the month is left out there.
  assert.match(src('lib/supplier-night-before-email.ts'), /\.eq\('event_date', tomorrow\)[\s\S]{0,160}\.neq\('event_date_precision', 'month'\)/);
  assert.equal(src('lib/vendor-date-demand.ts').split(".neq('events.event_date_precision', 'month')").length, 3);
});
