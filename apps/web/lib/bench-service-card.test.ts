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
const BENCH = read('app/dashboard/[eventId]/vendors/_components/shortlist-categories.tsx');
const PAGE = read('app/dashboard/[eventId]/vendors/page.tsx');
const READER = read('lib/bench-service-cards.ts');

test('the scans read real files', () => {
  assert.ok(BENCH.length > 20000 && PAGE.length > 20000 && READER.length > 1500);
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

test('🔑 the bench card wears the service card only on the one-screen page, and adds — never replaces', () => {
  assert.match(BENCH, /\(\) => \(\{ face: replan, cards: serviceCardByVendorId \}\)/);
  assert.match(BENCH, /const svc = look\.face \? \(look\.cards\?\.\[v\.vendorId\] \?\? null\) : null;/);
  // 🃏 Card 14 (owner 20 Nov, "card 14 approved"): on the one-screen page the bench card is the MALL face —
  // `MallFaceBody`, the body Discover's card draws. The card's name leads, the supplier's own name is the shop line,
  // the price goes through `mallPrice`, and the couple's own record still takes the price slot.
  const mall = BENCH.slice(BENCH.indexOf('<MallFaceBody'), BENCH.indexOf('<span className="meta">'));
  assert.ok(mall.length > 200, 'the one-screen bench card no longer draws MallFaceBody');
  assert.match(mall, /name=\{svc\?\.name \?\? tileLabel\}/);
  assert.match(mall, /shop=\{\{ name: v\.name,/);
  assert.match(mall, /discount=\{hasRecordedPrice \? null : \(svc\?\.discountBadge \?\? null\)\}/);
  assert.match(mall, /mallPrice\(\{ perGuest: svc\.perGuest \?\? null, guests: mallEvent\.guests, price: svc\.priceText/);
  assert.match(mall, /priceSlot=\{recordedPrice\}/);
  // Includes, Not included and the gift live in the OPENED card on the mall face (`service-face.tsx` docblock).
  // The pre-replan bench keeps its shipped meta block, supplier name first.
  const meta = BENCH.slice(BENCH.indexOf('<span className="meta">'), BENCH.indexOf('</InspectorTrigger>'));
  assert.match(meta, /^<span className="meta">\s*<span className="vn">\{v\.name\}<\/span>/);
  // On this page every card has verbs, so it never takes the bare branch.
  assert.match(BENCH, /!actions \|\|\s*\(!look\.face &&\s*!actions\.build &&/);
});

test('🔑 "Price on request" is said only when the cards were READ, and never over a recorded price', () => {
  assert.match(
    BENCH,
    /look\.face && !hasRecordedPrice && !v\.includedWith && !svc\?\.priceText\s*\?\s*selfAdded\s*\?\s*'No price recorded'\s*:\s*look\.cards\s*\?\s*PRICE_ON_REQUEST\s*:\s*null/,
  );
  assert.match(BENCH, /priceMissing=\{cardPriceMissing\}/);
  // The marketplace card in "More to compare" obeys the same rule: the one face says `priceMissing` only when it has
  // no price — so the words still never sit over a recorded price.
  assert.match(BENCH, /price=\{svc\?\.priceText \?\? null\}\s*priceMissing=\{cardsRead \? PRICE_ON_REQUEST : null\}/);
  assert.match(BENCH, /cardsRead=\{!cardsUnread && \(moreAll \? true : moreCards !== null\)\}/);
  // Find v4 (2026-10-29): a shop's other card in the category ("also …") — the third shape, said only over a card READ.
  assert.match(BENCH, /: c\.card \? <span className="sc-price none">\{PRICE_ON_REQUEST\}<\/span> : null/);
  assert.equal(
    (BENCH.match(/look\.cards\s*\?\s*PRICE_ON_REQUEST|PRICE_ON_REQUEST\}|cardsRead \? PRICE_ON_REQUEST : null/g) ?? []).length,
    3,
    'one per card shape — no fourth, unguarded one',
  );
  assert.ok(!/Price on request/.test(BENCH), 'the words are typed in the bench — read them from the lib');
});

test('the gift is the one shared sentence, gated on the yes', () => {
  // Card 14: the couple's own card draws the mall face, which carries no gift line (it is in the opened card);
  // the marketplace card hands it to the one face, which draws it in its row layout.
  const mounts = BENCH.match(/\{svc\?\.givesSetnayanGift \? <SetnayanGiftLine className="sc-gift" \/> : null\}/g) ?? [];
  assert.equal(mounts.length, 1, 'the marketplace card lost its gift line, or a second ungated one appeared');
  assert.equal((BENCH.match(/<SetnayanGiftLine\b/g) ?? []).length, 1, 'a gift line that is not gated on the yes');
});

test('in a stacked list "earlier" is up — the arrange arrows and their hint say so', () => {
  // The arrows are the ONE action-button source now (2026-10-12 look sweep), drawn as icons.
  assert.match(BENCH, /icon=\{look\.face \? ArrowUp : ArrowLeft\}/);
  assert.match(BENCH, /icon=\{look\.face \? ArrowDown : ArrowRight\}/);
  assert.match(BENCH, /\? replan\s*\? 'Drag a card, or use ↑ ↓ to move it\. Long-press any card to start\.'\s*: 'Drag a card, or use ← → to move it\./);
  // The names a screen reader hears were always direction-free.
  // (ActionButton's `name` is its aria-label.)
  assert.match(BENCH, /name=\{`Move \$\{v\.name\} earlier`\}/);
});
