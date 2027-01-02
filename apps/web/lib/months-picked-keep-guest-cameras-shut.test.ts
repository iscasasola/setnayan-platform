/**
 * 📷 MONTHS PICKED, NO DAY YET: GUESTS' CAMERAS WAIT (walk of a debut in "Aug 2027", 2 Jan 2027).
 * Hosts who chose "some months" keep no `event_date`, so the gate read them as an event of which nothing is known and left
 * the cameras open, while a month kept in `event_date` had them shut. One rule now answers both, and Memories and the
 * Papic settings say the gate's own line.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { shootNowDetail } from '../app/dashboard/[eventId]/studio/papic/_components/guest-cameras-choice';
import { GUEST_CAPTURE_GATE_COLUMNS, guestCaptureGate } from './papic-guest-window';
import { papicGuestCamerasLine, type CamerasGateDates } from './papic-guest-cameras-line';
import { papicWaitsForTheDayWords } from './papic-waits-for-the-day';
import { stripComments } from './strip-comments';

const WEB = join(import.meta.dirname, '..');
const at = (day: string) => Date.parse(`${day}T14:00:00+08:00`);
const NOTHING: CamerasGateDates = { eventDate: null, eventDatePrecision: null, eventEndDate: null, dateMode: null, dateMonths: null, windowStart: null, windowEnd: null };
const MONTHS: CamerasGateDates = { ...NOTHING, dateMode: 'months', dateMonths: ['2027-10-01', '2027-08-01'] };
const SAVED: CamerasGateDates = { ...NOTHING, eventDate: '2027-10-01', eventDatePrecision: 'month' };
const gate = (d: CamerasGateDates, day: string, earlyAllowed = false) => guestCaptureGate({ ...d, earlyAllowed, nowMs: at(day) });

test('months picked answer as a month kept in the date does: far off, in the month, and after it', () => {
  for (const day of ['2027-01-02', '2027-08-15', '2027-10-31', '2027-12-01']) {
    assert.deepEqual(gate(MONTHS, day), gate(SAVED, day), day);
  }
  assert.equal(gate(MONTHS, '2027-01-02').state, 'not_open_yet');
  assert.equal(gate(MONTHS, '2027-08-15').state, 'not_open_yet', 'no stand-in day opens them');
  assert.equal(gate(MONTHS, '2027-12-01').state, 'closed');
});

test('opened by hand: from six months before the first month, as for a month kept in the date', () => {
  const EARLY = { ...MONTHS, dateMonths: ['2027-08-01'] };
  const KEPT = { ...SAVED, eventDate: '2027-08-01' };
  for (const day of ['2027-01-02', '2027-01-31', '2027-02-01', '2027-08-15', '2027-10-02']) {
    assert.deepEqual(gate(EARLY, day, true), gate(KEPT, day, true), day);
  }
  assert.deepEqual(gate(MONTHS, '2027-01-31', true), { state: 'not_open_yet', eventDay: null, opensDay: '2027-02-01' }, 'the earliest month counts');
  assert.equal(gate(MONTHS, '2027-02-01', true).state, 'open');
  assert.equal(gate(MONTHS, '2027-10-20', true).state, 'open', 'and the latest month closes them');
  assert.equal(gate(MONTHS, '2027-11-02', true).state, 'closed');
  // A chapter that opens the camera by itself asks the same floor.
  const lane = stripComments(readFileSync(join(WEB, 'lib/papic-upload/guest-lane.server.ts'), 'utf8'));
  assert.match(lane, /row\?\.event_date \?\? papicMonthsSpan\(\{ eventDate: null, dateMode: row\?\.date_mode, dateMonths: row\?\.date_months \}\)\?\.first/);
});

test('an event with no date at all stays open', () => {
  assert.equal(gate(NOTHING, '2027-01-02').state, 'open');
  assert.equal(gate(NOTHING, '2027-01-02', true).state, 'open');
  // Months left over from a mode the hosts moved away from, and an empty list, say nothing.
  assert.equal(gate({ ...MONTHS, dateMode: 'specific' }, '2027-01-02').state, 'open');
  assert.equal(gate({ ...MONTHS, dateMonths: [] }, '2027-01-02').state, 'open');
  // A chosen day is the day, whatever months were considered before it.
  assert.equal(gate({ ...MONTHS, eventDate: '2027-01-02', eventDatePrecision: 'day' }, '2027-01-02').state, 'open');
});

test('Memories and the Papic settings say the one line', () => {
  const facts = { live: true, early: false };
  const now = at('2027-01-02');
  const line = (d: CamerasGateDates, f = facts) => papicGuestCamerasLine(f, d, now);
  // The way out is said, and "everyone, now" only once it would open them.
  const WAIT = 'Guests’ cameras open on your event day';
  assert.equal(line(MONTHS), `${WAIT}. Pick the day first.`);
  assert.equal(line({ ...MONTHS, dateMonths: ['2027-01-01'] }), `${WAIT}. Pick the day, or choose “On — everyone, now”.`);
  assert.equal(line(SAVED), line(MONTHS));
  assert.equal(line(MONTHS, { live: true, early: true }), 'Cameras can open from Mon 1 Feb, 6 months before your event. Older photos? Add them in Memories.');
  assert.equal(line(NOTHING), 'Guests’ cameras are open now');
  assert.equal(papicWaitsForTheDayWords({ date_mode: 'months', date_months: ['2027-08-01'] }, line(MONTHS)), 'Guests’ cameras open on your event day. Pick the day first. You’re considering Aug 2027.');
  assert.equal(papicWaitsForTheDayWords({}, line(NOTHING)), 'Guests’ cameras are open now');
  const row = { event_date: null, event_date_precision: null, event_end_date: null, papic_window_end: null };
  assert.match(shootNowDetail(false, row), /are open now/);
  assert.match(shootNowDetail(false, { ...row, date_mode: 'months', date_months: ['2027-08-01'] }), /open on your event day/);
  const settings = stripComments(readFileSync(join(WEB, 'app/dashboard/[eventId]/studio/papic/_components/papic-camera-settings.tsx'), 'utf8'));
  assert.match(settings, /papicWaitsForTheDayWords\(ev as Record<string, unknown>, head\.dates \? papicGuestCamerasLine\(head, head\.dates, Date\.now\(\)\) : CAMERAS_UNREAD\)/);
});

test('every door that asks the gate hands it the months', () => {
  assert.match(GUEST_CAPTURE_GATE_COLUMNS, /date_mode, date_months/);
  const files = execFileSync('grep', ['-rl', '--include=*.ts', '--include=*.tsx', 'guestCaptureGate({', 'app', 'lib'], { cwd: WEB, encoding: 'utf8' }).trim().split('\n').filter((f) => !f.includes('.test.'));
  assert.ok(files.length >= 7, files.join());
  files.push('app/dashboard/[eventId]/studio/papic/_components/guest-cameras-choice.tsx'); // the hosts' line, through `dates`
  for (const f of files) assert.match(readFileSync(join(WEB, f), 'utf8'), /dateMonths/, f);
});
