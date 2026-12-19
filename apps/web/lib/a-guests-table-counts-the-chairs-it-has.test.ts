/**
 * 🪑 A GUEST'S SEAT PAGE COUNTS THE CHAIRS THE TABLE HAS (full seating QA before the first wedding, 16 Dec 2026).
 * A round of 12 set to 10 chairs keeps `capacity` 12 and two `removed_seats`. `/[slug]/find-seat` counted from
 * `capacity` alone, so every guest at a full table of 10 read "At your table · 10 of 12" and "2 seats still open".
 * The page now reads the table's chairs (`chairsAtTable`: capacity less the chairs taken away), beside the read it
 * already makes, and a refused read says no count.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { chairsAtTable, seatsStillOpen } from '@/lib/find-your-seat';
import { effectiveCapacity } from '@/lib/seat-plan-engine/geometry';

test('a round of 12 set to 10 chairs has 10, and a full one has no seat open', () => {
  const table = { capacity: 12, removed_seats: [5, 11] };
  assert.equal(chairsAtTable(table), 10);
  assert.equal(seatsStillOpen(chairsAtTable(table), 10), 0, 'a full table of 10 read "2 seats still open"');
  assert.equal(seatsStillOpen(chairsAtTable({ capacity: 12, removed_seats: [11] }), 9), 2);
  assert.equal(chairsAtTable({ capacity: 12, removed_seats: [] }), 12);
  assert.equal(chairsAtTable({ capacity: 10, removed_seats: null }), 10);
});

test('it is the seat plan’s own count, and a row that was not read gives no count', () => {
  for (const removed of [[], [0], [5, 11], [11, 11, 40, -1]]) {
    assert.equal(chairsAtTable({ capacity: 12, removed_seats: removed }), effectiveCapacity(12, removed));
  }
  assert.equal(chairsAtTable(null), null);
  assert.equal(chairsAtTable({ capacity: null }), null);
  assert.equal(seatsStillOpen(null, 4), 0);
});

test('the page counts from the chairs, never from the raw capacity', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'app/[slug]/find-seat/page.tsx'), 'utf8'));
  assert.match(src, /select\('capacity, removed_seats'\)/, 'the page does not read the removed chairs');
  assert.match(src, /seatsOpen=\{table \? seatsStillOpen\(tableChairs, mates\.length\) : 0\}/);
  assert.match(src, /capacity: tableChairs \}/);
  assert.doesNotMatch(src, /seatsStillOpen\(table\.capacity/, 'the open seats are counted from the raw capacity again');
});
