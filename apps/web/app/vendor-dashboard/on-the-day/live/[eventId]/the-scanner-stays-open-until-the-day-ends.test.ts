/**
 * 🕰 THE SUPPLIER'S CONSOLE (AND ITS SCANNER) STAYS OPEN UNTIL THE DAY ENDS — fault B1 (walk, 9 Dec 2026).
 *
 * The on-the-day console redirected to `?live=not-yet` unless `booking.bookedDate === phToday()`, a midnight-Manila
 * "today". A reception past 00:00 lost its scanner mid-party while the guests' Hub kept The Day until 06:00 venue time,
 * and day 2 of a two-day event never opened (`event_end_date` was never read). It now asks the ONE event clock:
 * `clockPartOpen(eventClockOf(row), 'supplier_today')` — 06:00 on the day to 06:00 the morning after the LAST day.
 * The day's words (`hubDayWords`) and the offline copy's date (`focal.eventDate`) stay the booked day after midnight.
 *
 * Run: cd apps/web && npx tsx --test 'app/vendor-dashboard/on-the-day/live/*\/the-scanner-stays-open-until-the-day-ends.test.ts'
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { clockPartOpen, eventClock, type EventClockRow } from '@/lib/event-clock';
import { stripComments } from '@/lib/strip-comments';

const MANILA = 'Asia/Manila';
/** Is the supplier's console open at this Manila wall-clock time? Asked exactly as the page asks it. */
const openAt = (event: EventClockRow, manila: string): boolean =>
  clockPartOpen(eventClock({ event, tz: MANILA, nowMs: Date.parse(`${manila}+08:00`) }), 'supplier_today');

const ONE_DAY: EventClockRow = { event_date: '2026-12-12', event_end_date: null };
const TWO_DAYS: EventClockRow = { event_date: '2026-12-12', event_end_date: '2026-12-13' };

test('1 · one day: open from 06:00, still open at 00:30 the next morning, shut from 06:00', () => {
  assert.equal(openAt(ONE_DAY, '2026-12-12T05:59:00'), false, 'open before The Day');
  assert.equal(openAt(ONE_DAY, '2026-12-12T06:00:00'), true, 'not open when The Day opens');
  assert.equal(openAt(ONE_DAY, '2026-12-12T23:30:00'), true, 'not open during the reception');
  assert.equal(openAt(ONE_DAY, '2026-12-13T00:30:00'), true, 'the scanner shut at midnight, mid-party (B1)');
  assert.equal(openAt(ONE_DAY, '2026-12-13T05:59:00'), true, 'shut before The Day closes');
  assert.equal(openAt(ONE_DAY, '2026-12-13T06:00:00'), false, 'still open after The Day closed at 06:00');
  assert.equal(openAt(ONE_DAY, '2026-12-13T12:00:00'), false, 'still open the day after');
});

test('2 · two days: day 2 is open, and so is 00:30 after it; shut from 06:00 after the LAST day', () => {
  assert.equal(openAt(TWO_DAYS, '2026-12-13T00:30:00'), true, 'shut between the two days');
  assert.equal(openAt(TWO_DAYS, '2026-12-13T14:00:00'), true, 'day 2 of a two-day event never opens (event_end_date ignored)');
  assert.equal(openAt(TWO_DAYS, '2026-12-14T00:30:00'), true, 'shut at midnight after the last day');
  assert.equal(openAt(TWO_DAYS, '2026-12-14T06:00:00'), false, 'still open after the last day closed');
});

test('3 · no date, no day: the console stays shut', () => {
  assert.equal(openAt({ event_date: null }, '2026-12-12T20:00:00'), false);
});

const PAGE = stripComments(readFileSync(join(__dirname, 'page.tsx'), 'utf8'));

test('4 · the page asks the one clock — never a midnight "today" of its own', () => {
  assert.match(PAGE, /import \{ EVENT_CLOCK_COLUMNS, clockPartOpen \} from '@\/lib\/event-clock';/);
  assert.match(PAGE, /import \{ eventClockOf \} from '@\/lib\/event-clock\.server';/);
  assert.match(PAGE, /\.from\('events'\)\s*\.select\(EVENT_CLOCK_COLUMNS\)\s*\.eq\('event_id', eventId\)/, 'the clock is not read off this event’s own row');
  assert.match(PAGE, /if \(!clockRow \|\| !clockPartOpen\(eventClockOf\(clockRow\), 'supplier_today'\)\) redirect\(notYet\);/, 'the console is not gated on The Day');
  assert.doesNotMatch(PAGE, /phToday|8 \* 60 \* 60 \* 1000|bookedDate\s*!==|bookedDate\s*===/, 'a midnight "today" gate is back');
  assert.match(PAGE, /&live=not-yet/, 'closed, it no longer goes back to the Hub on this event (F-W1-76)');
});

test('5 · a refused clock read is said, never "not yet"; the day’s words stay the booked day after midnight', () => {
  assert.match(PAGE, /if \(clockError\) \{\s*logQueryError\('vendorDayConsole\.eventClock', clockError, \{ eventId \}, 'graceful_degrade'\);\s*return <DayReadFailed eventId=\{eventId\} \/>;/, 'a refused read redirects as if the day were not here');
  assert.match(PAGE, /const dayWords = hubDayWords\(booking\.bookedDate\);/, 'the day’s words moved off the booked day');
  assert.match(PAGE, /eventDate: booking\.bookedDate,/, 'the offline copy’s date moved off the booked day');
});
