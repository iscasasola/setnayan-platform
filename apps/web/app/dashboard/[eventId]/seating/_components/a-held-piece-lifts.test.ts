/**
 * ✋ A HELD PIECE LIFTS (owner, on his phone, 8 Dec 2026: *"I have a hard time moving an element. long press to lift the
 * element?"* · *"some inconsistency when tapping an element"* · *"we want it light and responsive"*).
 *
 * On a phone an unpicked table or room part took two presses to move: a tap to pick it, then a drag. Now:
 *   1 · held still for the house's ONE hold (`LIFT_HOLD_MS` = `HOLD_MS`, 350 ms) it is picked AND lifted in one press;
 *       a finger that travels first is still a pan, a second finger a pinch, a quick lift a tap;
 *   2 · it lifts only where its own press would drag it once picked: 2D, editing, its step (or an open foyer), nothing
 *       waiting for a table, one finger down;
 *   3 · every drag, pressed or held, starts in ONE place (`beginDrag`), so the hold cannot drift from the press;
 *   4 · the tap that starts editing picks what it touched too (it used to only ask for the lock).
 * Walked in the dev lab (Guests › Seats › 2D, Tables step, 390 px touch): held 450 ms then moved, the table moved
 * 81 × 40 px against its neighbour; pressed 30 ms then moved, 0 × 0 (a pan). On origin/main the 450 ms hold panned.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LIFT_HOLD_MS } from '@/lib/lift';
import { HOLD_MS } from '@/lib/motion-table';

const ED = readFileSync(join(__dirname, 'seating-editor.tsx'), 'utf8');
const between = (from: string, to: string) => {
  const a = ED.indexOf(from);
  const b = ED.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, `${from} … ${to} not found`);
  return ED.slice(a, b);
};

test('1 · a held press lifts after the house’s one hold; a travel, a second finger or a quick lift does not', () => {
  assert.equal(LIFT_HOLD_MS, HOLD_MS);
  assert.equal(LIFT_HOLD_MS, 350);
  assert.match(ED, /import \{ LIFT_HOLD_MS \} from '@\/lib\/lift';/);
  const down = between('const onTapDown =', 'const holdRef = ');
  assert.match(down, /if \(press === 'tap' && canEdit\) \{\s*holdRef\.current = setTimeout\(\(\) => \{\s*holdRef\.current = null;\s*if \(tapRef\.current === tap\) liftRef\.current\(tap\);\s*\}, LIFT_HOLD_MS\);/);
  // Whatever ends the tap ends the hold: the timer lifts only the press that is still this one.
  const move = between('const onCanvasPointerMove = ', '// Live presence');
  assert.match(move, /if \(tp && \(pointersRef\.current\.size > 1 \|\| Math\.hypot\(e\.clientX - tp\.sx, e\.clientY - tp\.sy\) > 8\)\) tapRef\.current = null;/);
  const up = between('const onCanvasPointerUp = ', 'const ft = floorTapRef.current;');
  assert.match(up, /tapRef\.current = null;/);
  assert.match(ED, /useEffect\(\(\) => dropHold, \[\]\);/, 'a hold outlives the editor');
  assert.match(ED, /liftRef\.current = \(tap\) => liftHeld\(tap\);/, 'the hold reads a stale render');
});

test('2 · it lifts only where the piece’s own press would drag it once picked', () => {
  const lift = between('const liftHeld = ', 'const ZOOM_MIN = ');
  assert.match(lift, /if \(!roomOnly \|\| !canEdit \|\| pickedId \|\| pickedGroupId \|\| linkFrom \|\| swapFrom\) return;/);
  assert.match(lift, /if \(pointersRef\.current\.size !== 1 \|\| dragRef\.current\) return;/);
  assert.match(lift, /if \(kind === 'table'\) \{\s*if \(stepsOn && seatStep !== 'tables'\) return;\s*setSelMarker\(null\);\s*setHighlightId\(tap\.id\);/);
  assert.match(lift, /if \(stepsOn && seatStep !== 'room' && !foyerHolds\(kind, markerId\)\) return;\s*if \(kind === 'cocktail' && roomsLocked\) return;\s*setHighlightId\(null\);\s*setSelMarker\(\{ kind, id: markerId \}\);/);
  // Picked (so its bar is there when it lands), the pan stopped, then the one drag start.
  assert.match(lift, /panStartRef\.current = null;[\s\S]*beginDrag\(tap\.kind, tap\.id, tap\.sx, tap\.sy\);\s*\};/);
});

test('3 · every drag starts in one place', () => {
  assert.equal(ED.match(/dragRef\.current = \{ kind/g)?.length, 1, 'a second drag start');
  assert.match(between('const beginDrag = ', 'const liftHeld = '), /dragRef\.current = \{ kind, id, sx, sy, moved: false \};/);
  assert.match(between('const onHubPointerDown = ', 'const onMarkerPointerDown ='), /beginDrag\('table', t\.table_id, e\.clientX, e\.clientY\);/);
  assert.match(between('const onMarkerPointerDown =', 'const onBoothPointerDown = '), /beginDrag\(kind, kind, e\.clientX, e\.clientY\);/);
  assert.match(between('const onBoothPointerDown = ', 'const onSignPointerDown = '), /beginDrag\('booth', boothId, e\.clientX, e\.clientY\);/);
  assert.match(between('const onSignPointerDown = ', 'const beginDrag = '), /beginDrag\('sign', signId, e\.clientX, e\.clientY\);/);
  assert.match(between('const onVpartPress = ', 'const tunnelGrabRef = '), /beginDrag\('vpart', key, e\.clientX, e\.clientY\);/);
});

test('4 · the tap that starts editing picks what it touched while the lock is on its way', () => {
  const run = between('const runTap = ', 'const onHubPointerDown = ');
  assert.match(run, /const coming = lockTakeable\(\);\s*touchTakes\(\);\s*if \(!coming \|\| pickedId \|\| pickedGroupId \|\| linkFrom \|\| swapFrom\) return;/);
  assert.match(ED, /const lockTakeable = \(\): boolean =>\s*stepsOn && \(lock\.status === 'idle'/);
});
