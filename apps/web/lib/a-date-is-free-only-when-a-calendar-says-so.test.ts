/**
 * The date finder's own rule: a supplier whose calendar we cannot see is "no conflict on file, confirm", never "free".
 * Its one-line answers said "your full team is free" over exactly that (walk, 31 Dec 2026).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { MatrixDate, MatrixVendorState } from './schedule-matrix';
import { comboSummary, coverageHeadline } from '@/app/dashboard/[eventId]/find-date/_components/find-your-date';

function day(...tops: MatrixVendorState[][]): MatrixDate {
  const categories = tops.map((states, i) => ({
    category: `c${i}`,
    label: `Category ${i}`,
    vendors: states.map((state, j) => ({ key: `${i}-${j}`, name: `S${i}${j}`, state })),
    covered: states.some((x) => x !== 'booked'),
    topPickKept: states[0] !== 'booked',
  }));
  return {
    dateKey: '2027-02-06',
    categories,
    totalCategories: categories.length,
    coveredCount: categories.filter((c) => c.covered).length,
    topPicksKept: categories.filter((c) => c.topPickKept).length,
  } as unknown as MatrixDate;
}

test('every calendar says free: it says so', () => {
  assert.equal(comboSummary(day(['open'], ['open'])), 'This date works — your full team is free.');
  assert.equal(coverageHeadline(day(['open'])), 'Your supplier is free');
});

test('one calendar we cannot see: nobody is called free', () => {
  assert.equal(comboSummary(day(['open'], ['unknown'])), 'No conflict on file. Confirm this date with 1 supplier whose calendar we can’t see.');
  assert.equal(coverageHeadline(day(['unknown'])), 'No conflict on file, confirm');
});

test('a swap to a supplier we cannot see is not free either', () => {
  assert.doesNotMatch(comboSummary(day(['booked', 'unknown'], ['open'])), /works|free/);
  assert.doesNotMatch(coverageHeadline(day(['booked', 'unknown'])), /free/i);
});

test('a missing category still comes first', () => {
  assert.match(comboSummary(day(['booked'], ['unknown'])), /no free option/);
});
