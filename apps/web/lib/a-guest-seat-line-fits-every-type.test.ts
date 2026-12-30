/**
 * Walkthrough round 21 (30 Dec 2026): guest, seat and pass lines a debut, birthday or wake guest reads said
 * "the couple" or "the reception". They say "the hosts" / "at the venue" now.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PASS_CARD_AWAITING_LINE } from './pass-card';
import { SEAT_PLAN_VIEW_ONLY_DENIED } from './seat-plan-steps';
import { howToUseLines } from './guest-landing';

const read = (p: string) => readFileSync(join(__dirname, p), 'utf8');

test('the pass waits for the hosts', () => {
  assert.match(PASS_CARD_AWAITING_LINE, /appears once the hosts confirm you\.$/);
});

test('a view-only seat plan asks the hosts', () => {
  assert.equal(SEAT_PLAN_VIEW_ONLY_DENIED, 'You can view this seat plan. Changing it needs edit access from the hosts.');
});

test('on the day the table is found at the venue, not "in the reception"', () => {
  assert.deepEqual(howToUseLines({ seatDay: true, dateLabel: null, table: 'Table 2' }), ['Show this at the door.', 'Find Table 2 at the venue.']);
});

test('the seat-binding and shared-PDF refusals ask the hosts', () => {
  assert.match(read('seat-binding.ts'), /ask the hosts for your own invitation\./);
  const pdf = read('guests-share-pdf.ts');
  assert.match(pdf, /Ask the hosts for guest list access\./);
  assert.match(pdf, /Ask the hosts for seat plan access\./);
  assert.doesNotMatch(pdf, /Ask the couple/);
});
