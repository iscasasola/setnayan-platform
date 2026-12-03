/**
 * THE SERVICE CARD ON THE COUPLE'S SUPPLIERS PAGE (owner 2026-10-07 · PR2).
 *
 * A card in a category row is the supplier's own service card: the service's
 * name and running offer, the price, what is included and what is not. Three
 * things this must never do, each of which renders as a perfectly ordinary card:
 *
 *   1. print a price a shop has chosen to hide from the public;
 *   2. advertise an offer that has ended, or "Untitled service", or "from ₱—";
 *   3. say "Price on request" because a READ failed.
 *
 * The first half executes the decision; the second reads the wiring.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { benchServiceCard, PRICE_ON_REQUEST } from '@/lib/bench-service-card';
import type { StoredServiceCard } from '@/lib/service-card-snapshot';

const NOW = new Date('2026-10-08T00:00:00Z');
const CATERING: StoredServiceCard = {
  title: 'Plated dinner · 150 guests',
  category: 'catering',
  pricing_basis: 'fixed',
  starting_price_php: 197000,
  crew_meal_included: true,
  transport_included: false,
  transport_flat_fee_php: 1500,
  includes_setnayan_gift: true,
  primary_photo_r2_key: 'r2://setnayan-media/cover.jpg',
};
const card = (over: Partial<Parameters<typeof benchServiceCard>[0]> = {}) =>
  benchServiceCard({ service: CATERING, hidePrices: false, coverUrl: 'https://cdn.example/cover.jpg', now: NOW, ...over });

test('the card says the service’s own name, its price, and what the price leaves out', () => {
  const c = card({
    inclusions: [{ label: 'Tasting for 4' }, { label: 'Dessert bar' }],
  });
  assert.equal(c.name, 'Plated dinner · 150 guests');
  assert.equal(c.priceText, 'from ₱197,000');
  assert.equal(c.includesLine, 'Includes: Tasting for 4 · Dessert bar');
  assert.deepEqual(c.notIncluded, ['transport (+₱1,500)']);
  assert.equal(c.givesSetnayanGift, true);
  assert.equal(c.coverUrl, 'https://cdn.example/cover.jpg');
});

test('🔑 a service with no title is named by its category — never "Untitled service"', () => {
  // `title` is NULL on live services (measured on production 2026-09-09).
  const c = card({ service: { ...CATERING, title: null } });
  assert.equal(c.name, 'Catering');
  assert.notEqual(card({ service: { ...CATERING, title: '   ' } }).name, 'Untitled service');
  assert.equal(card({ service: { ...CATERING, title: null, category: null } }).name, 'Service');
});

test('🔑 a card with no price set says nothing — never "from ₱—"', () => {
  const c = card({ service: { ...CATERING, starting_price_php: null } });
  assert.equal(c.priceText, null);
  assert.ok(PRICE_ON_REQUEST.length > 5);
});

test('🔑 a shop that hides its prices shows no peso figure anywhere on the card', () => {
  const c = card({
    hidePrices: true,
    discounts: [{ discount_type: 'early_booking', rate: 10, unit: 'pct' }],
    inclusions: [{ label: 'Tasting for 4' }],
    brackets: [{ price_php: 150000 }],
  });
  assert.equal(c.priceText, null, 'the price leaked');
  assert.equal(c.discountBadge, null, 'a "10% off" gives the figure away');
  assert.equal(c.includesLine, 'Includes: Tasting for 4', 'an included line carries a figure');
  assert.deepEqual(c.notIncluded, ['transport'], 'the transport fee leaked, or a "by distance" claim was invented');
  const everything = JSON.stringify(c);
  assert.ok(!/₱|\d{3}/.test(everything.replace('150 guests', '')), `a figure survived: ${everything}`);
  // The gift line carries no peso, so it stays — and so does the name.
  assert.equal(c.givesSetnayanGift, true);
  assert.equal(c.name, 'Plated dinner · 150 guests');
});

test('🔑 an offer that has ended is not advertised; a running one is', () => {
  const ended = card({
    discounts: [{ discount_type: 'promo', rate: 20, unit: 'pct', expires_at: '2026-10-01T00:00:00Z' }],
  });
  assert.equal(ended.discountBadge, null);
  const running = card({
    discounts: [
      { discount_type: 'promo', rate: 20, unit: 'pct', expires_at: '2026-10-01T00:00:00Z' },
      { discount_type: 'early_booking', rate: 10, unit: 'pct', expires_at: '2026-12-01T00:00:00Z' },
      { discount_type: 'off_peak', rate: 5, unit: 'pct', expires_at: null },
    ],
  });
  assert.equal(running.discountBadge, 'Early booking · 10% off', 'the best RUNNING offer wins — not the ended 20%');
});

// ── the wiring ────────────────────────────────────────────────────────────
const WEB = join(import.meta.dirname, '..');
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));
// Owner 3 Dec 2026: retire the old bench — the service card a couple meets is Find's grid now (`find-grid.tsx`).
const FIND = read('app/dashboard/[eventId]/vendors/_components/find-grid.tsx');
const PAGE = read('app/dashboard/[eventId]/vendors/page.tsx');
const READER = read('lib/bench-service-cards.ts');

test('the scans read real files', () => {
  assert.ok(FIND.length > 5000 && PAGE.length > 20000 && READER.length > 1500);
});

test('🔑 the reader returns only switched-on cards, and null — never {} — when a read fails', () => {
  const selects = READER.match(/\.from\('vendor_services'\)[\s\S]*?;/g) ?? [];
  assert.equal(selects.length, 2, 'expected the two reads (picks · the category’s cards)');
  for (const q of selects) {
    assert.match(q, /\.eq\('is_active', true\)/, 'a switched-off card would reach a couple');
  }
  const failures = READER.match(/if \(error\) \{[\s\S]*?\}/g) ?? [];
  assert.equal(failures.length, 2);
  for (const f of failures) assert.match(f, /return null;/, 'a failed read came back as "no cards"');
  assert.equal((READER.match(/catch \(err\) \{[\s\S]*?return null;/g) ?? []).length, 2);
  assert.match(READER, /fetchVendorsHidingPricesPublicly\(admin, shopIds\)/);
  assert.match(READER, /hidePrices: hiding\.has\(row\.vendor_profile_id\)/);
  // Media is a stored ref — resolved, never handed to an <img> raw.
  // 🔒 …through the Free-files rule, with the public resolver for a verified shop (lib/free-shop-files.ts, spec § ★ J).
  assert.match(READER, /shopFileUrl\(row\.primary_photo_r2_key, serves, publicUrlForStoredAsset\)/);
  assert.match(READER, /\n\s+coverUrl,\n/);
  assert.ok(!/createAdminClient/.test(READER), 'the reader mints its own admin client — pass it in');
});

test('🔑 the page reads cards only for the couple’s OWN picks, in the pass that already has the ids', () => {
  // `serviceIdByVendor` is built from the couple's RLS-scoped event_vendors read.
  assert.match(PAGE, /cardsAt \? fetchBenchServiceCards\(admin, serviceIdByVendor, cardsAt\) : Promise\.resolve\(null\)/);
  assert.match(PAGE, /fetchVendorPhotoMaps\(supabase, eventId, isExploreReplanEnabled\(\) \? new Date\(\) : null\)/);
  // The bench retired (owner 3 Dec 2026); My list reads which suppliers have their own card from the same map.
  assert.match(PAGE, /ownCardVendorIds: new Set\(Object\.keys\(photoMaps\.serviceCardByVendorId \?\? \{\}\)\)/);
  assert.equal((PAGE.match(/fetchBenchServiceCards\(/g) ?? []).length, 1, 'a second read of the same cards');
});

test('🔑 Find’s card is the ONE service card face — the mall face, never a card of its own', () => {
  // 🃏 Card 14 (owner 20 Nov): the mall face — the card's name leads, the shop is the shop line, the price goes through
  // `mallPrice`. Re-pointed from the bench (owner 3 Dec 2026).
  const face = FIND.slice(FIND.indexOf('<ServiceFace'), FIND.indexOf('footer='));
  assert.ok(face.length > 200, 'Find no longer draws the shipped ServiceFace');
  assert.match(face, /layout="mall"/);
  assert.match(face, /name=\{c\.name \|\| item\.tileLabel\}/);
  assert.match(face, /shop=\{\{ name: item\.shop\.name,/);
  assert.match(face, /mallPrice=\{c\.priceText \? mallPrice\(\{ perGuest: c\.perGuest \?\? null, guests, price: c\.priceText/);
  assert.equal((FIND.match(/<ServiceFace\b/g) ?? []).length, 1, 'a second card shape in Find');
});

test('🔑 "Price on request" is said only over cards that were READ', () => {
  // A failed read is "Couldn't read suppliers" (`read === null`) — the cards, and their words, draw only after it.
  const readFail = FIND.indexOf('read === null ? (');
  const words = FIND.indexOf('priceMissing={PRICE_ON_REQUEST}');
  assert.ok(readFail > 0 && words > readFail, 'the price words can draw over a read that failed');
  assert.equal((FIND.match(/PRICE_ON_REQUEST/g) ?? []).length, 2, 'one import, one use — no second, unguarded one');
  assert.ok(!/Price on request/.test(FIND), 'the words are typed in Find — read them from the lib');
});

test('the gift is the one shared sentence, gated on the yes', () => {
  const mounts = FIND.match(/gift=\{c\.givesSetnayanGift \? <SetnayanGiftLine className="sc-gift" \/> : null\}/g) ?? [];
  assert.equal(mounts.length, 1, 'Find’s card lost its gift line');
  assert.equal((FIND.match(/<SetnayanGiftLine\b/g) ?? []).length, 1, 'a gift line that is not gated on the yes');
});

// Owner 3 Dec 2026: retire the old bench — its arrange arrows (↑ ↓ / ← →) left with its hand-arranged rail.
