/**
 * spot-numbers-read-in-order.test.ts — owner, 6 Dec 2026, on the Cale-Ice floor: *"numbering should auto adjust"*.
 * The spots were numbered in the order the booths were ADDED (3, 5, 13, 12, 14, 6, 4 along the top wall). They now read
 * like a page — top row left to right, then the next row down — and follow a booth when it moves.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { supplierSpots } from './seat-floor-spots';

const room = { w: 42.93, d: 14.7 };
const b = (id: string, x: number, y: number) => ({ booth_id: id, booth_type: 'custom' as const, label: id, event_vendor_id: null, x_pos: x, y_pos: y });

test('the top wall reads left to right, whatever order the booths were added in', () => {
  // Cale-Ice's top wall, in the order the booths were added.
  const booths = [b('LED', 47.9, 2), b('cook-L', 10.8, 4.1), b('panel-R', 58.2, 2), b('perf', 26.3, 7.4), b('panel-L', 37.7, 2), b('cook-R', 88.3, 4.1)];
  const spots = supplierSpots(booths, room);
  const byN = [...spots].sort((a, c) => a.n - c.n).map((s) => s.id);
  assert.deepEqual(byN, ['cook-L', 'perf', 'panel-L', 'LED', 'panel-R', 'cook-R']);
  assert.deepEqual(spots.map((s) => s.id), booths.map((x) => x.booth_id), 'one spot per booth, in the booths’ order');
});

test('rows go top to bottom; the second room below the hall comes last; a move renumbers', () => {
  const booths = [b('foyer', 26.5, 106.9), b('mid', 2.2, 48.9), b('top', 50, 2)];
  assert.deepEqual(supplierSpots(booths, room).map((s) => s.n), [3, 2, 1]);
  const moved = [b('foyer', 26.5, 1.5), b('mid', 2.2, 48.9), b('top', 50, 2)];
  assert.deepEqual(supplierSpots(moved, room).map((s) => s.n), [1, 3, 2], 'moving a booth does not renumber the floor');
});

test('the editor numbers by the room, and the legend lists them in number order', () => {
  const ed = readFileSync(join(__dirname, 'seating-editor.tsx'), 'utf8');
  const spots = readFileSync(join(__dirname, 'seat-floor-spots.tsx'), 'utf8');
  assert.match(ed, /const floorSpots = supplierSpots\(booths, venueScaled \? roomM : undefined\);/);
  assert.match(spots, /options=\{\[\.\.\.spots\]\.sort\(\(a, b\) => a\.n - b\.n\)/);
});
