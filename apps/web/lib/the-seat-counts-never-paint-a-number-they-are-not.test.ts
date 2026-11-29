/**
 * 🪑 THE SEAT PLAN'S COUNTS NEVER PAINT A NUMBER THEY ARE NOT (walkthrough 27 Nov 2026, item 12; Guests › Seats).
 *
 * The fault: the pinned row first read "6 · 0 · 2" and then "35 · 0 · 9". Nothing was stale — those were frames of the
 * house count-up (`<Count>`, 0 → value on load): 35 passes 6 while 9 passes 2. In a row of facts a frame reads as a
 * wrong fact. The seat doors now show their TRUE count at once on load (`atOnceOnLoad`); a later real change still moves,
 * as the button rule asks.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const read = (...p: string[]) => stripComments(readFileSync(join(__dirname, '..', ...p), 'utf8'));
const COUNT = read('components', 'count.tsx');
const DOOR = read('app', 'dashboard', '[eventId]', 'guests', '_components', 'view-summary-cards.tsx');
const ED = read('app', 'dashboard', '[eventId]', 'seating', '_components', 'seating-editor.tsx');

test('the count engine can show the true value at once on load, and still moves on a real change', () => {
  const engine = COUNT.slice(COUNT.indexOf('export function useCountTo('), COUNT.indexOf('export function Count('));
  assert.match(engine, /\(atOnceOnLoad && !isChange\)\) \{\s*setDisplay\(value\);\s*return;/, 'a figure asked to land at once still counts up from 0');
  // Only the LOAD is skipped: `isChange` (this instance already showed a value) still animates.
  assert.match(engine, /const isChange = before !== null;/);
  assert.match(COUNT, /useCountTo\(value, \{ id, delayMs, atOnceOnLoad \}\)/, '<Count> drops the option');
  assert.match(DOOR, /<Count value=\{value\} id=\{id\} atOnceOnLoad=\{atOnceOnLoad\} \/>/, 'the pinned count door drops the option');
});

test('all three seat counts in the pinned row land at once', () => {
  for (const k of ['seated', 'unseated', 'tables']) {
    assert.match(ED, new RegExp(`attrs=\\{\\{ 'data-seat-count': '${k}' \\}\\}\\s*atOnceOnLoad`), `the ${k} count paints count-up frames again`);
  }
});
