/**
 * 🕰 THE SUPPLIER'S PAPIC CAMERA, AND THE HUB'S "TODAY", STAY OPEN UNTIL THE DAY ENDS (9 Dec 2026, after B1 #8929).
 *
 * B1 moved the supplier's live console onto the one event clock. Two readers beside it still kept a midnight calendar:
 *   · the Papic capture page (`live/[eventId]/papic/page.tsx`) opened its shutter only while `bookedDate === phToday()`,
 *     so the camera shut at 00:00 mid-reception, and day 2 of a two-day event never opened it;
 *   · the Hub's `hasDayToday` compared one booked date with "today", so the Hub called day 2 past while the console it
 *     sends the supplier to was open.
 * Both now ask the clock: `clockPartOpen(eventClockOf(row), 'supplier_today')`, the part the console asks (06:00 on the
 * day to 06:00 the morning after the LAST day, venue time). No new window is made here.
 *
 * Run: cd apps/web && npx tsx --test 'app/vendor-dashboard/on-the-day/live/?eventId?/papic/the-papic-camera-stays-open-until-the-day-ends.test.ts'
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { clockPartOpen, eventClock, type EventClockRow } from '@/lib/event-clock';
import { hasDayToday } from '@/lib/vendor-day-picker';
import { hubWhenOnTheClock } from '@/lib/hub-events';
import { stripComments } from '@/lib/strip-comments';

const MANILA = 'Asia/Manila';
const clockAt = (event: EventClockRow, manila: string) =>
  eventClock({ event, tz: MANILA, nowMs: Date.parse(`${manila}+08:00`) });
/** Is the camera's shutter open at this Manila wall-clock time? Asked exactly as the page asks it. */
const shutterOpen = (event: EventClockRow, manila: string): boolean => clockPartOpen(clockAt(event, manila), 'supplier_today');

const ONE_DAY: EventClockRow = { event_date: '2026-12-12', event_end_date: null };
const TWO_DAYS: EventClockRow = { event_date: '2026-12-12', event_end_date: '2026-12-13' };

test('1 · the shutter: open at 00:30 the morning after, shut from 06:00', () => {
  assert.equal(shutterOpen(ONE_DAY, '2026-12-12T05:59:00'), false, 'open before The Day');
  assert.equal(shutterOpen(ONE_DAY, '2026-12-12T06:00:00'), true, 'not open when The Day opens');
  assert.equal(shutterOpen(ONE_DAY, '2026-12-12T22:00:00'), true, 'not open during the reception');
  assert.equal(shutterOpen(ONE_DAY, '2026-12-13T00:30:00'), true, 'the camera shut at midnight, mid-reception');
  assert.equal(shutterOpen(ONE_DAY, '2026-12-13T06:00:00'), false, 'still open after The Day closed at 06:00');
});

test('2 · two days: the shutter is open on day 2, and shut from 06:00 after the last day', () => {
  assert.equal(shutterOpen(TWO_DAYS, '2026-12-13T14:00:00'), true, 'day 2 of a two-day event never opens');
  assert.equal(shutterOpen(TWO_DAYS, '2026-12-14T00:30:00'), true, 'shut at midnight after the last day');
  assert.equal(shutterOpen(TWO_DAYS, '2026-12-14T06:00:00'), false, 'still open after the last day closed');
});

