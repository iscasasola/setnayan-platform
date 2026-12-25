import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { priceBeforeBooking, supplierHeadState } from './supplier-page-head';
import { stripComments } from './strip-comments';

test('a supplier is "Booked" only on a booked status', () => {
  for (const s of ['contracted', 'deposit_paid', 'delivered', 'complete']) assert.equal(supplierHeadState(s, false), 'booked', s);
  for (const s of ['considering', 'shortlisted', null, undefined]) assert.equal(supplierHeadState(s, false), 'not_booked', String(s));
  assert.equal(supplierHeadState('shortlisted', true), 'asked');
});

test('before the booking the accepted quote is the price, and a listed price says "From"', () => {
  const base = { state: 'not_booked' as const, acceptedQuotePhp: 63_000, listPricePhp: 60_000, listedPhp: 35_000 };
  assert.deepEqual(priceBeforeBooking(base), { php: 63_000, from: false });
  assert.deepEqual(priceBeforeBooking({ ...base, acceptedQuotePhp: null }), { php: 60_000, from: false });
  assert.deepEqual(priceBeforeBooking({ ...base, acceptedQuotePhp: null, listPricePhp: 0 }), { php: 35_000, from: true });
  assert.equal(priceBeforeBooking({ ...base, acceptedQuotePhp: null, listPricePhp: 0, listedPhp: 0 }), null);
});

test('a booked supplier keeps the agreed total', () => {
  assert.equal(priceBeforeBooking({ state: 'booked', acceptedQuotePhp: 63_000, listPricePhp: 60_000, listedPhp: 35_000 }), null);
});

test('the page draws its state and price through this rule', () => {
  const page = stripComments(
    readFileSync(join(__dirname, '../app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx'), 'utf8'),
  );
  assert.match(page, /headState === 'booked' \?/);
  assert.match(page, /priceBeforeBooking\(\{/);
});
