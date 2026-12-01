/**
 * home-now-never-repeats-below.test.ts — 🎴 THE EVENT CARD'S NOW, AND THE ONE TO DO UNDER IT (owner-approved Home
 * redraw 2026-11-02, round 3 — `prototypes/home_controller_2026-11-02/`, DECISION_LOG "HOME CONTROLLER REDRAW APPROVED
 * (round 3)": *"one To do, Now no-repeat"*).
 *
 * Properties, EXECUTED on the control row's own fixture through the real first screen:
 *   1 · Now rides the event card with ONE verb — the late payment's Pay opens THAT payment — and the Budget card leaves
 *       that payment out (the next one leads);
 *   2 · an overdue task in Now is ticked in place (Planning Stage's own write), and the To do list leaves it out;
 *   3 · the To do list is the plan's three soonest rows, each with Planning Stage's tick, closed by the plan's state —
 *       and the Countdown / To do widgets are gone from the grid (one place per thing).
 *
 * RE-AIMED 1 Dec 2026 (owner, *"Approve it"* on the simpler event dashboard — drawing
 * `prototypes/event_dashboard_simpler_2026-12-01/` T1: "the Now strip's item becomes the list's first row. It is
 * already never repeated below, so it moves rather than doubles"). The property — EACH THING ONCE — is held on the new
 * shape: the late payment and the overdue task are rows of the one list (Pay opens THAT payment; the task is ticked in
 * place by Planning Stage's tick), each drawn exactly once on Today, with no strip and no Budget card to repeat them.
 * `homeToday` / `homeNowAction` still answer for the tiles (the Budget card leaves the Now item out where mounted).
 *
 * Sabotage (2026-11-02, each reverted, each red): `budgetTile` without the `holds.pay` filter (1) · `HomeTodoList`
 * without `holds` (2) · `checklistTile` back in `homeControlTiles` (3) · Now's tick posting `tick-step` for a task (2).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { fixtureControl, fixturePays } from '@/lib/home-control-fixture';
import { homeControlTiles, homeNowAction, homeToday, homeWaiting, type HomeControlInput } from './_components/home-control-faces';
import { drawHome, loadHome, slice } from './home-render.harness';

test.before(loadHome);
const HERE = dirname(fileURLToPath(import.meta.url));
const src = (rel: string) => stripComments(readFileSync(join(HERE, ...rel.split('/')), 'utf8'));
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

const TASK = { id: 'late-1', title: 'Book the church', dueDate: '2026-01-10', daysUntilDue: -20, tick: { kind: 'task' as const, id: 'row-late-1' } };
/** Nothing waits but an overdue task: no late payment, no quote to answer, no access ask, no setup step. */
function taskOnly(): HomeControlInput {
  const c = fixtureControl('e1');
  const cl = c.checklist && c.checklist !== 'unread' ? c.checklist : null;
  return {
    ...c,
    next: { kind: 'plan', title: 'You are on track', body: '', action: '' },
    budget: { paidPhp: 1, owingPhp: 1, pays: fixturePays().filter((p) => p.state !== 'overdue') },
    suppliers: { booked: 2, of: 6, toDecide: [], replied: 0 },
    asks: 0,
    checklist: cl ? { ...cl, next: [TASK, ...cl.next] } : null,
  };
}

