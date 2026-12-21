/**
 * the-plan-chrome-stays-clear-on-a-phone.test.ts — WHAT THE OWNER'S WALKTHROUGH FOUND ON A PHONE (21 Dec 2026, the
 * Cale-Ice plan at 375 × 812, live):
 *
 *   1 · THE SURFACE IS PAPER, NOT GLASS. The full-screen plan is lifted over the top of the page; see-through, it let
 *       the finished event's "That's a wrap" card read under the plan's status line, and the 2D zoom buttons sat on its
 *       "Who came" link.
 *   2 · THE GRID STARTS UNDER THE PICKER. The plan's 2D · 3D · Grid picker floats over the Grid; the first table's
 *       seats 1–2 opened hidden under it. The room's top margin holds the picker's band — and a pinch keeps the point
 *       under the fingers with that taller top (`gridPinch` takes the left and top margins apart).
 *
 * (3 · the door's words, "N coming, no seat", is lib/the-plan-opens-to-look.test.ts (5); 4 · a room too wide to read
 * opens on the stage, lib/seat-plan-engine/the-plan-opens-readable.test.ts (9).)
 *
 * Sabotage (each goes red): drop the surface's background · drop the picker band · give the pinch one pad again.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { gridPinch } from '@/lib/seat-plan-engine/seat-grid';

const APP = join(process.cwd(), 'app', 'dashboard', '[eventId]');
const CSS = readFileSync(join(APP, 'guests', '_components', 'guests-screen.module.css'), 'utf8');
const GRID = stripComments(readFileSync(join(APP, 'seating', '_components', 'seat-room-grid.tsx'), 'utf8'));

/** The body of the first top-level rule for `selector` (not inside a media query). */
function rule(css: string, selector: string): string {
  const at = css.indexOf(`\n${selector} {`);
  assert.ok(at >= 0, `no ${selector} rule`);
  return css.slice(at, css.indexOf('}', at));
}

test('1 · the full-screen plan is paper: nothing the page draws under it shows through', () => {
  assert.match(rule(CSS, '.fullSurface'), /background: var\(--gs-paper\);/, 'the surface is see-through again');
});

test('2 · the Grid starts under the floating picker, and a pinch keeps its point with that top', () => {
  assert.match(GRID, /const PICKER_CLEAR = \d+;/);
  assert.match(GRID, /const padTop = ROOM_PAD \+ \(lookPicker \? PICKER_CLEAR : 0\);/, 'the room no longer clears the picker');
  assert.match(GRID, /marginTop: padTop \}\}/, 'the room does not take its top margin');
  assert.equal((GRID.match(/gridPinch\([^;]*\{ x: ROOM_PAD, y: padTopNow\.current \}\)/g) ?? []).length, 2, 'a pinch or a trackpad zoom reads one pad for both sides');
  assert.match(GRID, /h: el\.clientHeight - ROOM_PAD - padTop \}/, 'Fit counts the picker band as room');
  // The arithmetic: the point under the fingers stays under them with a taller top margin.
  const from = { zoom: 1, dist: 100, x: 200, y: 300 };
  const now = { dist: 120, x: 150, y: 250 };
  const v = gridPinch(from, now, { x: 12, y: 60 });
  assert.equal(v.zoom, 1.2);
  assert.ok(Math.abs(v.left - (12 + (200 - 12) * 1.2 - 150)) < 1e-9);
  assert.ok(Math.abs(v.top - (60 + (300 - 60) * 1.2 - 250)) < 1e-9);
  // One number still means every side.
  assert.deepEqual(gridPinch(from, now, 12), gridPinch(from, now, { x: 12, y: 12 }));
});
