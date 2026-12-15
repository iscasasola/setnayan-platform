/**
 * Live (Admin › Problems, Dec 2026): "Table N — drag to move … tap did nothing" on the Guests Plan, 18 times. A picked
 * table answers a press with a drag, and the drag began after 4 px — for a finger too. A thumb's ordinary tap wobbles
 * more than that, so the tap moved the table a hair instead of letting it go. A finger's drag now begins where its tap
 * ends (8 px, the slop a table tap already has); a mouse keeps 4 px.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '../strip-comments';
import { PLAN_TAP_SLOP_PX, pressIsDrag } from './pick-under';

test("a finger's wobble inside the tap's slop is not a drag", () => {
  assert.equal(pressIsDrag(5, 0, 'touch'), false);
  assert.equal(pressIsDrag(6, 5, 'touch'), false); // 7.8 px
  assert.equal(pressIsDrag(PLAN_TAP_SLOP_PX, 0, 'touch'), false);
  assert.equal(pressIsDrag(0, 6, 'pen'), false);
});

test("a finger's real drag still moves the table", () => {
  assert.equal(pressIsDrag(PLAN_TAP_SLOP_PX + 1, 0, 'touch'), true);
  assert.equal(pressIsDrag(20, 20, 'touch'), true);
});

test('a mouse keeps its 4 px', () => {
  assert.equal(pressIsDrag(3, 0, 'mouse'), false);
  assert.equal(pressIsDrag(4, 0, 'mouse'), true);
});

test("the plan's slop is the one a table tap already has, and the drag reads it", () => {
  const ed = stripComments(readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8'));
  assert.match(ed, /if \(tap && e && Math\.hypot\(e\.clientX - tap\.sx, e\.clientY - tap\.sy\) <= 8\) runTap\(tap\)/);
  assert.equal(PLAN_TAP_SLOP_PX, 8);
  assert.match(ed, /if \(!d\.moved && !pressIsDrag\(e\.clientX - d\.sx, e\.clientY - d\.sy, e\.pointerType\)\) return;/, 'a drag starts on any 4 px again');
  assert.doesNotMatch(ed, /if \(!d\.moved && Math\.hypot\(e\.clientX - d\.sx, e\.clientY - d\.sy\) < 4\) return;/);
});
