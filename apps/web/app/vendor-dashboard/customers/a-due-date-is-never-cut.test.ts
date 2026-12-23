/**
 * 📅 A PAYMENT ROW SHOWS WHEN IT IS DUE (supplier walk 4, 23 Dec 2026, Clients › Money at 360 px).
 *
 * "First payment · due Sep …" — the one fact the row is read for was the one cut off. The line may take a second row.
 * And the client card's meter said "received of ₱190,000" with no amount in front of it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (rel: string) => readFileSync(join(process.cwd(), 'app/vendor-dashboard', rel), 'utf8');

test('1 · a payment row’s line wraps, so its due date is whole', () => {
  assert.match(read('customers/_components/money-view.tsx'), /data="money-row"\s+wrap\s/);
  assert.match(read('customers/_components/dates-row.tsx'), /wrap \? 'line-clamp-2' : 'block truncate'/);
});

test('2 · the meter names what was received, not only what it is out of', () => {
  assert.match(read('clients/[eventId]/_components/customer-money-fold.tsx'), /\{formatPhp\(figures\.paid\)\} received of \{formatPhp\(figures\.total\)\}/);
});

test('3 · beside a list of clients, the right column never says there are none', () => {
  // Show › To collect, Overdue and Schedules draw rows that go to the client's page and never open in the column, so
  // its resting words stood next to a full list: "No clients here yet." The empty list has its own words.
  assert.doesNotMatch(read('customers/page.tsx'), /columns=\{\{ rest: 'No clients/);
});
