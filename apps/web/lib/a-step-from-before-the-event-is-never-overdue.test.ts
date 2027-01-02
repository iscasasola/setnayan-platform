/**
 * 🌱 A STEP WHOSE DAY WAS GONE BEFORE THE EVENT WAS MADE IS NEVER OVERDUE (2 Jan 2027).
 *
 * A debut in August, made on 1 January: the plan's longest steps count back to a day before the event existed, so they
 * were put on 1 January itself and read "Overdue" the next morning. Such a step says no date, is never red, and is still
 * counted as a thing to do. Any other step is overdue once its day passes, as before.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { checklistRunwayFor, dueBeforeTheEventWasMade, type ChecklistItemRow } from './checklist';
import { assemblePlanningList, planningProgress, preparationDay, taskItemsFrom } from './preparation';
import { planningStepsOf } from './planning-step';
import { taskUrgency } from './event-today';

const EVENT = { event_type: 'debut', event_date: '2027-08-31', created_at: '2027-01-01T04:00:00Z' };
const row = (id: string, offset: number | null, extra: Partial<ChecklistItemRow> = {}): ChecklistItemRow =>
  ({ item_id: id, public_id: id, event_id: 'e1', template_key: null, title: id, category: 'other', due_offset_days: offset, status: 'pending', sort_order: 1, completed_at: null, created_at: EVENT.created_at, due_date_set: null, source_href: null, ...extra }) as ChecklistItemRow;
const ROWS = [row('theme', 365), row('budget', 358), row('venue', 300), row('cake', 30), row('mine', null)];
const at = (day: string, rows = ROWS, event = EVENT) => taskItemsFrom(rows, { eventId: 'e1', event, now: new Date(`${day}T04:00:00Z`) });
const one = (day: string, id: string, rows = ROWS, event = EVENT) => at(day, rows, event).find((t) => t.taskItemId === id)!;

test('the step from before the event: no date, never red, on the day it was made and long after', () => {
  for (const day of ['2027-01-01', '2027-01-02', '2027-06-01']) {
    const theme = one(day, 'theme');
    assert.equal(theme.earlyStep, true, day);
    assert.equal(theme.daysFromNow, null);
    assert.equal(theme.dateIso, null);
    assert.equal(theme.planDateIso, null);
    assert.equal(preparationDay(theme), null);
    assert.equal(planningStepsOf([theme])[0]!.day, null);
    assert.equal(taskUrgency(theme.daysFromNow), null);
  }
});

test('a step the plan moved to a later day keeps it, and is overdue once it passes', () => {
  const budget = one('2027-01-02', 'budget');
  assert.equal(budget.earlyStep, false);
  assert.ok(budget.dateIso! > '2027-01-01');
  assert.ok(one('2027-02-01', 'budget').daysFromNow! < 0);
  assert.equal(taskUrgency(one('2027-02-01', 'budget').daysFromNow)?.word, 'Overdue');
});

test('it keeps its place in the plan, is counted as to do, and hides no real deadline', () => {
  const items = assemblePlanningList(at('2027-02-10')).items;
  assert.equal(items[0]!.taskItemId, 'theme', 'first in the plan, as before');
  const p = planningProgress(items, 9);
  assert.equal(p.open, 5);
  assert.equal(p.overdue, items.filter((i) => (i.daysFromNow ?? 0) < 0).length);
  const ids = p.next.map((n) => n.id);
  assert.deepEqual(ids, ['budget', 'venue', 'theme', 'cake', 'mine']);
  assert.equal(p.next.find((n) => n.id === 'theme')!.dueDate, null);
});

test('a day the host set is a day: it is overdue once it passes', () => {
  const rows = [row('theme', 365, { due_date_set: '2027-01-05' } as Partial<ChecklistItemRow>), ...ROWS.slice(1)];
  const theme = one('2027-01-10', 'theme', rows);
  assert.equal(theme.earlyStep, false);
  assert.equal(theme.dateIso, '2027-01-05');
  assert.ok(theme.daysFromNow! < 0);
});

test('an event made long before its day, and one whose making day is unread, read as they did', () => {
  const early = { ...EVENT, created_at: '2026-01-01T04:00:00Z' };
  assert.equal(one('2027-01-02', 'theme', ROWS, early).earlyStep, false);
  assert.ok(one('2027-01-02', 'theme', ROWS, early).daysFromNow! < 0);
  const runway = checklistRunwayFor(ROWS, EVENT.event_date, null);
  assert.equal(dueBeforeTheEventWasMade(EVENT.event_date, 365, null, runway), false);
  for (const event_type of ['wedding', 'corporate', 'birthday']) assert.equal(one('2027-01-02', 'theme', ROWS, { ...EVENT, event_type }).earlyStep, true, event_type);
});
