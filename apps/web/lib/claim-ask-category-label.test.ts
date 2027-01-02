/**
 * GUARD — THE APPROVE CARD NAMES THE SERVICE THE COUPLE PICKED (dec18 walk, 13 Dec 2026).
 *
 * The couple added "Donut Truck PH" under Food Carts; it is stored as the enum `misc` with the tile in `category_key`.
 * When the truck claimed the link, the couple's approve card said "Miscellaneous · Approve to give them what a booked
 * miscellaneous sees". `readClaimAccessAsks` now reads `category_key` and names the row through this function.
 *
 * Sabotage (13 Dec, reverted, red): `claimAskCategoryLabel` returning the enum label only (1).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { claimAskCategoryLabel } from './claim-ask-category-label';
import { claimAskLine } from './claim-access-asks';

/** The taxonomy's tile names as `getTaxonomy().tileLabel` hands them in (one row is enough here). */
const TILES = { food_cart: 'Food Carts' } as const;

test('1 · a Food Carts record stored as misc reads "Food Carts", never "Miscellaneous"', () => {
  const label = claimAskCategoryLabel('misc', 'food_cart', TILES);
  assert.equal(label, 'Food Carts');
  // Approve BOOKS them (owner, 13 Dec 2026), and the line says so; the category stands in front of it on the card.
  assert.equal(claimAskLine({ coordinator: false }), 'Approve books them: they see what a booked supplier sees.');
});

test('2 · a row with no category_key reads exactly as before', () => {
  assert.equal(claimAskCategoryLabel('photographer', null, TILES), 'Photographer');
  assert.equal(claimAskCategoryLabel(null, null, TILES), 'Supplier');
});

test("3 · a category_key that is not this row's tile is ignored (the enum label stands)", () => {
  assert.equal(claimAskCategoryLabel('photographer', 'food_cart', TILES), 'Photographer');
});

test('4 · the read asks for category_key and names each ask through the function', () => {
  const src = readFileSync(join(__dirname, 'claim-access-asks.server.ts'), 'utf8');
  assert.match(src, /event_vendors!event_access_requests_event_vendor_id_fkey\(vendor_name, category, category_key\)/);
  assert.match(src, /categoryLabel: claimAskCategoryLabel\(category, r\.record\?\.category_key \?\? null, tileLabel\)/);
  // The names are the ONE taxonomy's (Admin › Categories), never a seed copy in this file.
  assert.match(src, /const \{ tileLabel \} = await getTaxonomy\(\);/);
});
