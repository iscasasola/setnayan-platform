/**
 * The hosts' own pages and files say the date as far as it is chosen: "2027", "July 2027", or the day. A month or a
 * year is stored as its first day (`event_date_precision`), and that stand-in is never printed, counted to, offered as
 * a single choice, or read as a day gone by. A chosen day, and a row read without its precision, are as before.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homeCoverWords } from './home-cover-words';
import { findDateClashes, isFinishedEvent, isHappeningNow } from './event-board';
import { storyGate } from './story-opens-when-untold';
import { registryDate } from './print-guest-registry';
import { invitationWordsDraft } from './invitation-words-draft';

const row = (event_date: string, event_date_precision: string | null | undefined, over: object = {}) => ({
  event_id: 'e', display_name: 'Ana & Miguel', event_type: 'wedding', member_type: 'couple', archived: false, event_date, event_date_precision, event_end_date: null, ...over,
}) as never;

test('the Home cover', () => {
  const of = (event_date: string | null, event_date_precision?: string | null) => {
    const w = homeCoverWords({ event_type: 'wedding', display_name: 'Ana & Miguel', event_date, event_date_precision });
    return [w.eyebrow, w.shortDate];
  };
  assert.deepEqual(of('2027-07-01', 'month'), ['Wedding · July 2027', 'July 2027']);
  assert.deepEqual(of('2027-01-01', 'year'), ['Wedding · January 1, 2027', 'Jan 1']);
  assert.deepEqual(of('2027-07-18', 'day'), ['Wedding · July 18, 2027', 'Jul 18']);
  assert.deepEqual(of('2027-07-18'), ['Wedding · July 18, 2027', 'Jul 18']);
  assert.deepEqual(of(null, 'year'), ['Wedding', undefined]);
});

test('the board: not over before the last day it can be, never "now", never a clash', () => {
  const july = row('2027-07-01', 'month');
  assert.equal(isFinishedEvent(july, '2027-07-31'), false);
  assert.equal(isFinishedEvent(july, '2027-08-01'), true);
  assert.equal(isFinishedEvent(row('2028-02-01', 'month'), '2028-02-29'), false);
  for (const [today, over] of [['2027-01-01', false], ['2027-01-02', true]] as const) assert.equal(isFinishedEvent(row('2027-01-01', 'year'), today), over, 'a year row is its day until it is marked');
  for (const p of ['day', null, undefined]) assert.equal(isFinishedEvent(row('2027-07-01', p), '2027-07-02'), true);
  assert.equal(isHappeningNow(july, '2027-07-01'), false);
  assert.equal(isHappeningNow(row('2027-07-01', 'day'), '2027-07-01'), true);
  assert.deepEqual(findDateClashes([july, row('2027-07-01', 'day', { display_name: 'Baptism' })]), []);
  assert.equal(findDateClashes([row('2027-07-01', 'day'), row('2027-07-01', 'day', { display_name: 'Baptism' })]).length, 1);
  const at = (iso: string) => new Date(`${iso}T12:00:00+08:00`);
  assert.equal(storyGate(july, at('2027-07-20')).open, false);
  assert.equal(storyGate(july, at('2027-08-01')).open, true);
});

test('printed lists and the starting words of the invitation', () => {
  assert.equal(registryDate('2027-07-01', 'month'), 'July 2027');
  assert.equal(registryDate('2027-01-01', 'year'), registryDate('2027-01-01', 'day'));
  assert.equal(registryDate('2027-07-18', 'day'), 'July 18, 2027');
  assert.equal(registryDate('2027-07-18'), 'July 18, 2027');
  const words = (eventDate: string, datePrecision?: string) =>
    invitationWordsDraft({ displayName: 'Ana & Miguel', eventDate, datePrecision, venueName: null, occasionNoun: 'wedding', register: 'celebratory', existing: null } as Parameters<typeof invitationWordsDraft>[0]) ?? '';
  assert.match(words('2027-07-01', 'month'), /July 2027/);
  assert.doesNotMatch(words('2027-07-01', 'month'), /1 July/);
  assert.match(words('2027-07-18', 'day'), /18 July 2027/);
});

test('the pages ask the one place', () => {
  const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
  const D = 'app/dashboard/[eventId]';
  assert.match(read('lib/events.ts'), /event_date, event_date_precision, event_end_date, is_primary/, 'the board’s read');
  assert.match(read(`${D}/studio/save-the-date/page.tsx`), /const dateOptions: string\[\] = knownDay\s*\? \[knownDay\]/, 'a stand-in is offered as the film’s date');
  assert.match(read(`${D}/studio/save-the-date/page.tsx`), /dateIso=\{knownDay\}/);
  assert.match(read(`${D}/schedule/page.tsx`), /const daysLeft = knownDay \? daysToGoCount\(knownDay,/);
  assert.match(read(`${D}/paperwork/page.tsx`), /knownEventDay\(eventDate, precision\) \? formatLongDate\(eventDate\) : `the start of \$\{eventDateWords\(eventDate, precision\)\}`/);
  assert.doesNotMatch(read(`${D}/page.tsx`), /eventDate=\{event\.event_date/, 'Home starts something from the stored day');
  for (const f of ['seating/print/route.ts', 'seating/caterer/route.ts']) assert.doesNotMatch(read(`${D}/${f}`), /new Date\(event\.event_date/, f);
});

test('"reply by" is suggested from a chosen day only', () => {
  const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
  const D = 'app/dashboard/[eventId]';
  let asked = 0;
  for (const f of ['launch/page.tsx', 'guests/invite/_components/invite-panel.tsx', 'details/_components/record-editor.tsx']) {
    for (const m of read(`${D}/${f}`).matchAll(/resolveReplyBy\(\{[^}]*?eventDate: (\w+)/g)) {
      asked += 1;
      assert.equal(m[1], 'knownEventDay', f);
    }
  }
  assert.equal(asked, 6);
});
