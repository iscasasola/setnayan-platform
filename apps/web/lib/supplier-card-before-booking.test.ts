import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardBeforeBooking, listedPriceWords } from './supplier-card-before-booking';
import { priceBeforeBooking } from './supplier-page-head';

const item = (per?: string) => ({ source_id: 'svc:1', source_kind: 'service' as const, label: 'Service fee — Catering', amount_php: 650, per, vendor_business_name: 'Shop' });
const summary = (over: Record<string, unknown> = {}) =>
  ({ vendor: { marketplace_vendor_id: 'shop', total_cost_php: null }, vendorControlledItems: [item('guest')], itemizedTotal: 650, ...over }) as unknown as Parameters<typeof cardBeforeBooking>[0];
const at = { booked: false, ended: false, acceptedQuoteTotalCentavos: null };

test('an accepted quote stands before the booking', () => {
  assert.deepEqual(cardBeforeBooking(summary(), { ...at, acceptedQuoteTotalCentavos: 3_250_000 }), { kind: 'accepted', totalPhp: 32_500 });
});

test('without one nothing is agreed, and a price per guest reads as that', () => {
  assert.deepEqual(cardBeforeBooking(summary(), at), { kind: 'nothing_agreed', estimate: '₱650 / guest' });
  assert.equal(listedPriceWords(item('hour')), '₱650 / hour');
  assert.equal(listedPriceWords(item()), '₱650');
  const typed = summary({ vendor: { marketplace_vendor_id: 'shop', total_cost_php: 30_000 } });
  assert.deepEqual(cardBeforeBooking(typed, at), { kind: 'nothing_agreed', estimate: '₱30,000' }, 'the price on the hosts’ own list comes first, as in the page’s head');
  assert.deepEqual(cardBeforeBooking(summary({ vendorControlledItems: [], itemizedTotal: 0 }), at), { kind: 'nothing_agreed', estimate: null });
});

test('booked, ended, typed by the hosts, a package: as before', () => {
  const quote = { ...at, acceptedQuoteTotalCentavos: 3_250_000 };
  assert.equal(cardBeforeBooking(summary(), { ...quote, booked: true }), null);
  assert.equal(cardBeforeBooking(summary(), { ...quote, ended: true }), null);
  assert.equal(cardBeforeBooking(summary({ vendor: { marketplace_vendor_id: null } }), quote), null);
  assert.equal(cardBeforeBooking(summary({ vendor: { marketplace_vendor_id: 'shop', package_role: 'covered' } }), quote), null);
  assert.equal(cardBeforeBooking(summary({ agreedTotalStands: true }), quote), null);
});

test('the page’s head says the same per guest price', () => {
  const head = { state: 'not_booked' as const, acceptedQuotePhp: null, listPricePhp: 0, listedPhp: 650 };
  assert.deepEqual(priceBeforeBooking({ ...head, listedPer: 'guest' }), { php: 650, from: true, per: 'guest' });
  assert.deepEqual(priceBeforeBooking(head), { php: 650, from: true });
});
