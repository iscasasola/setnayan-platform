/**
 * 🔀 THE EDIT ROW SAYS "2D" BESIDE GRID (owner, 17 Dec 2026: *"why is the 2d drop down is gone when I press 2D"*).
 *
 * The plan opens on the Grid; a touch there takes Edit. The Grid's "‹ 2D" then lands on the 2D plan in Edit, where the
 * view's 2D · 3D · Grid picker steps away and the edit row stands in its place — and that row read Room · Tables · Grid,
 * with no "2D" anywhere, so the switch looked gone.
 *
 *   1. Beside Grid, Tables is "2D" on a phone and "2D Tables" from `sm` up (always "2D Tables" read aloud): the
 *      picker's own words (2D | Grid) are in the row the owner lands on, and the row is no wider on a phone than it was.
 *   2. 3D stays the view's alone (3D never edits), and the row stays three choices (the house limit on a phone).
 *   3. The row is drawn whenever the plan is in Edit — the Grid showing or not — and the lock is not asked for by it.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from './strip-comments';
import { SeatPlanSteps } from '../app/dashboard/[eventId]/seating/_components/seat-plan-steps';
import { SEAT_3D_LOOK_ONLY, SEAT_EDIT_2D_LABEL, SEAT_EDIT_STOPS } from './seat-plan-steps';

(globalThis as { React?: unknown }).React = React;
const SEATING = join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'dashboard', '[eventId]', 'seating', '_components');
const read = (f: string) => stripComments(readFileSync(join(SEATING, f), 'utf8'));
const ED = read('seating-editor.tsx');
const STEPS = read('seat-plan-steps.tsx');
const GRID = read('seat-room-grid.tsx');

const row = (stop: 'room' | 'tables', grid: { on: boolean; onPick: () => void } | null) =>
  renderToStaticMarkup(React.createElement(SeatPlanSteps, { stop, onStop: () => {}, grid }));
/** Each choice as drawn: its words (tags dropped), `*` when picked, and what a phone hides (`hidden sm:inline`) in [ ]. */
const words = (html: string) =>
  [...html.matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>([\s\S]*?)<\/button>/g)].map(
    (m) => `${m[2]!.replace(/<span class="hidden sm:inline">([^<]*)<\/span>/g, '[$1]').replace(/<[^>]+>/g, '')}${m[1] === 'true' ? '*' : ''}`,
  );

test('1 · after the Grid’s "‹ 2D", the edit row shows 2D picked, with Grid beside it', () => {
  assert.equal(SEAT_EDIT_2D_LABEL, '2D Tables');
  // Back from the Grid (the editor's `onClose` → `setGridOn(false)`): Edit, on Tables, the grid not showing.
  assert.deepEqual(words(row('tables', { on: false, onPick: () => {} })), ['Room', '2D[ Tables]*', 'Grid']);
  // In the Grid: the same row, Grid picked — the same two words the Grid's own "‹ 2D" uses.
  assert.deepEqual(words(row('tables', { on: true, onPick: () => {} })), ['Room', '2D[ Tables]', 'Grid*']);
  assert.match(GRID, /aria-label="Back to 2D"/);
  // A screen reader hears the same word.
  assert.match(row('tables', { on: false, onPick: () => {} }), /aria-label="2D Tables"/);
  // A plan with no grid (the venue's) has no switch to name: plain Tables, and the steps' own words are untouched.
  assert.deepEqual(words(row('tables', null)), ['Room', 'Tables*']);
  assert.deepEqual(SEAT_EDIT_STOPS.map((s) => s.label), ['Room', 'Tables']);
});

test('2 · three choices, and 3D is not one of them: 3D never edits', () => {
  const html = row('tables', { on: false, onPick: () => {} });
  assert.equal(words(html).length, 3, 'the edit row grew past the three a phone holds');
  assert.doesNotMatch(html, /3D/, 'Edit offers 3D');
  assert.match(SEAT_3D_LOOK_ONLY, /3D is for looking/);
  assert.match(STEPS, /grid && s\.key === 'tables'\s*\? \{[\s\S]*?ariaLabel: SEAT_EDIT_2D_LABEL,/);
});

test('3 · the row stands in Edit whether the Grid shows or not, and takes no lock', () => {
  const a = ED.indexOf('const stepsStrip = stepsOn ? (');
  const b = ED.indexOf('const noSeatYet', a);
  assert.ok(a > 0 && b > a);
  const strip = ED.slice(a, b);
  // People, then the view's row, else Edit's — nothing there reads the grid to hide the row.
  assert.match(strip, /\{peopleOn \? \([\s\S]*?\) : lookRow \? \([\s\S]*?\) : \(\s*<SeatPlanSteps/);
  assert.match(ED, /const lookRow = planLook \|\| in3d;/);
  // Only the 2D tools row steps away under the Grid, and comes back with the 2D plan.
  assert.equal(strip.match(/gridShown/g)?.length, 2, 'something new in the row is keyed on the grid');
  assert.match(strip, /data-seat-tools-top="" className=\{`\$\{gridShown \? 'hidden' : 'flex'\}/);
  // "‹ 2D" only puts the grid away: Edit and its lock stay as they were.
  assert.match(ED, /onClose=\{\(\) => setGridOn\(false\)\}/);
  const use = strip.slice(strip.indexOf('<SeatPlanSteps'));
  assert.doesNotMatch(use.slice(0, use.indexOf('trailing=')), /lock\.|acquire|release|setPlanLook/);
});
