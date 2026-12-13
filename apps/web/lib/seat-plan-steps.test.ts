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
  SEAT_STOPS,
  seatStopFromLink,
  seatStopOf,
  stepMoves,
  stepThatMoves,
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

test('the plan opens on the first step not done: Room, then Tables, then People (owner 10 Dec 2026)', () => {
  assert.equal(openingStep({ roomSet: false, tables: 5 }), 'room');
  assert.equal(openingStep({ roomSet: true, tables: 0 }), 'tables');
  assert.equal(openingStep({ roomSet: true, tables: 9 }), 'people');
});

test('ONE switch: Room · Tables · People · 3D, no ticks', () => {
  assert.deepEqual(SEAT_STOPS.map((s) => s.label), ['Room', 'Tables', 'People', '3D']);
  // What is on screen: 3D wins, then the List (People); the 2D plan is never People.
  assert.equal(seatStopOf({ in3d: true, list: false, step: 'room' }), '3d');
  assert.equal(seatStopOf({ in3d: false, list: true, step: 'tables' }), 'people');
  assert.equal(seatStopOf({ in3d: false, list: false, step: 'room' }), 'room');
  assert.equal(seatStopOf({ in3d: false, list: false, step: 'people' }), 'tables', 'the 2D plan drew People');
});

test('old links land on the one switch: seat=3d → 3D, seat=list → People, the bare address → the first step not done', () => {
  const done = { roomSet: true, tables: 4 };
  assert.equal(seatStopFromLink('3d', done), '3d');
  assert.equal(seatStopFromLink('list', done), 'people');
  assert.equal(seatStopFromLink(null, done), 'people');
  assert.equal(seatStopFromLink(null, { roomSet: false, tables: 0 }), 'room');
  assert.equal(seatStopFromLink('map', { roomSet: true, tables: 0 }), 'tables', 'the Guests’ map address opens the plan');
});

test('the title names the chapter', () => {
  assert.equal(chapterLine('Reception'), 'For the Reception');
  assert.equal(chapterLine('  '), null);
  assert.equal(chapterLine(null), null);
});
