/**
 * 🏷 A PRODUCT NAME CARRIES NO NUMBER (owner 9 Dec 2026): "Supplier Plus / Supplier Pro / Supplier Ultra",
 * "Event Plus / Event Pro / Event Ultra"; the Papic packs are Papic Small · Medium · Large. A name stays true when a
 * size, count or price changes, and the size always shows BESIDE the name, read from its own field.
 *
 * Holds: every Apple product's name and every supplier plan label has no digit; a Papic pack reads its size beside
 * its name wherever the one pack reader (`shopGiftPacksFrom`) or the app (`iapProductLabel`) names it; a catalogue
 * title still named by its count is never doubled ("Papic 150 · 150 credits").
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { papicPackName, shopGiftPacksFrom, giftItemsOf } from '@/lib/shop-gifts';
import { IAP_PRODUCTS, IAP_SUPPLIER_GIFT_PRODUCTS, iapProductLabel } from '@/lib/iap/products';
import { SUPPLIER_PLAN_PRODUCTS } from '@/lib/iap/supplier-plans';
import { TIER_LABEL } from '@/lib/vendor-tier-caps';

test('no Apple product, gift or supplier plan names a number', () => {
  for (const p of [...IAP_PRODUCTS, ...IAP_SUPPLIER_GIFT_PRODUCTS]) {
    assert.doesNotMatch(p.appStoreName, /\d/, `${p.productId} is named "${p.appStoreName}"`);
  }
  for (const p of SUPPLIER_PLAN_PRODUCTS) assert.doesNotMatch(p.name, /\d/, p.productId);
  for (const [tier, label] of Object.entries(TIER_LABEL)) assert.doesNotMatch(label, /\d/, `${tier} is labelled "${label}"`);
});

test('the Papic packs are Small · Medium · Large, by credits, and their gifts follow', () => {
  const papic = IAP_PRODUCTS.filter((p) => p.kind === 'papic-credits').map((p) => [p.credits, p.appStoreName]);
  assert.deepEqual(papic, [[150, 'Papic Small'], [1_000, 'Papic Medium'], [3_000, 'Papic Large']]);
  const gifts = IAP_SUPPLIER_GIFT_PRODUCTS.filter((p) => p.credits !== null).map((p) => p.appStoreName);
  assert.deepEqual(gifts, ['Gift · Papic Small', 'Gift · Papic Medium', 'Gift · Papic Large']);
});

test('a pack’s size shows beside its name, read from its own credits', () => {
  assert.equal(papicPackName('Papic Small', 150), 'Papic Small · 150 credits');
  assert.equal(papicPackName('Papic Medium', 1_000), 'Papic Medium · 1,000 credits');
  assert.equal(papicPackName('  Papic Large ', 3_000), 'Papic Large · 3,000 credits');
  assert.equal(papicPackName('Papic One', 1), 'Papic One · 1 credit');
  // A catalogue row still named by its count (before the rename lands) is not doubled.
  assert.equal(papicPackName('Papic 150', 150), 'Papic 150');
  assert.equal(papicPackName('Papic 1000', 1_000), 'Papic 1000');
  assert.equal(papicPackName('Papic · 3,000 credits', 3_000), 'Papic · 3,000 credits');
  // No size to show: the name alone, never "· 0 credits".
  assert.equal(papicPackName('Papic Small', 0), 'Papic Small');
});

test('the one pack reader names every Papic pack with its size; an unlock keeps its name', () => {
  const packs = shopGiftPacksFrom([
    { code: 'PAPIC_GUEST_1K', title: 'Papic Medium', credits: 1_000, pricePhp: 499 },
    { code: 'PAPIC_GUEST_150', title: 'Papic Small', credits: 150, pricePhp: 99 },
    { code: 'EVENT_PLUS', title: 'Event Plus', credits: 1, pricePhp: 2_990 },
  ]);
  assert.deepEqual(
    packs.map((p) => p.title),
    ['Papic Small · 150 credits', 'Papic Medium · 1,000 credits', 'Event Plus'],
  );
  // What the couple reads on a quote carries the size too.
  assert.deepEqual(giftItemsOf([{ title: packs[1]!.title, kind: 'papic' }, { title: packs[1]!.title, kind: 'papic' }]), [
    '2 × Papic Medium · 1,000 credits',
  ]);
});

test('the app names a Papic product with its size; every other product by its name', () => {
  const small = IAP_PRODUCTS.find((p) => p.serviceKey === 'PAPIC_GUEST_150' && p.kind === 'papic-credits')!;
  assert.equal(iapProductLabel(small), 'Papic Small · 150 credits');
  const giftLarge = IAP_SUPPLIER_GIFT_PRODUCTS.find((p) => p.serviceKey === 'PAPIC_GUEST')!;
  assert.equal(iapProductLabel(giftLarge), 'Gift · Papic Large · 3,000 credits');
  const plus = IAP_PRODUCTS.find((p) => p.serviceKey === 'EVENT_PLUS')!;
  assert.equal(iapProductLabel(plus), 'Event Plus');
});
