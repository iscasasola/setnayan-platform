/**
 * A STEP OF THE PLAN OPENS WHERE IT IS DONE, AND A KNOWN MONTH DATES THE PLAN (debut walk, 2 Jan 2027).
 * Today showed "Set your budget" with one way on, "Open in Schedule"; and a debut in August 2027 read "No date yet"
 * over fourteen steps without a date, beside Today's own "Aug 2027".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { buildEventToday, checklistForViewer, taskPlaceArea, taskPlaceLabel } from './event-today';
import { fixtureControl } from './home-control-fixture';
import { homeToday, homeWaiting } from '@/app/dashboard/[eventId]/_components/home-control-faces';
import { CHECKLIST_TASK_DOORS, CHECKLIST_TEMPLATE, checklistAnchorDateFor, checklistItemHref, checklistItemNote } from './checklist';
import { checklistDefForEventType } from './checklist-event-type-defs';
import { earliestKnownEventDate } from './event-dates';
import { taskItemsFrom } from './preparation';
import { stripComments } from './strip-comments';

const src = (rel: string) => stripComments(readFileSync(join(import.meta.dirname, '..', rel), 'utf8'));

const taskRow = (over: Record<string, unknown>) => {
  const control = fixtureControl('E1');
  control.checklist = { done: 0, total: 1, open: 1, dueThisWeek: 0, next: [{ id: 't1', title: 'Set your budget', dueDate: null, daysUntilDue: null, tick: { kind: 'task', id: 't1' }, ...over }] };
  const today = homeToday(control.next, control.guests, homeWaiting(control));
  return buildEventToday({ control, today: { ...today, holds: undefined }, putOffs: [], todayIso: '2026-11-20' }).list.find((r) => r.key === 'task:t1')!;
};

test('1 · a task on Today opens its place, or says what to do', () => {
  assert.deepEqual(taskRow({ place: checklistItemHref('E1', 'debut_budget') }).door, { label: 'Open Budget', href: '/dashboard/E1/budget' });
  const court = taskRow({ note: checklistItemNote('debut_confirm_treasures') });
  assert.equal(court.door, undefined);
  assert.match(court.say ?? '', /^Check each Treasure/);
  // A step the hosts wrote themselves has neither, and keeps the plan's own address.
  const own = taskRow({});
  assert.equal(own.door, undefined);
  assert.ok(own.href);
  assert.match(src('lib/home-control.server.ts'), /place: item\?\.href \?\? null/, 'Home no longer hands the task its place');
});

test('1 · the button names the place it opens', () => {
  const label = (key: string) => taskPlaceLabel(checklistItemHref('E1', key)!);
  assert.equal(label('debut_guest_list'), 'Open Guests');
  assert.equal(label('debut_venue'), 'Find suppliers');
  assert.equal(label('reconfirm_vendors'), 'Open My list');
  assert.equal(label('debut_program'), 'Open the day');
  assert.equal(label('debut_theme'), 'Open Mood Board');
  for (const key of Object.keys(CHECKLIST_TASK_DOORS)) assert.ok(taskPlaceLabel(checklistItemHref('E1', key)!).length > 4, key);
});

test('1 · a helper gets a button only for a part open to them', () => {
  const at = (key: string) => checklistItemHref('E1', key)!;
  assert.deepEqual(['debut_budget', 'final_payments', 'debut_guest_list', 'sponsors', 'seating', 'debut_venue', 'debut_program', 'debut_theme', 'marriage_license', 'monogram'].map((k) => taskPlaceArea(at(k))), ['budget', 'budget', 'guest_list', 'guest_list', 'seat_plan', 'vendors', 'schedule', 'mood_board', null, null]);
  const list = { next: [{ place: at('debut_budget') }, { place: at('debut_guest_list') }, { place: at('marriage_license') }, { place: null }] };
  const places = (open: Parameters<typeof checklistForViewer>[1]) => checklistForViewer(list, open).next.map((t) => t.place);
  assert.deepEqual(places(null), list.next.map((t) => t.place), 'a host lost a button');
  assert.deepEqual(places(['guest_list']), [null, at('debut_guest_list'), null, null]);
  assert.deepEqual(places([]), [null, null, null, null], 'an unread access offered a place');
  const read = src('lib/event-today-read.server.ts');
  assert.match(read, /open: v\.isCouple \? null : DELEGATE_AREAS\.filter\(\(a\) => viewerAreaLevel\(v, a\) !== null\)/);
  assert.match(read, /payments: false, open: \[\]/, 'an unread access opens every part');
  assert.match(read, /checklistForViewer\(homeChecklist, raw\.closed\.open\)/);
});

test('2 · a month picked dates the plan from its first day; a wedding still waits for its day', () => {
  const months = { event_date: null, date_candidates: null, date_window_start: null, date_mode: 'months', date_months: ['2027-10-01', '2027-08-01'] };
  assert.equal(checklistAnchorDateFor({ ...months, event_type: 'debut' }), '2027-08-01');
  assert.equal(checklistAnchorDateFor({ ...months, event_type: 'wedding' }), null);
  // Months left over from a mode the hosts moved away from say nothing, and a firmer fact wins.
  assert.equal(earliestKnownEventDate({ ...months, date_mode: 'specific' }), null);
  assert.equal(earliestKnownEventDate({ ...months, event_date: '2027-08-21' }), '2027-08-21');
  const row = { item_id: 'i', public_id: 'p', event_id: 'E1', template_key: 'debut_final_headcount', title: 'x', category: 'guests', due_offset_days: 14, status: 'pending', sort_order: 1, completed_at: null, created_at: '2026-01-01T00:00:00Z' };
  const items = taskItemsFrom([row] as never, { eventId: 'E1', event: { ...months, event_type: 'debut', created_at: '2026-01-01T00:00:00Z' }, now: new Date('2027-01-02T12:00:00') });
  assert.equal(items[0]!.dateIso, '2027-07-18');
  const old = taskItemsFrom([{ ...row, title: 'Set your budget — Setnayan estimated one from your picks' }] as never, { eventId: 'E1', event: { ...months, event_type: 'debut' }, now: new Date('2027-01-02T12:00:00') });
  assert.equal(old[0]!.title, 'Set your budget', 'a step seeded before keeps the old sentence');
});

test('2 · every reader that dates the plan hands the months over, and the schedule says them', () => {
  for (const f of ['lib/event-today-read.server.ts', 'lib/planning-progress.server.ts', 'lib/events-you-run.server.ts', 'lib/events-you-run.ts', 'app/dashboard/[eventId]/schedule/page.tsx']) {
    assert.match(src(f), /date_mode/, f);
    assert.match(src(f), /date_months/, f);
  }
  assert.match(src('app/dashboard/[eventId]/schedule/page.tsx'), /: dateWords \|\| openDays \|\| 'No date yet',/);
});

test('3 · the budget step says nothing of an estimate: it is open only while no budget is set', () => {
  const titles = [CHECKLIST_TEMPLATE.find((t) => t.key === 'set_budget')!.title, checklistDefForEventType('debut')!.template.find((t) => t.key === 'debut_budget')!.title];
  assert.deepEqual(titles, ['Set your budget', 'Set your budget']);
});
