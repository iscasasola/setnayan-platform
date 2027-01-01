/**
 * A supplier priced by the head says for how many guests its price is, and only a number the booking HOLDS: never one
 * worked out from the guest list or the planned count. And money still owed without a day never reads as "nothing is due".
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { nothingDueWords } from './budget-page-view';
import { lockMovesNoPrice, pricedByTheHead, type Booking, type Quote } from './priced-by-the-head';

const code = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
const booking = (p: Partial<Booking>): Booking => ({ vendor_id: 'v', marketplace_vendor_id: 'shop', package_role: null, pricing_basis: null, pax_quote_base: null, service_id: null, ...p });
const perGuest = [{ basis: 'per_pax', rate_centavos: 75_000, amount_centavos: 3_000_000 }] as unknown as Quote['line_items'];
const flat = [{ amount_centavos: 3_000_000 }] as unknown as Quote['line_items'];

test('an accepted quote with a price per guest names the guests it bills', () => {
  assert.deepEqual([...pricedByTheHead([booking({ pax_quote_base: 99 })], [{ vendor_profile_id: 'shop', line_items: perGuest, merge_snapshot: { billed_pax: 40 } }], [])], [['v', 40]]);
});

test('with no count on the quote the supplier is priced by the head, and no number is said', () => {
  assert.deepEqual([...pricedByTheHead([booking({ pax_quote_base: 99 })], [{ vendor_profile_id: 'shop', line_items: perGuest, merge_snapshot: null }], [])], [['v', null]]);
});

test('a flat price names nobody, whatever count stands beside it on the row', () => {
  assert.equal(pricedByTheHead([booking({ pax_quote_base: 40 })], [{ vendor_profile_id: 'shop', line_items: flat, merge_snapshot: { billed_pax: 40 } }], []).size, 0);
  assert.equal(pricedByTheHead([booking({ marketplace_vendor_id: null, pax_quote_base: 40 })], [], []).size, 0);
});

test('a supplier added by hand and priced per guest: the guests agreed, or what it bills once it follows the list', () => {
  const own = booking({ pricing_basis: 'per_pax', pax_quote_base: 40 });
  assert.deepEqual([...pricedByTheHead([own], [], [])], [['v', 40]]);
  assert.deepEqual([...pricedByTheHead([own], [], [{ event_vendor_id: 'v', agreed_guests: 40, billed_guests: 52 }])], [['v', 52]]);
});

test('booked by a payment counts, as it does in Budget', () => {
  const read = code('lib/priced-by-the-head.server.ts');
  assert.match(read, /\$\{BOOKED_BY_PAYMENT_EMBED\}/);
  assert.match(read, /withEmbeddedPayments\([\s\S]*\.filter\(\(r\) => isBookedStatus\(r\.status\)\)/);
});

test('a line of a package is not priced by itself', () => {
  assert.equal(pricedByTheHead([booking({ package_role: 'item', pricing_basis: 'per_pax', pax_quote_base: 40 })], [], []).size, 0);
});

test('locking: "no price changes" is said only when every priced count holds the heads', () => {
  const at = (...n: Array<number | null>) => new Map(n.map((v, i) => [`v${i}`, v]));
  assert.equal(lockMovesNoPrice(at(40), 40), true, '40 priced, locked at 40');
  assert.equal(lockMovesNoPrice(at(50), 40), true);
  assert.equal(lockMovesNoPrice(at(40), 45), false, '40 priced, locked at 45: the price may go up');
  assert.equal(lockMovesNoPrice(at(50, 40), 45), false, 'one of two is enough');
  assert.equal(lockMovesNoPrice(at(null), 40), false, 'a count nobody knows');
  assert.equal(lockMovesNoPrice(at(50, null), 40), false);
  assert.equal(lockMovesNoPrice(null, 40), false, 'a refused read');
  assert.equal(lockMovesNoPrice(at(40), null), false);
  assert.equal(lockMovesNoPrice(at(), 40), false, 'nobody is priced by the head: nothing to say');
});

test('a set price with a charge for added guests: in the list, and its count is not known', () => {
  const flatPrice = booking({ service_id: 's', pax_quote_base: 40 });
  assert.deepEqual([...pricedByTheHead([flatPrice], [], [], new Set(['s']))], [['v', null]]);
  assert.equal(pricedByTheHead([flatPrice], [], [], new Set()).size, 0);
});

test('Budget shows the count beside "booked", and a refused read shows none', () => {
  assert.match(code('app/dashboard/[eventId]/budget/_components/budget-sheets.tsx'), /extras\?\.pricedForGuests && !supplier\.notBooked \? ` · priced for \$\{formatCount\(extras\.pricedForGuests\)\} guests`/);
  assert.match(code('app/dashboard/[eventId]/budget/page.tsx'), /pricedForGuests: byTheHead\?\.get\(row\.vendorId\) \?\? null/);
});

test('Due next with no row: what is still owed is said', () => {
  assert.equal(nothingDueWords(30_000), 'No payment dates yet. ₱30,000 still to pay.');
  assert.equal(nothingDueWords(0), 'Nothing is due.');
  assert.equal(nothingDueWords(null), 'Nothing is due.', 'an amount that was not read is not said');
  assert.match(code('app/dashboard/[eventId]/budget/_components/budget-screen.tsx'), /suppliersClosed \? 'Nothing is due that you can see\.' : nothingDueWords\(owedPhp\)/);
  assert.match(code('app/dashboard/[eventId]/vendors/_components/booked-budget.tsx'), /b\.owed && b\.owed\.php > 0 \? 'no payment dates yet' : 'nothing due'/);
});

test('a booked price changes by a proposed change; "an updated quote" is only for one not booked yet', () => {
  assert.match(code('app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx'), /stage === null \? 'send an updated quote' : 'propose a change'/);
  assert.match(code('app/dashboard/[eventId]/_components/vendor-itemization-card.tsx'), /booked \? 'To change these, ask the supplier to propose a change\.' : 'To change these, ask the supplier to send an updated quote\.'/);
});
