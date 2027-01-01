/**
 * The lowest a total may become is said before a change is sent, and a refusal says why. The rule itself is walked on the
 * database in `tests/db/a-change-never-goes-under-the-floor.db.test.ts`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { floorFlagOf, floorFlagWords, lowestTotalLine, removalRefusal } from './change-floor';
import { readChangeFloor } from './change-floor-read';

const paid = { agreedCentavos: 4_200_000, lowestCentavos: 3_600_000, isPaid: true };
const unpaid = { agreedCentavos: 3_600_000, lowestCentavos: 0, isPaid: false };
const client = (answer: { data: unknown; error: unknown }) => ({ rpc: async () => answer }) as unknown as SupabaseClient;

test('the line under a removal names the lowest total, and why', () => {
  assert.match(lowestTotalLine(paid), /₱42,000.*lowest.*₱36,000, the price you agreed, because a payment is already confirmed/);
  assert.doesNotMatch(lowestTotalLine(paid), /paid for/, 'a first part is paid, not the whole');
  assert.match(lowestTotalLine({ ...paid, agreedCentavos: 3_600_000 }), /can’t go below ₱36,000.*swap/);
  assert.doesNotMatch(lowestTotalLine(unpaid), /paid/, 'nothing is paid yet');
});

test('a removal is refused only under the floor, to the centavo', () => {
  assert.equal(removalRefusal(600_000, paid), null);
  assert.match(removalRefusal(600_001, paid)!, /Can't go below ₱36,000, the price you agreed, because a payment is already confirmed\. Add something to swap/);
  assert.equal(removalRefusal(3_600_000, unpaid), null);
  assert.match(removalRefusal(3_600_001, unpaid)!, /more than the agreed ₱36,000/);
});

test('with no agreed total there is nothing to take off, and no amount is said', () => {
  const none = { agreedCentavos: 0, lowestCentavos: 0, isPaid: true };
  assert.match(lowestTotalLine(none), /No total is agreed/);
  assert.equal(removalRefusal(100, none), lowestTotalLine(none));
});

test('nothing typed, or a floor that was withheld or not read, refuses nothing here: the database decides', () => {
  assert.equal(removalRefusal(0, paid), null);
  assert.equal(removalRefusal(NaN, paid), null);
  assert.equal(removalRefusal(9_900_000, null), null);
});

test('the reader: numbers, or null when it is withheld or the read failed', async () => {
  assert.deepEqual(await readChangeFloor(client({ data: { agreed_centavos: 4_200_000, lowest_centavos: 3_600_000, is_paid: true }, error: null }), 'x'), paid);
  assert.equal(await readChangeFloor(client({ data: null, error: null }), 'x'), null);
  assert.equal(await readChangeFloor(client({ data: null, error: { message: 'no', code: 'XX000' } }), 'x'), null);
});

test('the refusals of the database become words; any other refusal keeps the sentence of its door', () => {
  const words = (message: string, pressed: 'ask' | 'accept') => floorFlagWords(floorFlagOf(message), pressed);
  assert.match(words('vendor_change_orders: CHANGE_BELOW_PAID_FLOOR', 'ask')!, /Not sent.*below the price you agreed, and a payment is already confirmed.*swap/);
  assert.match(words('event_vendor_line_items: CHANGE_BELOW_PAID_FLOOR — a change may not', 'accept')!, /can’t be accepted.*still decline/);
  assert.match(words('accept_change_order: CHANGE_BELOW_ZERO', 'accept')!, /below zero/);
  assert.equal(words('not_counterparty', 'accept'), null);
  assert.equal(floorFlagWords('error', 'ask'), null);
});
