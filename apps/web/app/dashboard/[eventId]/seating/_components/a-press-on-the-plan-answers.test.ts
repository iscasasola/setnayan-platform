/**
 * a-press-on-the-plan-answers.test.ts — EVERY PRESS ON GUESTS › SEATS ANSWERS AT ONCE, OR LOOKS LIKE IT CANNOT BE PRESSED
 * (live faults, Admin › Problems, 4 Dec 2026; the house rule "a press shows pressed and what is loading").
 *
 *   1 · RAGE_TAP "Zoom in" ×2, "Zoom out" ×1 — at the plan's closest (or farthest) zoom the sign changed nothing and drew
 *       nothing. At a limit that sign is now grey (`disabled`) and its name says why; the limit is worked out from the same
 *       clamp the zoom uses, inside `applyView` (every zoom path), and kept in state only when it changes.
 *   2 · RAGE_TAP "One seat less" ×3 — a joined set's or serpentine's seat count saved in one server round and the
 *       number stood still until it came back. The pressed count shows at once (`useOptimistic`), and the unit's − and
 *       + wait, grey and named "Saving the seats…", until the save answers.
 *   3 · DEAD_TAP "Stage — tap to select, drag to move" — before editing started, only a TABLE's first touch asked for
 *       the lock; a tap on the Stage (or any part) returned with no word. Every press now goes through `touchTakes`
 *       (ruling (3), "first touch takes the lock") — except a supplier spot in 2D, which is tapped to look at.
 *
 * Sabotage (each goes red): drop `disabled={atClosest}` from the pill (`seat-floor-zoom.tsx`) · drop `applyUnitSeatsOpt(` from `resizeUnit` ·
 * put back `if (tap.kind === 'table') touchTakes();`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

(globalThis as unknown as { React: unknown }).React = React;

const HERE = join(process.cwd(), 'app', 'dashboard', '[eventId]', 'seating', '_components');
const code = (f: string) => stripComments(readFileSync(join(HERE, f), 'utf8'));
const editor = code('seating-editor.tsx');

const zoomPill = code('seat-floor-zoom.tsx');

test('1 · at a limit the pill’s sign is grey and says why; Fit always presses', () => {
  assert.match(zoomPill, /label=\{atClosest \? 'Zoomed in all the way' : 'Zoom in'\} onClick=\{onIn\} disabled=\{atClosest\}/, 'Zoom in still presses at the closest zoom — a press that changes nothing');
  assert.match(zoomPill, /label=\{atFarthest \? 'Zoomed out all the way' : 'Zoom out'\} onClick=\{onOut\} disabled=\{atFarthest\}/, 'Zoom out still presses at the farthest zoom');
  assert.match(zoomPill, /label="Fit the room" onClick=\{onFit\} data-seat-zoom="fit"/);
});

test('1b · the studio zoom stack goes grey at the same limits', () => {
  const stack = editor.slice(editor.indexOf('const zoomStack = ('), editor.indexOf('const studioPeople ='));
  assert.match(stack, /onClick=\{\(\) => zoomAround\(1\.25\)\}\s*disabled=\{zoomAtClosest\}/);
  assert.match(stack, /onClick=\{\(\) => zoomAround\(0\.8\)\}\s*disabled=\{zoomAtFarthest\}/);
});

test('1c · the limit is set by `applyView` (every zoom path) only when it changes — never read off the ref at render', () => {
  const apply = editor.slice(editor.indexOf('const applyView = ('), editor.indexOf('const zoomAround = ('));
  assert.match(apply, /const closest = z >= zoomMaxRef\.current - ZOOM_EPS;/, 'applyView does not work out the closest limit');
  assert.match(apply, /const farthest = z <= ZOOM_MIN \+ ZOOM_EPS;/, 'applyView does not work out the farthest limit');
  assert.match(apply, /if \(closest !== zoomLimitRef\.current\.closest \|\| farthest !== zoomLimitRef\.current\.farthest\) \{\s*zoomLimitRef\.current = \{ closest, farthest \};\s*setZoomLimit\(\{ closest, farthest \}\);/, 'the limit is not set on change (a render per frame, or never)');
  // applyView writes the DOM and does not re-render: a limit read off zoomRef at render stays grey after − (Ship, #8750).
  assert.doesNotMatch(editor, /zoomAt(Closest|Farthest) = zoomRef\.current/, 'the zoom limit is read from the ref at render');
  assert.match(editor, /const zoomAtClosest = zoomLimit\.closest;/);
  assert.match(editor, /const zoomAtFarthest = zoomLimit\.farthest;/);
  assert.ok(editor.includes('atClosest={zoomAtClosest} atFarthest={zoomAtFarthest} />'), 'the editor does not hand the pill its limits');
  assert.match(editor, /const clampZoom = \(z: number\) => Math\.max\(ZOOM_MIN, Math\.min\(zoomMaxRef\.current, z\)\);/);
});

test('2 · a joined set’s seat count moves at the press, and its signs wait while it saves', () => {
  const resize = editor.slice(editor.indexOf('const resizeUnit = ('), editor.indexOf('const resizeUnitOf = ('));
  assert.match(resize, /startTransition\(async \(\) => \{\s*applyUnitSeatsOpt\(\{ key: u\.key, seats: total \}\);/, 'the count does not move until the server answers');
  const stepper = editor.slice(editor.indexOf('const unitSeatsStepper = ('), editor.indexOf('const commitRotationExact = ('));
  assert.match(stepper, /value=\{busy \? saving : u\.capacity\}/);
  assert.match(stepper, /lessDisabled=\{!canEdit \|\| busy \|\|/);
  assert.match(stepper, /moreDisabled=\{!canEdit \|\| busy\}/);
  assert.match(stepper, /'Saving the seats…'/);
  assert.match(editor, /const \[unitSeatsOpt, applyUnitSeatsOpt\] = useOptimistic\(/, 'the pressed count is not optimistic (it would never fall back on a refusal)');
});

test('3 · before editing, a tap on the Stage (or any part) asks for the lock — never nothing', () => {
  const run = editor.slice(editor.indexOf('const runTap = ('), editor.indexOf('const runTap = (') + 4000);
  assert.doesNotMatch(run, /if \(tap\.kind === 'table'\) touchTakes\(\);/, 'only a table’s first touch takes the lock again');
  // Every part's first tap asks for the lock (a 2D supplier spot is tapped to look at, so it alone does not); while the
  // lock is on its way the tap also picks what it touched (owner 8 Dec 2026, "inconsistency when tapping an element").
  assert.match(run, /if \(!canEdit\) \{\s*if \(roomOnly && tap\.kind === 'booth'\) return;[\s\S]{0,600}?const coming = lockTakeable\(\);\s*touchTakes\(\);\s*if \(!coming \|\| pickedId \|\| pickedGroupId \|\| linkFrom \|\| swapFrom\) return;\s*if \(tap\.kind === 'table'\) return selectTable\(tap\.id\);/);
});
