/**
 * 🃏 THE TOUR CARD NEVER SHIFTS THE PAGE (26 Dec 2026).
 *
 * /pricing measured a cumulative layout shift of 0.55 on the live site, every time its first-visit tour played. The
 * thing that moved was the tour's own card: placed by `top`, it was re-placed on every frame of the scroll that brings
 * its target into view, then jumped 516 px to the other side of the ring when the scroll ended.
 *
 * Properties:
 *   1 · `settleStep`: a moving target keeps the card waiting; one that stands still, or never stops, does not;
 *   2 · the engine shows the card only once settled, and places it by `transform` (a `transform` is never a shift);
 *   3 · the pop starts from the card's own place, not from the screen's corner.
 * The real card in a real browser: `tests/e2e/the-spotlight-ring-wraps-its-target.spec.ts`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { settleStep, SETTLE_MAX_MS, SETTLE_STILL_MS } from './spotlight-geometry';

const src = () => readFileSync(join(__dirname, '../app/_components/spotlight-tour.tsx'), 'utf8');

test('1 · the card waits while the target moves, and comes once it has stopped', () => {
  const start = { top: 900, since: 0, start: 0 };
  assert.deepEqual(settleStep(start, 900, 16), start, 'the scroll has not begun moving yet: still waiting');
  const moved = settleStep(start, 700, 200);
  assert.deepEqual(moved, { top: 700, since: 200, start: 0 }, 'it moved: the still time starts again');
  assert.notEqual(settleStep(moved!, 700.4, 200 + SETTLE_STILL_MS - 1), null);
  assert.equal(settleStep(moved!, 700.4, 200 + SETTLE_STILL_MS), null, 'it stood still: the card may come');
  assert.equal(settleStep(moved!, 100, SETTLE_MAX_MS), null, 'a target that never stops is lit anyway');
});

test('2 · the engine waits for the scroll, and places the card by transform', () => {
  const s = src();
  assert.match(s, /settling\.current && settleStep\(settling\.current, rectOf\(el\)\.top, Date\.now\(\)\);\s*if \(!settling\.current\) setLitFor\(iRef\.current\)/);
  assert.match(s, /transform: 'translate\(var\(--sn-spot-x\), var\(--sn-spot-y\)\)'/);
  assert.doesNotMatch(s, /(top|left): tipAt\./, 'the card is placed by top/left again: every re-place is a layout shift');
});

test('3 · the pop starts where the card stands', () => {
  assert.match(src(), /@keyframes sn-spot-pop\{from\{opacity:0;transform:translate\(var\(--sn-spot-x,0px\),var\(--sn-spot-y,0px\)\) translateY\(10px\) scale\(\.94\)\}\}/);
});
