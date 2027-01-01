/**
 * The plan's "Today", "Tomorrow" and "in 4d" are counted on Manila's calendar. On the server's (UTC) the whole plan stood a
 * day behind from midnight to 8 AM: a task of today read "Tomorrow". The event's own timezone plays no part: a due day is a
 * bare calendar day, and the people planning read it on the app's one clock (`manilaDaysUntil`).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { daysUntilEvent, toChecklistView, type ChecklistItemRow } from './checklist';
import { manilaDaysUntil } from './manila-clock';
import { stripComments } from './strip-comments';

const task = { item_id: 'i', template_key: 'bday_theme', title: 'Set your party theme', status: 'pending', due_offset_days: 4, sort_order: 1 } as unknown as ChecklistItemRow;
/** Manila's wall clock, 2 January 2027. */
const at = (time: string) => new Date(`2027-01-02T${time}:00+08:00`);

test('at 00:30, 07:59 and 08:01 in Manila it is the same day, for the plan and the event', () => {
  for (const time of ['00:30', '07:59', '08:01', '23:59']) {
    const view = toChecklistView(task, '2027-01-06', at(time));
    assert.equal(view.dueDate, '2027-01-02');
    assert.equal(view.daysUntilDue, 0, `${time}: due today`);
    assert.equal(daysUntilEvent('2027-01-06', at(time)), 4, time);
    assert.equal(manilaDaysUntil('2027-01-06', at(time)), 4, time);
  }
  assert.equal(toChecklistView(task, '2027-01-06', new Date('2027-01-01T23:59:00+08:00')).daysUntilDue, 1, 'a minute earlier it was tomorrow');
});

test('an event whose own timezone is not Manila counts the same: the plan is never given one', () => {
  for (const file of ['checklist.ts', 'preparation.ts']) {
    const source = stripComments(readFileSync(join(__dirname, file), 'utf8'));
    assert.doesNotMatch(source, /setHours\(0/, `${file}: a midnight of the server's`);
    assert.doesNotMatch(source, /\.timezone|venueTimezone/, `${file}: a second clock`);
  }
  const plan = readFileSync(join(__dirname, 'preparation.ts'), 'utf8');
  assert.match(plan, /return manilaDaysUntil\(/);
  assert.match(plan, /daysFromNow: manilaDaysUntil\(manilaDayKey\(date\), now\)/, 'a meeting is an instant: its own Manila day');
});
