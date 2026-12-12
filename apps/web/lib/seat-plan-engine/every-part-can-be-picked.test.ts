/**
 * every-part-can-be-picked.test.ts — owner, 8 Dec 2026, on the seat-plan editor's Room step: every venue part and
 * table is easy to pick at 375 and at 1440; where parts lie on each other a second tap on the same spot picks the next
 * one under; and a part's edit bar never blocks the plan (beside it on a wide screen, a peek on a phone, and the tap
 * that picked a part never presses what rose under the finger).
 *
 *   1 · `nextPickUnder` walks the stack under the tap, top first, round to the top again; nothing picked, or what is
 *       picked not under the tap, means the tap picks the top one as a first tap does.
 *   2 · `pickStackAt` reads `data-pick` from what is under the point, top first, each key once.
 *   3 · Every press on the plan carries its pick key, a table's press is 44 px at the least at any zoom, and both the
 *       phone's tap and the computer's click go through `pickAgain`.
 *   4 · The part's bar: beside the plan atop the place list when that list is drawn, a peek elsewhere, and deaf to presses
 *       for `PART_BAR_ARM_MS` after a new pick.
 *
 * SABOTAGE (each seen RED, then restored): `nextPickUnder` returning `stack[i]` (test 1 never moves) · the table's
 * `data-press-table` span dropped (test 3) · `partBarArmed` no longer gating `pointer-events` (test 4).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NEAR_MISS_PX, nearestPick, nextPickUnder, PICK_AGAIN_PX, pickStackAt, splitPick } from './pick-under';

test('1 · a second tap on the same spot picks the next one under, round to the top again', () => {
  const stack = ['vpart:door:q2', 'vpart:standing:s1', 'cocktail:cocktail'];
  assert.equal(nextPickUnder(stack, 'vpart:door:q2'), 'vpart:standing:s1');
  assert.equal(nextPickUnder(stack, 'vpart:standing:s1'), 'cocktail:cocktail');
  assert.equal(nextPickUnder(stack, 'cocktail:cocktail'), 'vpart:door:q2', 'after the last, the top again');
  assert.equal(nextPickUnder(stack, null), null, 'nothing picked: a first tap');
  assert.equal(nextPickUnder(stack, 'table:t9'), null, 'what is picked is elsewhere: a first tap');
  assert.equal(nextPickUnder(['table:t1'], 'table:t1'), null, 'one alone: nothing under it');
  assert.ok(PICK_AGAIN_PX > 0 && PICK_AGAIN_PX <= 16, 'the same spot is a finger-tip, not a stretch of the plan');
});

test('2 · the stack under a point is read top first, each key once', () => {
  const el = (key: string | null) => ({ closest: () => (key === null ? null : { getAttribute: () => key }) });
  const doc = {
    elementsFromPoint: () =>
      [el('vpart:truss:t1'), el('vpart:truss:t1'), el(null), el('dance:dance'), el('table:a')] as unknown as Element[],
  };
  assert.deepEqual(pickStackAt(doc, 10, 10), ['vpart:truss:t1', 'dance:dance', 'table:a']);
  assert.deepEqual(splitPick('vpart:standing:s1'), { kind: 'vpart', id: 'standing:s1' }, 'a venue part keeps its own kind:id');
  assert.deepEqual(splitPick('table:abc'), { kind: 'table', id: 'abc' });
  assert.deepEqual(splitPick('stage:stage'), { kind: 'stage', id: 'stage' });
});

const root = join(__dirname, '..', '..');
const ed = readFileSync(join(root, 'app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8');
const layer = readFileSync(join(root, 'app/dashboard/[eventId]/seating/_components/venue-parts-layer.tsx'), 'utf8');

test('3 · every press carries its pick key; a table is a 44 px press; both taps go through pickAgain', () => {
  // Every venue part's press (truss, divider, tunnel, standing piece, door) names itself.
  const layerPresses = layer.match(/onPointerDown=\{onPress\(\{ kind: '(\w+)'/g) ?? [];
  const layerPicks = layer.match(/data-pick=\{`vpart:\w+:/g) ?? [];
  assert.ok(layerPresses.length >= 5);
  assert.equal(layerPicks.length, layerPresses.length, 'a venue part with no pick key cannot be reached under another');
  // Every editor press that remembers a tap (tables, the stage, the dance floor, the Foyer, booths, signs…) names itself.
  const taps = ed.match(/onTapDown\('\w+', [^)]+\)\}\n\s*data-pick=/g) ?? [];
  const allTaps = ed.match(/onPointerDown=\{[^\n]*onTapDown\('\w+', [^)]+\)\}\n/g) ?? [];
  assert.ok(allTaps.length >= 10);
  assert.equal(taps.length, allTaps.length, 'every press on the plan carries data-pick right after its handler');
  // A table's press is 44 px at the least, at any zoom.
  assert.match(ed, /const tablePressSize = \(tableScale: number\) => `calc\(44px \/ \(var\(--seat-zoom, 1\) \* \$\{tableScale\}\)\)`;/);
  assert.match(ed, /data-press-table="" [^\n]*width: `max\(100%, \$\{tablePressSize\(tableScale\)\}\)`, height: `max\(100%, \$\{tablePressSize\(tableScale\)\}\)`/);
  // The Stage and the Foyer's label, drawn on the world layer itself, are 44 px over the plan's zoom.
  assert.match(ed, /const PLAN_PRESS = 'calc\(44px \/ var\(--seat-zoom, 1\)\)';/);
  assert.match(ed, /data-pick="stage:stage"[\s\S]{0,400}style=\{\{ height: '100%', minHeight: PLAN_PRESS \}\}/);
  assert.match(ed, /data-pick="cocktail:cocktail"[\s\S]{0,1000}data-press-floor="" [^\n]*height: `max\(100%, \$\{PLAN_PRESS\}\)`/);
  // The phone's tap and the computer's click both ask for the one under.
  assert.match(ed, /const runTap = \(pressed: [^)]+\) => \{\s*\/\/[^\n]*\n\s*const under = pickAgain\(pressed\.sx, pressed\.sy, `\$\{pressed\.kind\}:\$\{pressed\.id\}`\);/);
  assert.match(ed, /const under = pickAgain\(e \? e\.clientX : d\.sx, e \? e\.clientY : d\.sy, `\$\{d\.kind\}:\$\{d\.id\}`\);/);
  assert.match(ed, /nextPickUnder\(pickStackAt\(document, x, y\)\.filter\(lets\), picked\)/, 'only what the step lets a tap pick is counted');
  // While someone is being seated (or a link / swap waits for its table) the tap means the table pressed, never the part
  // under it: otherwise the guest is silently not seated (review of #8924). Checked BEFORE the same-spot test.
  const body = ed.slice(ed.indexOf('const pickAgain = '), ed.indexOf('const runTap = '));
  const guard = body.indexOf('if (pickedId || pickedGroupId || linkFrom || swapFrom) return splitPick(key);');
  assert.ok(guard > 0, 'pickAgain keeps the pressed table while seating');
  assert.ok(guard < body.indexOf('PICK_AGAIN_PX'), 'the seating guard comes before the same-spot cycle');
});

test('4 · the picked part\'s controls never block the plan', () => {
  // Drawing #8920 (approved 9 Dec 2026): no bar over the thumb row, no card at the head of the place list — the part
  // wears ONE small menu anchored beside it on the floor, and nothing else.
  assert.doesNotMatch(ed, /partBarBeside|partBarOpen|SeatPlanPortal name="place" on=\{partBarBeside/, 'the old part bar is back');
  assert.match(ed, /const partMenu =\s*roomOnly && tapPart && selM/, 'a picked part has no small menu');
  assert.match(ed, /\{tableMenu\}\s*\{partMenu\}/, 'the small menu is not drawn on the floor');
  // (📐 F, 12 Dec 2026: in view, `planLook`, nothing floats over the thumb at all.)
  assert.match(ed, /const overThumb = (?:in3d \? null : )?(?:peopleOn \? seatBar : )?(?:planLook \? null : )?seatPop \?\? \(addBar \? <>\{seatTray\}\{addBar\}<\/> : startCard \?\? seatTray\);/, 'a pick is drawn over the thumb row again');
  // The picking tap never presses what rose under it.
  assert.match(ed, /const t = setTimeout\(\(\) => setTapArmed\(true\), PART_BAR_ARM_MS\);/);
  assert.match(ed, /unarmed=\{!tapArmed\}/);
});

test('a near miss within 22 px picks the nearest piece, the step\'s own kind first (drawing PR #8920 § 3)', () => {
  assert.equal(NEAR_MISS_PX, 22);
  const table = { key: 'table:t1', left: 100, top: 100, right: 112, bottom: 112 }; // a phone's 12 px table press
  const door = { key: 'vpart:door:q2', left: 130, top: 100, right: 134, bottom: 140 }; // a thin door strip
  const isTable = (k: string) => k.startsWith('table:');
  assert.equal(nearestPick([table, door], 106, 120, isTable), 'table:t1', '8 px under the table picks it');
  assert.equal(nearestPick([table, door], 124, 106, isTable), 'table:t1', 'the step\'s own kind wins even when a part is nearer');
  assert.equal(nearestPick([table, door], 124, 106, (k) => !isTable(k)), 'vpart:door:q2', 'in Room the part wins');
  assert.equal(nearestPick([table, door], 106, 140, isTable), null, 'beyond 22 px the floor stays a floor');
  assert.equal(nearestPick([{ key: 'x', left: 5, top: 5, right: 5, bottom: 9 }], 5, 7), null, 'a press with no size is skipped');
});

test('the editor runs a bare-floor tap through the near miss, never a press on a piece', () => {
  const ed = readFileSync(join(__dirname, '../../app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8');
  assert.match(ed, /floorTapRef\.current = pointersRef\.current\.size === 1 && !\(e\.target as Element \| null\)\?\.closest\?\.\('\[data-pick\]'\)/, 'a press on a piece is not a near miss');
  assert.match(ed, /if \(!tap && ft && e && e\.type === 'pointerup' && roomOnly && Math\.hypot\(e\.clientX - ft\.x, e\.clientY - ft\.y\) <= 8\)/);
  assert.match(ed, /return nearestPick\(boxes, x, y, /);
});

test("a first tap picks the step's own piece under the finger before another step's (drawing PR #8920 § 3)", () => {
  const ed = readFileSync(join(__dirname, '../../app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8');
  assert.match(ed, /return splitPick\(lets\(key\) \? key : pickStackAt\(document, x, y\)\.find\(lets\) \?\? key\);/, 'a table over a supplier spot steals the Room tap');
});

test('tapping empty floor lets go of the pick, never while a guest, a link or a swap waits (drawing PR #8920 § 3)', () => {
  const ed = readFileSync(join(__dirname, '../../app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8');
  assert.match(ed, /\} else if \(\(highlightId \|\| selMarker\) && !pickedId && !pickedGroupId && !linkFrom && !swapFrom\) \{\s*clearSelection\(\);/, 'a tap on the empty floor keeps the menu up');
});
