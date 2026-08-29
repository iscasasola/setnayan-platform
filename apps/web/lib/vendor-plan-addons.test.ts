/**
 * ONE BILL FOR A SHOP — the pricing rule behind folding add-ons into a plan.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ANNUAL_SAVING,
  CYCLES_PER_YEAR,
  addonPriceForCycle,
  composePlanBasket,
} from './vendor-plan-addons';

/**
 * The three stored ANNUAL plan prices, read out of production 2026-08-29.
 * They are the source of the annual multiplier, not a copy of it.
 */
const STORED_PLANS = [
  { name: 'Solo', monthly: 1000, annual: 10400 },
  { name: 'Pro', monthly: 2500, annual: 26000 },
  { name: 'Enterprise', monthly: 10000, annual: 104000 },
];

test('the annual rule is DERIVED from the plans, never re-typed', () => {
  /*
    🔑 THIS IS THE GUARD THAT MATTERS. The add-ons had no annual price at all, so
    one had to come from somewhere. Rather than inventing a discount, the rule is
    read back out of the three annual plan prices the owner already set. If he
    ever reprices an annual plan to something that is NOT 13 cycles less 20%,
    this fails — instead of add-ons quietly billing on a saving the plans stopped
    giving.
  */
  for (const p of STORED_PLANS) {
    assert.equal(
      addonPriceForCycle(p.monthly, 'annual'),
      p.annual,
      `${p.name}: the add-on annual rule must reproduce the stored plan annual price`,
    );
  }
  assert.equal(CYCLES_PER_YEAR, 13, '13 twenty-eight-day cycles make a year');
  assert.equal(ANNUAL_SAVING, 0.2, 'the advertised annual saving');
});

test('a monthly term charges the catalog price unchanged', () => {
  assert.equal(addonPriceForCycle(1500, 'monthly'), 1500);
  assert.equal(addonPriceForCycle(2500, 'monthly'), 2500);
});

test('an unpriceable add-on is dropped, never billed at zero', () => {
  for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(
      addonPriceForCycle(bad, 'monthly'),
      null,
      `${bad} must not resolve to a price`,
    );
  }
});

const AVAILABLE = [
  { skuCode: 'vendor_ai_addon', title: 'Vendor AI', cyclePricePhp: 1500, freeFirstCycle: false },
  { skuCode: 'vendor_3d_booth', title: '3D Booth', cyclePricePhp: 2500, freeFirstCycle: false },
  {
    skuCode: 'vendor_photo_challenge',
    title: 'Papic Challenges',
    cyclePricePhp: 2500,
    freeFirstCycle: false,
  },
];

test('three add-ons on a 28-day plan make ONE total', () => {
  const b = composePlanBasket(AVAILABLE, AVAILABLE.map((a) => a.skuCode), 'monthly');
  assert.equal(b.payable.length, 3);
  assert.equal(b.addonTotalPhp, 6500, '1500 + 2500 + 2500');
  assert.equal(b.free.length, 0);
});

test('the same three on an annual plan carry the annual saving', () => {
  const b = composePlanBasket(AVAILABLE, AVAILABLE.map((a) => a.skuCode), 'annual');
  // 6500 × 13 × 0.8
  assert.equal(b.addonTotalPhp, 67600);
});

test('a FREE first cycle is activated, not billed — it never becomes a ₱0 line', () => {
  /*
    ⚠ `payments.amount_php` has a `> 0` CHECK, and a bill of nothing is a payment
    screen asking somebody to transfer ₱0 against a reference code. A free add-on
    has to leave the basket entirely, exactly as it does today on its own card.
  */
  const withFree = AVAILABLE.map((a) =>
    a.skuCode === 'vendor_ai_addon' ? { ...a, freeFirstCycle: true } : a,
  );
  const b = composePlanBasket(withFree, withFree.map((a) => a.skuCode), 'monthly');

  assert.equal(b.free.length, 1, 'the free add-on is switched on');
  assert.equal(b.free[0]!.skuCode, 'vendor_ai_addon');
  assert.ok(
    !b.payable.some((l) => l.skuCode === 'vendor_ai_addon'),
    'and it is NOT a line on the bill',
  );
  assert.equal(b.addonTotalPhp, 5000, 'only the two payable add-ons are charged');
});

test('a shop taking only free add-ons owes nothing extra', () => {
  const allFree = AVAILABLE.map((a) => ({ ...a, freeFirstCycle: true }));
  const b = composePlanBasket(allFree, allFree.map((a) => a.skuCode), 'monthly');
  assert.equal(b.addonTotalPhp, 0, 'the plan price stands alone');
  assert.equal(b.free.length, 3);
});

test('a code the catalog does not offer is DROPPED, at any price', () => {
  /*
    🔑 THE CHOSEN LIST COMES FROM A BROWSER. Pricing an unrecognised code would
    let a shop put anything on its own bill — including a metered add-on that
    must never be billed in advance.
  */
  const b = composePlanBasket(
    AVAILABLE,
    ['vendor_ai_addon', 'vendor_deep_search', 'not_a_real_sku', 'solo_vendor_monthly'],
    'monthly',
  );

  assert.equal(b.payable.length, 1, 'only the one real bundleable add-on survives');
  assert.equal(b.payable[0]!.skuCode, 'vendor_ai_addon');
  assert.equal(b.addonTotalPhp, 1500);
});

test('Deep Search can never reach a plan bill', () => {
  // It is metered (₱500 per search) and the owner ruled it stays pay-per-use.
  // It is not in `available` by construction, so asking for it changes nothing.
  const b = composePlanBasket(AVAILABLE, ['vendor_deep_search'], 'annual');
  assert.equal(b.payable.length, 0);
  assert.equal(b.addonTotalPhp, 0);
});

test('choosing nothing bills nothing', () => {
  const b = composePlanBasket(AVAILABLE, [], 'monthly');
  assert.equal(b.addonTotalPhp, 0);
  assert.equal(b.payable.length, 0);
  assert.equal(b.free.length, 0);
});
