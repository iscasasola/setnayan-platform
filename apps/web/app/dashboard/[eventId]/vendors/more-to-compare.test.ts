/**
 * MORE TO COMPARE (owner 2026-10-07 · Suppliers PR2) → THE FIND GRID (owner 3 Dec 2026).
 *
 * Owner 3 Dec: retire the old bench. "More to compare" lived only in the deleted `shortlist-categories.tsx` (its
 * heading, its sort, its loading state, its exclusion of suppliers already on the page, its verbs) and its server action
 * `_actions/inline-more-row.ts` is no longer reached — those tests are retired with it. The approved Find
 * (`prototypes/suppliers_simplest_2026-12-02/` S1 · E3) draws an already-listed supplier as "In your list" rather than
 * hiding them, so the exclusion rule does not carry over.
 *
 * What still applies, re-pointed to the Find grid (`lib/find-grid.ts`, `_components/find-grid.tsx`):
 *   · a supplier whose name is withheld is not named by their own card — title, showcase or shop address;
 *   · a failed read never reads as a count or as "Nobody" (E3: "Couldn't read suppliers");
 *   · the words say supplier, never vendor.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { withholdCardNames, type BenchServiceCard } from '@/lib/bench-service-card';
import { findGridItems, findCountWords, addYourselfWords } from '@/lib/find-grid';
import type { BenchMarketResult } from '@/lib/market-shop-names.server';

const WEB = join(import.meta.dirname, '..', '..', '..', '..');
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));
const GRID = read('app/dashboard/[eventId]/vendors/_components/find-grid.tsx');

// ── a withheld name stays withheld ────────────────────────────────────────
const CARD_A: BenchServiceCard = {
  name: 'Kusina ni Lola · Plated dinner',
  priceText: 'from ₱197,000',
  discountBadge: null,
  includesLine: 'Includes: Tasting for 4',
  notIncluded: ['transport'],
  givesSetnayanGift: true,
  coverUrl: 'https://cdn.example/a.jpg',
};

test('🔑 a supplier whose name is withheld is not named by their own card', () => {
  const cards = { a: CARD_A, b: { ...CARD_A, name: 'Open Kitchen · Buffet' } };
  const out = withholdCardNames(cards, ['a', 'not-in-the-record']);
  assert.equal(out.a?.name, '', 'the title — which carries the business name — crossed to the browser');
  // 🎞 …and not by their photos either (12 Nov slideshow): the showcase goes with the name. The cover stays, as before.
  assert.deepEqual(out.a?.photos, [], 'a withheld supplier\'s showcase photos crossed to the browser');
  // 🃏 …and not by the grown card's address either (2026-11-13): `/{slug}?service=` names the shop.
  assert.equal(out.a?.detailsHref, null, "a withheld supplier's shop address crossed to the browser");
  assert.deepEqual(
    { ...out.a, name: CARD_A.name, photos: undefined, detailsHref: undefined },
    { ...CARD_A, photos: undefined, detailsHref: undefined },
    'everything else on the card is kept',
  );
  assert.equal(out.b?.name, 'Open Kitchen · Buffet', 'a supplier with a revealed name lost their title');
  assert.equal(cards.a.name, CARD_A.name, 'the input was mutated');
});

test('🔑 the Find grid withholds a hidden shop\'s card title, photos and address (owner 3 Dec: retire the old bench)', () => {
  const shop = (id: string, anon: boolean) =>
    ({ vendorProfileId: id, name: anon ? 'A caterer' : 'Open Kitchen', nameAnonymized: anon, city: null, rating: null, reviewCount: 0, verified: false }) as unknown as BenchMarketResult;
  const items = findGridItems({
    shops: [shop('a', true), shop('b', false)],
    cards: [
      { serviceId: 'sa', profileId: 'a', service: 'catering', card: { ...CARD_A, photos: ['x.jpg'], detailsHref: '/kusina?service=sa' }, fromPhp: null },
      { serviceId: 'sb', profileId: 'b', service: 'catering', card: { ...CARD_A, name: 'Open Kitchen · Buffet' }, fromPhp: null },
    ],
    tileOfService: new Map([['catering', { tile: 'catering', label: 'Catering' }]]),
    inList: new Set(),
  });
  const a = items.find((i) => i.profileId === 'a')!;
  assert.equal(a.card.name, '', 'the title — which carries the business name — crossed to the browser');
  assert.deepEqual(a.card.photos, [], "a withheld supplier's showcase photos crossed to the browser");
  assert.equal(a.card.detailsHref, null, "a withheld supplier's shop address crossed to the browser");
  assert.equal(items.find((i) => i.profileId === 'b')!.card.name, 'Open Kitchen · Buffet');
});

test('🔑 a failed read never reads as a count or as "Nobody" (E3)', () => {
  assert.match(GRID, /\{read && !noneListed && !wordCategory \? \(\s*<p className="[^"]*" data-find-count="">/, 'the count draws on a failed read');
  assert.match(GRID, /\{read === null \? \(\s*<CouldntRead\s+what="suppliers"/, 'a failed read is not "Couldn\'t read suppliers"');
  // "Nobody" is said only after a read that worked and was empty.
  const none = GRID.indexOf('data-find-none=""');
  assert.ok(none > GRID.indexOf('read === null ?'), 'the empty sentence draws before the failure is ruled out');
});

test('the Find words say supplier, never vendor', () => {
  const said = [
    findCountWords({ items: [], availability: 'unknown' as never, days: [], more: false }),
    addYourselfWords(''),
    addYourselfWords('Rosas'),
    ...[...GRID.replace("useClosedReason('vendors')", '').matchAll(/'([^']*)'|`([^`]*)`|>([^<>{}]+)</g)].map((m) => m[1] ?? m[2] ?? m[3] ?? ''),
  ];
  for (const s of said) assert.ok(!/\bvendor/i.test(s) || /vendor_profile_id/.test(s), `"${s}" says vendor`);
});
