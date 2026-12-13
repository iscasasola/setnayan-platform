/**
 * GUARD — THE CLAIM DOOR CARRIES WHAT THE COUPLE TYPED (dec18 walk, 13 Dec 2026; the owner's own wedding is the first
 * live run).
 *
 * Walked as people would: the couple adds "Donut Truck PH" by hand under Food Carts, with a contact and a mobile, and
 * shares the link. On the supplier's "Check your shop" slide the door showed:
 *
 *   1. "Number · Add" — the couple's mobile lives on the contact card (`event_manual_vendors.contact_number`) and
 *      "Add your own" never writes `event_vendors.contact_phone`, the only number `fetchClaimLandingByToken` read;
 *   2. "Covers · Miscellaneous" — Food Carts is stored as the enum `misc` with the tile in `category_key`, and the door
 *      labelled the service by the enum (`displayServiceLabel('misc')`) instead of the tile the couple picked.
 *
 * (1) is held on the reader (it imports `server-only`, so it cannot load here). (2) is held on the
 * claim door's server read, which names each recorded service by its picked tile (`pickedTileLabel`).
 *
 * Sabotage (13 Dec, each reverted, each red): the card read back to `.select('contact_person')` (1) · the row's own phone no
 * longer preferred (1) · the server label back to `displayServiceLabel(category)` (2).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const read = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8');

test("1 · the claim reader reads the card's number and falls back to it when the row has none", () => {
  // `lib/vendor-invites.ts` imports `server-only`, so it is held at the source, like the other server readers here.
  const src = read('lib', 'vendor-invites.ts');
  const body = src.slice(src.indexOf('export async function fetchClaimLandingByToken'));
  assert.match(body, /\.from\('event_manual_vendors'\)\s*\.select\('contact_person, contact_number'\)/);
  assert.match(body, /cardNumber = \(\(card\?\.contact_number as string \| null\) \?\? ''\)\.trim\(\) \|\| null;/);
  // The row's own phone first; the card's number only when the row has none — never a made-up one.
  assert.match(body, /contact_phone: \(\(parentRow\.contact_phone as string \| null\) \?\? ''\)\.trim\(\) \|\| cardNumber,/);
});

test('2 · the door names a recorded service by the tile the couple picked, the enum label only as a fallback', () => {
  const src = read('lib', 'claim-door.server.ts');
  assert.match(src, /label: pickedTileLabel\(category, r\.category_key, tileLabel\) \?\? displayServiceLabel\(category\),/);
  assert.match(src, /const \{ tileLabel \} = await getTaxonomy\(\);/);
  // Named on the SERVER, so the door's record and its draft agree (a label changed only on the door drew "Changed"
  // beside Covers — a change the couple would be asked to approve that nobody made).
  assert.doesNotMatch(read('app', 'open-shop', '_components', 'claim-door.tsx'), /tileLabelOf/);
});

test('3 · pickedTileLabel: Food Carts stored as misc reads Food Carts; no key or a foreign key reads nothing', async () => {
  const { pickedTileLabel } = await import('./claim-ask-category-label');
  const tiles = { food_cart: 'Food Carts' };
  assert.equal(pickedTileLabel('misc', 'food_cart', tiles), 'Food Carts');
  assert.equal(pickedTileLabel('misc', null, tiles), null);
  assert.equal(pickedTileLabel('photographer', 'food_cart', tiles), null);
});
