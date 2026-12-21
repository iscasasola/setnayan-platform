/**
 * 🟫 THE ROOM GRID OPENS FROM EDIT, PINCHES, AND FITS WITH WHOLE NAMES (follow-up to #9122, 15 Dec 2026 — the owner, on
 * their own spreadsheet seat plan: *"this seatplan maker … feels a lot easier"*: the grid is the easy way to MAKE the
 * plan, so it must be reachable while editing, zoom under two fingers on a phone, and read on a computer).
 *
 *   1. Edit › Grid: the edit row's choice is Room · 2D Tables · Grid (17 Dec: Tables says "2D" beside Grid; the view's 2D | 3D | Grid toggle is gone in Edit).
 *      The lock is Edit's own — the grid still writes nothing but `planSeatAct`.
 *   2. Two fingers pinch the room; one finger pans it. A second finger puts a held name down; a lifted name is not pinched.
 *   3. Fit on a computer keeps names whole (never under `GRID_ZOOM_READABLE`) and scrolls the rest.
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
import { GRID_CELL_H, GRID_CELL_W, GRID_ZOOM_MAX, GRID_ZOOM_MIN, GRID_ZOOM_READABLE, gridFitZoom, gridPinch } from './seat-plan-engine/seat-grid';

(globalThis as { React?: unknown }).React = React;
const SEATING = join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'dashboard', '[eventId]', 'seating', '_components');
const read = (f: string) => stripComments(readFileSync(join(SEATING, f), 'utf8'));
const GRID = read('seat-room-grid.tsx');
const ED = read('seating-editor.tsx');
const OPEN = read('seat-open-table.tsx');
const between = (src: string, from: string, to: string) => {
  const a = src.indexOf(from);
  assert.ok(a >= 0, `missing: ${from}`);
  const b = src.indexOf(to, a + from.length);
  assert.ok(b > a, `missing after it: ${to}`);
  return src.slice(a, b);
};

test('1 · Edit › Grid: the edit row offers the grid, and Room or Tables puts it away', () => {
  const row = (grid: { on: boolean; onPick: () => void } | null) => renderToStaticMarkup(React.createElement(SeatPlanSteps, { stop: 'tables', onStop: () => {}, grid }));
  const words = (html: string) => [...html.matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => `${m[2]!.replace(/<[^>]+>/g, '')}${m[1] === 'true' ? '*' : ''}`);
  assert.deepEqual(words(row({ on: false, onPick: () => {} })), ['Room', '2D Tables*', 'Grid'], 'the edit row has no Grid');
  assert.deepEqual(words(row({ on: true, onPick: () => {} })), ['Room', '2D Tables', 'Grid*'], 'the grid showing is not the picked choice');
  assert.deepEqual(words(row(null)), ['Room', 'Tables*'], 'a plan with no grid (the venue’s) grew one');
  // The editor: Grid opens on Tables (the step seats are made in); Room or Tables closes it.
  const use = between(ED, '<SeatPlanSteps', '/>');
  assert.match(use, /on: gridShown,/);
  assert.match(use, /onPick: \(\) => \{\s*if \(seatStep !== 'tables'\) goStep\('tables'\);[\s\S]*?setGridOn\(true\);/);
  assert.match(use, /onStop=\{goStop\}/);
  assert.match(ED, /const goStop = \(to: SeatStop\) => \{\s*setGridOn\(false\);/);
  // The lock is untouched: opening the grid asks for nothing, and a change there is still the plan's own act.
  assert.doesNotMatch(use, /lock\.|acquire|release/, 'opening the grid touches the edit lock');
  assert.match(ED, /planSeatAct\(target\.kind === 'unseated' \? \{ kind: 'off', guestId \} : \{ kind: 'drop', guestId, target \}\)/);
  // The grid shows whatever the mode: it does not read `planLook`.
  assert.match(ED, /const gridShown = gridOn && inGuests && stepsOn && view === 'plan' && !in3d;/);
});

test('2 · two fingers pinch the room; the point under them stays under them', () => {
  // Fingers twice as far apart: twice the size, and the room point under their middle is still under it.
  const from = { zoom: 0.5, dist: 100, x: 12 + 400, y: 12 + 300 };
  const out = gridPinch(from, { dist: 200, x: 150, y: 200 }, 12);
  assert.equal(out.zoom, 1);
  assert.equal(out.left, 12 + 800 - 150);
  assert.equal(out.top, 12 + 600 - 200);
  // Closer: smaller; never past the limits, never a scroll under 0, never NaN from a zero distance.
  assert.equal(gridPinch(from, { dist: 50, x: 150, y: 200 }, 12).zoom, GRID_ZOOM_MIN);
  assert.equal(gridPinch(from, { dist: 10000, x: 150, y: 200 }, 12).zoom, GRID_ZOOM_MAX);
  assert.deepEqual(gridPinch({ zoom: 1, dist: 100, x: 20, y: 20 }, { dist: 50, x: 300, y: 300 }, 12), { zoom: 0.5, left: 0, top: 0 });
  assert.equal(gridPinch({ ...from, dist: 0 }, { dist: 200, x: 0, y: 0 }).zoom, 0.5);
  // The page: its own two-finger handler on the scroller, which the browser may pan but never zoom.
  assert.match(GRID, /style=\{\{ touchAction: 'pan-x pan-y' \}\} data-room-grid-scroll=""/);
  assert.match(GRID, /el\.addEventListener\('touchmove', move, \{ passive: false \}\);/);
  assert.match(GRID, /const next = gridPinch\(from, two\(e\), \{ x: ROOM_PAD, y: padTopNow\.current \}\);/);
  const start = between(GRID, 'const start = (e: TouchEvent) => {', 'const move = ');
  // One finger is never a pinch (it is the pan, or a held name); a lifted name is the drag's; a held one is put down.
  assert.match(start, /if \(e\.touches\.length !== 2 \|\| dragNow\.current\.lifted\) \{\s*pinchFrom\.current = null;\s*return;/);
  assert.match(start, /dragNow\.current\.cancel\(\);/);
  assert.match(between(GRID, 'const move = (e: TouchEvent) => {', 'const end = '), /if \(!from \|\| e\.touches\.length !== 2\) return;\s*if \(e\.cancelable\) e\.preventDefault\(\);/);
  // …and the fingers leaving are not a tap on the cell under them.
  assert.match(GRID, /const tapCell = \(cell: GridCellNow\) => \{\s*if \(Date\.now\(\) - pinchedAt\.current < PINCH_TAP_MS\) return;/);
  // The hook: `cancel` puts a HELD name down, never one already lifted.
  assert.match(OPEN, /const cancel = \(\) => \{\s*if \(!drag\.current\) stop\(\);\s*\};\s*return \{ listRef, onPointerDown, lifted, tap, cancel \};/);
});

test('3 · Fit on a computer keeps names whole and scrolls the rest; a phone still sees the whole room', () => {
  // 1440 × 900: the room's box is about 1416 × 640. A big wedding (20 × 26 cells) does not fit with whole names.
  const desk = { w: 1416 - 24, h: 640 - 24 };
  const big = { cols: 20, rows: 26 };
  const whole = Math.min(desk.w / (big.cols * GRID_CELL_W), desk.h / (big.rows * GRID_CELL_H));
  assert.ok(whole < GRID_ZOOM_READABLE, 'the fixture fits whole: it proves nothing');
  const z = gridFitZoom(desk, big);
  assert.ok(z >= GRID_ZOOM_READABLE, `Fit at 1440 × 900 cuts names (zoom ${z})`);
  assert.ok(z <= 1, 'Fit blew a room that still scrolls up past life size');
  // Its width fits at whole names here, so only down scrolls.
  assert.ok(big.cols * GRID_CELL_W * z <= desk.w + 0.5, 'the room scrolls sideways when its width fits with whole names');
  // Too wide even for that: the smallest whole-name size, both ways.
  assert.equal(gridFitZoom(desk, { cols: 40, rows: 26 }), GRID_ZOOM_READABLE);
  // A room that fits whole is shown whole (bigger when small, up to the limit).
  const small = { cols: 12, rows: 8 };
  assert.equal(gridFitZoom(desk, small), Math.min(GRID_ZOOM_MAX, Math.min(desk.w / (small.cols * GRID_CELL_W), desk.h / (small.rows * GRID_CELL_H))));
  // A phone: the whole room, as a map to pinch into.
  const phone = { w: 390 - 24, h: 560 };
  assert.equal(gridFitZoom(phone, big), GRID_ZOOM_MIN);
  assert.ok(gridFitZoom(phone, small) * small.cols * GRID_CELL_W <= phone.w + 0.5);
  assert.equal(gridFitZoom(desk, { cols: 0, rows: 0 }), 1);
  // The page: Fit and the opening size are the model's, and a name is cut only under the readable size.
  assert.match(GRID, /return gridFitZoom\(\{ w: el\.clientWidth - 2 \* ROOM_PAD, h: el\.clientHeight - ROOM_PAD - padTop \}, \{ cols: room\.cols, rows: room\.rows \}\);/);
  assert.match(GRID, /setZoom\(wide \? Math\.min\(1, fitZoom\(\)\) : 0\.85\);/);
  assert.match(GRID, /const small = zoom < GRID_ZOOM_READABLE;/);
  assert.match(GRID, /onClick=\{\(\) => setZoom\(fitZoom\(\)\)\}/);
});

test('4 · a Mac trackpad pinch zooms the grid (Ctrl-wheel and Safari gesture), and never twice', () => {
  // Owner, 17 Dec 2026: "it keeps retracting back to zoom out" — the trackpad pinch was the page's, and sprang back.
  assert.match(GRID, /el\.addEventListener\('wheel', wheel, \{ passive: false \}\);/);
  assert.match(GRID, /if \(!e\.ctrlKey && !e\.metaKey\) return;\s*e\.preventDefault\(\);/);
  assert.match(GRID, /el\.addEventListener\('gesturechange', gestureChange\);/);
  assert.match(GRID, /if \(dragNow\.current\.lifted \|\| gestureOn\) return;/);
  assert.match(GRID, /el\.removeEventListener\('wheel', wheel\);/);
});
