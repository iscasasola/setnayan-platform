/**
 * 🪜 THE SEAT PLAN IN THREE STEPS: each step moves only its own kind; a wrong-step press is refused and says where
 * to go. Owner 2 Dec 2026, drawing `prototypes/seat_plan_simple_2026-12-02`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SEAT_STEPS,
  chapterLine,
  openingStep,
  stepDone,
  stepMoves,
  stepThatMoves,
  viewsFor,
  wrongStepWords,
} from './seat-plan-steps';

test('three steps, in order: Room · Tables · People', () => {
  assert.deepEqual(SEAT_STEPS.map((s) => `${s.n} ${s.label}`), ['1 Room', '2 Tables', '3 People']);
});

test('parts move only in Room, tables only in Tables, nothing moves in People', () => {
  assert.equal(stepThatMoves('part'), 'room');
  assert.equal(stepThatMoves('table'), 'tables');
  assert.ok(stepMoves('room', 'part'));
  assert.ok(!stepMoves('room', 'table'));
  assert.ok(stepMoves('tables', 'table'));
  assert.ok(!stepMoves('tables', 'part'));
  assert.ok(!stepMoves('people', 'table'));
  assert.ok(!stepMoves('people', 'part'));
});

test('a wrong-step press is refused with where to go and a button', () => {
  assert.deepEqual(wrongStepWords('room', 'table'), { text: 'Tables move in step 2 · Tables.', go: 'tables', button: 'Go to Tables' });
  assert.deepEqual(wrongStepWords('tables', 'part'), { text: 'Parts of the room move in step 1 · Room.', go: 'room', button: 'Go to Room' });
  assert.equal(wrongStepWords('tables', 'table'), null);
  assert.equal(wrongStepWords('room', 'part'), null);
  assert.equal(wrongStepWords('people', 'table'), null, 'in People a table press opens the table');
});

test('the plan opens on Room until the room has a size, then on Tables', () => {
  assert.equal(openingStep({ roomSet: false, tables: 5 }), 'room');
  assert.equal(openingStep({ roomSet: true, tables: 0 }), 'tables');
  assert.equal(openingStep({ roomSet: true, tables: 9 }), 'tables');
});

test('a step is done by its own fact', () => {
  const f = { roomSet: true, tables: 3, toSeat: 4 };
  assert.ok(stepDone('room', f));
  assert.ok(stepDone('tables', f));
  assert.ok(!stepDone('people', f));
  assert.ok(stepDone('people', { ...f, toSeat: 0 }));
  assert.ok(!stepDone('people', { roomSet: true, tables: 0, toSeat: 0 }), 'no tables is never "everyone seated"');
});

test('List shows only in People; 3D only when the room can be drawn', () => {
  assert.deepEqual(viewsFor('room', true), ['2d', '3d']);
  assert.deepEqual(viewsFor('tables', false), ['2d']);
  assert.deepEqual(viewsFor('people', true), ['list', '2d', '3d']);
});

test('the title names the chapter', () => {
  assert.equal(chapterLine('Reception'), 'For the Reception');
  assert.equal(chapterLine('  '), null);
  assert.equal(chapterLine(null), null);
});