test('1 · the late payment is a row — its Pay opens THAT payment — and it is said once on Today', () => {
  const c = fixtureControl('e1');
  const html = drawHome({ control: c });
  assert.equal((html.match(/data-event-today-row="pay:li-1"/g) ?? []).length, 1, 'the late payment is not ONE row of the list');
  const row = slice(html, 'data-event-today-row="pay:li-1"', ['data-event-today-row="']);
  assert.match(text(row), /Pay Lumière Catering[\s\S]*Overdue · ₱8,000 · 3 days late/, 'the row does not name the late payment with its level');
  assert.ok(row.includes('href="/dashboard/e1/budget?pay=li-1"'), 'the row’s Pay does not open that payment');
  assert.equal((text(html).match(/₱8,000/g) ?? []).length, 1, 'the ₱8,000 is said twice on Today');
  assert.equal((html.match(/data-home-today=|data-home-pay=/g) ?? []).length, 0, 'a strip or a Budget card is back to repeat it');
  // Where the Budget card is mounted, it still leaves the Now item out (the tiles ask `homeToday`).
  const budget = homeControlTiles(c).tiles.find((t) => t.key === 'budget')!;
  assert.deepEqual(budget.faces.filter((f) => f.id.startsWith('pay-')).map((f) => f.id), ['pay-li-2', 'pay-li-3', 'pay-li-4'], 'the Budget card repeats the payment Now holds');
});

test('2 · an overdue task is a row — ticked in place — said once', () => {
  const c = taskOnly();
  const t = homeToday(c.next, c.guests, homeWaiting(c));
  assert.equal(t.holds?.task, 'late-1', 'premise: the overdue task is the first thing waiting');
  const act = homeNowAction(t, c);
  assert.deepEqual(act?.tick, { kind: 'task', id: 'row-late-1', title: 'Book the church' }, 'the task’s own row is not the one ticked');
  const html = drawHome({ control: c });
  const todo = slice(html, 'data-home-todo=""', ['data-home-control="board"']);
  assert.equal((text(html).match(/Book the church/g) ?? []).length, 1, 'the overdue task is said twice on Today');
  assert.match(todo, /data-home-todo-row="late-1"/, 'the overdue task is not a row of the list');
  assert.match(slice(todo, 'data-home-todo-row="late-1"', ['data-event-today-row="']), /data-event-today-tick="red"/, 'the overdue task is not ticked in place on a red row');
  assert.equal((todo.match(/data-home-todo-row=/g) ?? []).length, 3, 'the list does not show the plan’s three soonest');
  // The tick on the row is Planning Stage's own write (the strip's Done is gone with the strip).
  const list = src('_components/event-today-list.tsx');
  assert.match(list, /<PlanningTick eventId=\{g\.eventId\} kind=\{tick\.kind\} id=\{tick\.id\}/, 'the row is not ticked by Planning Stage’s own tick');
});

test('3 · ONE list under the card — the plan’s three soonest, each with the plan’s tick, then the plan’s state — and no To do or Countdown widget', () => {
  const html = drawHome();
  const cover = html.indexOf('data-home-cover');
  const todoAt = html.indexOf('data-home-todo=""');
  assert.ok(todoAt > cover, 'the To do list is not under the card');
  assert.equal((html.match(/data-home-control=/g) ?? []).length, 0, 'a widget is back under the list');
  const todo = slice(html, 'data-home-todo=""', ['data-home-control="board"']);
  assert.equal((todo.match(/data-home-todo-row=/g) ?? []).length, 3, 'the To do list is not three rows');
  assert.match(text(todo), /62% of the plan done · All 1 this week/, 'the closing line is not the plan’s state');
  // RE-AIMED 20 Nov 2026 (Event Today, Focus shape): the three task rows are rows of the one list now
  // (`event-today-list.tsx`) — still ticked by Planning Stage's own tick.
  const list = src('_components/event-today-list.tsx');
  assert.match(list, /<PlanningTick eventId=\{g\.eventId\} kind=\{tick\.kind\} id=\{tick\.id\}/, 'the rows are not ticked by Planning Stage’s own tick');
  const keys = homeControlTiles(fixtureControl('e1')).tiles.map((t) => t.key);
  assert.ok(!keys.includes('plan'), 'a To do widget is back — the plan would be in two places');
  assert.ok(!keys.includes('count'), 'a Countdown widget is back — the card already carries it');
  assert.equal((html.match(/data-home-card-countdown=/g) ?? []).length, 1, 'the card does not carry the countdown exactly once');
});
