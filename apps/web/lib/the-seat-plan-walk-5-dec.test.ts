/**
 * the-seat-plan-walk-5-dec.test.ts — the faults Ship found walking the live seat plan on 5 Dec 2026 (owner rulings in
 * the corpus DECISION_LOG "SEAT PLAN WALK FIXES"). One test per fault, against the shipped source; the seater's and the
 * counter's rules are executed in their own files (`a-vip-table-seats-the-couple-first.test.ts`,
 * `the-counter-is-one-drawing.test.ts`).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const dir = join(process.cwd(), 'app/dashboard/[eventId]/seating/_components');
const ED = stripComments(readFileSync(join(dir, 'seating-editor.tsx'), 'utf8'));

test('1 · a moved table (and the room size) is written before the lock goes back on EVERY exit, not only Done', () => {
  // Save, Done, the 3D switch and leaving send the one set of writes.
  assert.match(ED, /const writeLayoutNow = async \(\) => \{/);
  assert.match(ED, /const saveLayout = \(\) => \{[\s\S]{0,600}await writeLayoutNow\(\);/);
  // Leaving: the lock's beforeRelease writes the unsaved layout alongside the held deletes.
  const before = ED.slice(ED.indexOf('beforeRelease: () => {'), ED.indexOf('beforeRelease: () => {') + 500);
  assert.match(before, /const layout = layoutFlushRef\.current;/);
  assert.match(before, /layout \? layout\(\)/);
  // …read fresh each render, and only while something is unsaved.
  assert.match(ED, /layoutFlushRef\.current = canEdit && layoutDirty \? writeLayoutNow : null;/);
  // The position and the floor (room size) writes are both inside it.
  const w = ED.slice(ED.indexOf('const writeLayoutNow'), ED.indexOf('const saveLayout = () =>'));
  assert.match(w, /await updateTablePosition\(fd\)/);
  assert.match(w, /await saveFloorPlan\(fd\)/);
});

test('5 · the seat count is the live tables: a deleted table leaves it at once (never the load-time figure)', () => {
  assert.match(ED, /const totalSeats = totalCapacity;/);
  assert.match(ED, /const seatShortfall = Math\.max\(0, nonDeclinedCount - totalSeats\);/);
  const props = ED.slice(ED.indexOf('constraints: constraintsProp,'), ED.indexOf('setSeatingAutoplace,'));
  assert.doesNotMatch(props, /\btotalSeats,|\bseatShortfall,/, 'the page’s load-time seat count is read again');
});

test('small · the Room step says the size once: "12 × 18 m room · 1 part", never "12 × 18 m room · 12 × 18 m"', () => {
  assert.match(ED, /roomName\.endsWith\(' m room'\) \? roomName : `\$\{roomName\} · /);
});
