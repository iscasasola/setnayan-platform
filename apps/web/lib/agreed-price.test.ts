import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AGREED_PRICE_REFUSED, ASK_AGAIN_WORDS, agreedPriceStands, agreedPriceWords } from './agreed-price';
import { couplesWordsForBookingRefusal } from './closed-day';
import { bookingCostWrite, totalDiffers } from './booking-cost-write';

const booked = { fromShop: true, totalPhp: '36000.00', status: 'contracted', lockAgreedAt: '2026-12-27T00:00:00Z', hasConfirmedPayment: false };
const code = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

test('a price stands from the yes on, or once a payment is confirmed, and never before', () => {
  assert.equal(agreedPriceStands(booked), true);
  assert.equal(agreedPriceStands({ ...booked, lockAgreedAt: null }), false);
  assert.equal(agreedPriceStands({ ...booked, lockAgreedAt: null, status: 'considering', hasConfirmedPayment: true }), true);
  assert.equal(agreedPriceStands({ ...booked, status: 'considering' }), false, 'taken back, or asked again');
  assert.equal(agreedPriceStands({ ...booked, fromShop: false, hasConfirmedPayment: true }), false, 'typed by the hosts');
  for (const none of [null, 0, '0.00']) assert.equal(agreedPriceStands({ ...booked, totalPhp: none }), false, 'its first price is still to come');
});

test('a refusal of the database is said in words, another one is left to its own', () => {
  assert.equal(agreedPriceWords('event_vendors: AGREED_PRICE_STANDS'), AGREED_PRICE_REFUSED);
  assert.equal(agreedPriceWords('event_vendors: ASK_AGAIN'), ASK_AGAIN_WORDS);
  assert.equal(agreedPriceWords('permission denied'), null);
  assert.equal(couplesWordsForBookingRefusal('event_vendors: ASK_AGAIN'), ASK_AGAIN_WORDS, 'where a host books');
});

test('the other costs still save beside a price that stands, and a hidden total is never compared', () => {
  const { payload, totalChanged } = bookingCostWrite({ priceOnly: false, quoteSettlesPrice: false, packageSettlesPrice: true, existing: { total_cost_php: 36000, money_shown: true }, newTotal: null, transport: 500, foodAllowance: 0, crewSize: 2, crewMealCovered: false });
  assert.deepEqual(payload, { transport_php: 500, food_allowance_php: 0, crew_size: 2, crew_meal_covered: false });
  assert.equal(totalChanged, false);
  assert.equal(totalDiffers({ total_cost_php: null, money_shown: false }, 5), false);
  assert.equal(totalDiffers({ total_cost_php: 36000, money_shown: true }, null), true);
});

test('the page draws it as fixed and leads to the change sheet, which stands on the same page', () => {
  const dir = 'app/dashboard/[eventId]/vendors/[vendorId]/workspace/';
  const page = code(`${dir}page.tsx`);
  assert.match(page, /priceIsFixed = packagePrice !== null \|\| priceStands !== false/, 'an unread answer draws no box either');
  assert.match(page, /\{reads \|\| priceIsFixed \? null : <div className="mb-4">\s*<QuoteBridge/);
  assert.match(page, /\.\.\.\(priceIsFixed \? \[\] : \[\{ name: 'total_cost_php'/);
  assert.match(page, /<AskForAChange \/>/);
  assert.match(code(`${dir}_components/change-order-trail.tsx`), /addEventListener\(ASK_FOR_A_CHANGE, ask\)/);
});

test('the service client is asked only about a booking this person was already shown, of this event', () => {
  const actions = code('app/dashboard/[eventId]/vendors/actions.ts');
  const save = actions.slice(actions.indexOf('export async function updateVendorCosts('), actions.indexOf('readAgreedPriceStands(createAdminClient(), vendorId)'));
  assert.match(save, /const \{ data: existingRow \} = await supabase\s*\.from\('event_vendors'\)\s*\.select\('marketplace_vendor_id, crew_size, crew_meal_covered'\)\s*\.eq\('vendor_id', vendorId\)\s*\.eq\('event_id', eventId\)/);
  assert.match(save, /const existing = existingRow\s*\?[\s\S]{0,120}: existingRow;/, 'no row of this event, nothing to ask about');
  assert.match(save, /if \(!quoteSettlesPrice && !packageSettlesPrice && existing\) \{\s*const stands = await $/);
  const page = code('app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx');
  assert.ok(page.indexOf('const ev = vendorRow as') > 0 && page.indexOf('const ev = vendorRow as') < page.indexOf('readAgreedPriceStands(createAdminClient(), ev.vendor_id)'));
});
