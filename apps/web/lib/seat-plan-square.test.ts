import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clampSeatsOfType, maxSeatsOfType, planSquareResize, squareCounter } from './seat-plan-square';
import { squareSideCounts, tableGeometry } from './seat-plan-engine/geometry';

test('a square seats 4–12; other styles keep their catalog count', () => {
  assert.equal(maxSeatsOfType('square'), 12);
  assert.equal(maxSeatsOfType('sweetheart_2'), 2);
  assert.equal(clampSeatsOfType('square', 2), 4);
  assert.equal(clampSeatsOfType('square', 40), 12);
});

test('chairs spread on four sides, extras top then bottom', () => {
  assert.deepEqual(squareSideCounts(4), [1, 1, 1, 1]);
  assert.deepEqual(squareSideCounts(6), [2, 1, 2, 1]);
  assert.deepEqual(squareSideCounts(12), [3, 3, 3, 3]);
  for (let n = 4; n <= 12; n++) {
    assert.equal(squareSideCounts(n).reduce((a, b) => a + b, 0), n);
    assert.equal(tableGeometry('square', n).seats.length, n);
  }
});

test('going smaller moves a guest to a chair that stays, never drops them', () => {
  const plan = planSquareResize(
    [
      { guest_id: 'a', seat_number: 0 },
      { guest_id: 'b', seat_number: 9 },
    ],
    8,
  );
  assert.deepEqual(plan.moves, [{ guest_id: 'b', seat: 1 }]);
  assert.deepEqual(plan.unseat, []);
  assert.equal(plan.refusedLocked, false);
});

test('a locked guest is never moved', () => {
  const plan = planSquareResize([{ guest_id: 'b', seat_number: 9, locked: true }], 8);
  assert.equal(plan.refusedLocked, true);
});

test('only a true surplus is unseated', () => {
  const here = Array.from({ length: 6 }, (_, i) => ({ guest_id: `g${i}`, seat_number: i }));
  const plan = planSquareResize(here, 4);
  assert.deepEqual(plan.unseat, ['g4', 'g5']);
});

test('the counter: − grey at 4 or when full, + grey at 12', () => {
  assert.equal(squareCounter(4, 0).less, null);
  assert.equal(squareCounter(8, 8).less, null);
  assert.equal(squareCounter(8, 8).lessLabel, 'Every seat is taken');
  assert.equal(squareCounter(8, 3).less, 7);
  assert.equal(squareCounter(12, 0).more, null);
  assert.equal(squareCounter(8, 0).more, 9);
});

test('the editor and the server read the one rule', () => {
  const ed = readFileSync(new URL('../app/dashboard/[eventId]/seating/_components/seating-editor.tsx', import.meta.url), 'utf8');
  assert.match(ed, /t\.table_type === 'square'\) \{\s*\n\s*\/\/[^\n]*\n?\s*const q = squareCounter|const q = squareCounter/);
  assert.match(ed, /fd\.set\('capacity', String\(seats\)\)/);
  assert.match(ed, /maxSeats = venue \? PLAN_MAX_CHAIRS : maxSeatsOfType\(tableType\)/);
  const act = readFileSync(new URL('../app/dashboard/[eventId]/seating/actions.ts', import.meta.url), 'utf8');
  assert.match(act, /const typeSeats = maxSeatsOfType\(type\)/);
  assert.match(act, /planSquareResize\(here, newCapacity\)/);
});
