/**
 * 🛍 SUPPLIERS › FIND — the grid's rules (owner 3 Dec 2026, drawing `prototypes/suppliers_simplest_2026-12-02/` S1–S3).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FindCardRow } from './find-service-cards';
import type { BenchMarketResult } from './market-shop-names.server';
import { addYourselfWords, findCountWords, findGridItems, findQueryTokens } from './find-grid';

const shop = (id: string, extra: Partial<BenchMarketResult> = {}): BenchMarketResult => ({
  vendorProfileId: id,
  name: `Shop ${id}`,
  nameAnonymized: false,
  city: 'Lipa',
  logoUrl: null,
  rating: 4.8,
  reviewCount: 10,
  slug: id,
  tiles: [],
  verified: true,
  ...extra,
});
const card = (profileId: string, service: string, serviceId: string): FindCardRow => ({
  serviceId,
  profileId,
  service,
  fromPhp: null,
  card: {
    name: `${service} by ${profileId}`,
    priceText: null,
    discountBadge: null,
    includesLine: null,
    notIncluded: [],
    givesSetnayanGift: false,
    coverUrl: null,
    detailsHref: `/${profileId}?service=${serviceId}`,
  },
});
const tiles = new Map([
  ['florist', { tile: 'florist', label: 'Florist' }],
  ['lights_sound', { tile: 'lights_sound', label: 'Lights & Sounds' }],
]);

test('a shop with two services shows two cards, each under its own category, in the shops’ order', () => {
  const items = findGridItems({
    shops: [shop('b'), shop('a')],
    cards: [card('a', 'florist', 's1'), card('b', 'florist', 's2'), card('a', 'lights_sound', 's3')],
    tileOfService: tiles,
    inList: new Set(['a']),
  });
  assert.deepEqual(
    items.map((i) => [i.profileId, i.tile, i.inList]),
    [
      ['b', 'florist', false],
      ['a', 'florist', true],
      ['a', 'lights_sound', true],
    ],
  );
});

test('a shop that said no to this event offers its chat, not Add; on the list, the list says it', () => {
  const items = findGridItems({
    shops: [shop('a'), shop('b'), shop('c')],
    cards: [card('a', 'florist', 's1'), card('b', 'florist', 's2'), card('c', 'florist', 's3')],
    tileOfService: tiles,
    inList: new Set(['b']),
    saidNo: new Map([['a', 't1'], ['b', 't2']]),
  });
  assert.deepEqual(items.map((i) => i.saidNoThreadId), ['t1', null, null]);
});

test('a card outside the scope is never drawn', () => {
  const items = findGridItems({ shops: [shop('a')], cards: [card('a', 'catering', 's9')], tileOfService: tiles, inList: new Set() });
  assert.equal(items.length, 0);
});

test('a withheld shop’s card loses its title and its address with the name', () => {
  const [item] = findGridItems({
    shops: [shop('a', { nameAnonymized: true })],
    cards: [card('a', 'florist', 's1')],
    tileOfService: tiles,
    inList: new Set(),
  });
  assert.equal(item!.card.name, '');
  assert.equal(item!.card.detailsHref, null);
});

test('the words: the count line says what was checked, and Add yourself names the search', () => {
  assert.equal(findCountWords({ items: [], availability: 'checked', days: ['2027-06-12'], more: false }), '0 service cards · free on Jun 12');
  assert.match(findCountWords({ items: [], availability: 'unread', days: [], more: true }), /couldn't check dates/);
  assert.equal(addYourselfWords('Rosas'), 'Add “Rosas” yourself');
  assert.deepEqual(findQueryTokens('  Rosas  Florals!! x'), ['rosas', 'florals']);
});

test('the read reuses the shipped pieces — the findable rule, the date refusals, the one card read — and is not a server action', () => {
  const src = readFileSync(join(process.cwd(), 'lib/find-grid.server.ts'), 'utf8');
  for (const piece of ['FINDABLE_SHOP_GATE', 'readCardRefusals', 'keepFreeCards', 'fetchMarketCategoryCards', 'namedMarketShops', 'eventSearchScopeOf']) {
    assert.ok(src.includes(piece), `${piece} is the shipped piece`);
  }
  assert.doesNotMatch(src, /^'use server'/m);
});