test('3 · the Hub’s "today" is the same clock: day 2 is today, and so is 00:30 after it', () => {
  const today = (event: EventClockRow, manila: string) => hasDayToday([clockAt(event, manila)]);
  assert.equal(today(ONE_DAY, '2026-12-13T00:30:00'), true, 'the Hub dropped today at midnight');
  assert.equal(today(ONE_DAY, '2026-12-13T06:00:00'), false);
  assert.equal(today(TWO_DAYS, '2026-12-13T14:00:00'), true, 'the Hub ignores day 2 of a multi-day event');
  assert.equal(today({ event_date: null }, '2026-12-12T20:00:00'), false, 'no date, no day');
  // The row the Hub draws: the booked date says day 1 is past on day 2; the clock corrects it to today.
  assert.equal(hubWhenOnTheClock('past', clockAt(TWO_DAYS, '2026-12-13T14:00:00')), 'today');
  assert.equal(hubWhenOnTheClock('past', clockAt(TWO_DAYS, '2026-12-14T06:00:00')), 'past');
  assert.equal(hubWhenOnTheClock('upcoming', clockAt(ONE_DAY, '2026-12-10T12:00:00')), 'upcoming');
  // A date that says today while the venue's clock is shut (a venue not on Manila time) follows the clock.
  const ny = (iso: string) => eventClock({ event: { event_date: '2026-12-12' }, tz: 'America/New_York', nowMs: Date.parse(iso) });
  assert.equal(hubWhenOnTheClock('today', ny('2026-12-11T22:00:00Z')), 'upcoming', 'not open yet in New York');
});

const PAPIC = stripComments(readFileSync(join(__dirname, 'page.tsx'), 'utf8'));

test('4 · the Papic page asks the one clock, never a midnight "today" of its own', () => {
  assert.match(PAPIC, /import \{ EVENT_CLOCK_COLUMNS, clockPartOpen \} from '@\/lib\/event-clock';/);
  assert.match(PAPIC, /import \{ eventClockOf \} from '@\/lib\/event-clock\.server';/);
  assert.match(PAPIC, /\.from\('events'\)\s*\.select\(EVENT_CLOCK_COLUMNS\)\s*\.eq\('event_id', eventId\)/, 'the clock is not read off this event’s own row');
  assert.match(PAPIC, /const isEventDay = clock !== null && clockPartOpen\(clock, 'supplier_today'\);/, 'the shutter is not gated on The Day');
  assert.match(PAPIC, /eventEnded=\{eventEnded\}/, 'the album’s "the event has ended" is not the clock’s');
  assert.match(PAPIC, /const eventEnded = clock !== null && Number\.isFinite\(clock\.closesMs\) && clock\.nowMs >= clock\.closesMs;/);
  assert.doesNotMatch(PAPIC, /phToday|8 \* 60 \* 60 \* 1000|bookedDate\s*[<>!=]=?=?/, 'a midnight "today" gate is back');
});

test('5 · a refused clock read is said (Try again), never a camera that reads as "not today"', () => {
  assert.match(
    PAPIC,
    /if \(clockError\) \{\s*logQueryError\('vendorPapicCapture\.eventClock', clockError, \{ eventId \}, 'graceful_degrade'\);\s*return <PapicReadFailed eventId=\{eventId\} \/>;/,
  );
});

const HUB = stripComments(readFileSync(join(__dirname, '..', '..', '..', 'page.tsx'), 'utf8'));

test('6 · the Hub asks the clock for the picked event; "not yet", the saved strip and the row all follow it', () => {
  assert.match(HUB, /\.from\('events'\)\s*\.select\(EVENT_CLOCK_COLUMNS\)\s*\.eq\('event_id', selected\.eventId\)/);
  assert.match(HUB, /dayOpen = clock !== null && hasDayToday\(\[clock\]\);/, 'the Hub’s today is not the clock’s');
  assert.match(HUB, /selected = \{ \.\.\.selected, when: hubWhenOnTheClock\(selected\.when, clock\) \};/);
  assert.match(HUB, /configureId === selected\.eventId && !dayOpen/, '"the live page opens on …" is not asked of the clock');
  assert.match(HUB, /liveToday=\{dayOpen\}/);
  assert.match(HUB, /events=\{hubShown\}/, 'the Hub ▾ list draws the date’s answer, not the clock’s');
  assert.doesNotMatch(HUB, /bookedDate\s*[!=]==\s*today/, 'a booked date compared with "today" is back');
  assert.match(
    HUB,
    /if \(clockError\) \{\s*logQueryError\('VendorOnTheDay\.eventClock', clockError, \{ eventId: selected\.eventId \}, 'graceful_degrade'\);\s*return \(/,
    'a refused clock read is not said',
  );
});
