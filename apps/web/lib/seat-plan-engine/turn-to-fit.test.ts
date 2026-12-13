/**
 * 🔄 A DRAGGED TABLE TURNS ITSELF TO FIT — owner, 6 Dec 2026: *"when a long,serpentine or any table is being drag, it
 * should be able to auto rotate to fit in spaces"*.
 *
 * What fails here if somebody breaks it:
 *   · a table that fits at the angle it was picked up at is turned anyway;
 *   · a long table dragged into a gap that only takes it turned is refused instead of turned;
 *   · the turn is not the smallest one that fits;
 *   · a turn already shown flips to the other side while it still fits;
 *   · a round or sweetheart table turns.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPlacement, type OracleZone, type WorldPose } from '../seating';
import { turnSteps, turnToFit, turnsToFit } from './turn-to-fit';

// A corridor 220 px wide between two walls of no-go floor. The banquet is 268 × 186 px: it fits only turned.
const corridor: OracleZone[] = [
  { id: 'left', x: -110 - 500, y: 0, w: 1000, h: 4000 },
  { id: 'right', x: 110 + 500, y: 0, w: 1000, h: 4000 },
];
const banquet = (rot: number): WorldPose => ({
  tableId: 'b',
  linkGroupId: null,
  shape: 'long_banquet',
  capacity: 10,
  x: 0,
  y: 0,
  rot,
  scale: 1,
});
const fitsIn = (zones: OracleZone[]) => (deg: number) =>
  checkPlacement(banquet(deg), { others: [], zones }, { gapPx: 0 }).valid;

test('a table that fits as it is keeps its angle', () => {
  assert.equal(turnToFit(30, () => true), 30);
  assert.equal(turnToFit(0, fitsIn([])), 0);
});

test('a long table dragged into a gap that only takes it turned is turned, not refused', () => {
  const fits = fitsIn(corridor);
  assert.equal(fits(0), false, 'lengthwise it does not fit the corridor');
  const deg = turnToFit(0, fits);
  assert.ok(deg !== null, 'a turn that fits is found');
  assert.ok(fits(deg!), 'the angle returned fits');
  assert.ok(deg === 90 || deg === 270, `turned square to the corridor, got ${deg}`);
});

test('the turn is the smallest that fits, either way', () => {
  assert.equal(turnToFit(0, (d) => d === 45 || d === 300), 45, '+45 beats −60');
  assert.equal(turnToFit(0, (d) => d === 60 || d === 330), 330, '−30 beats +60');
  assert.equal(turnToFit(0, (d) => d === 45 || d === 315), 45, '+45 is tried before −45');
  assert.equal(turnToFit(350, (d) => d === 20), 20, 'it wraps past 360');
  assert.deepEqual(turnSteps().slice(0, 5), [0, 15, -15, 30, -30]);
  assert.equal(turnSteps().at(-1), 180);
});

test('a turn already shown is kept while it still fits — no flip-flop', () => {
  const fits = (d: number) => d === 15 || d === 345;
  assert.equal(turnToFit(0, fits), 15);
  assert.equal(turnToFit(0, fits, 345), 345, 'held at −15 even though +15 also fits');
  assert.equal(turnToFit(0, (d) => d === 15, 345), 15, 'a held turn that no longer fits gives way');
});

test('nothing fits → null (the drop is refused as before)', () => {
  assert.equal(turnToFit(0, () => false), null);
});

test('round and sweetheart tables never turn; long, family head, serpentine and square do', () => {
  assert.equal(turnsToFit('round'), false);
  assert.equal(turnsToFit('sweetheart'), false);
  for (const s of ['long_banquet', 'family_head', 'serpentine', 'square'] as const) assert.equal(turnsToFit(s), true, s);
});
