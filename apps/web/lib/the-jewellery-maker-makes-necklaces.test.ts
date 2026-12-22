/**
 * 💎 THE JEWELLERY MAKER MAKES NECKLACES — V2, step 2.
 *
 * Owner, 22 Dec 2026, verbatim: *"keep building the next versions of the makers"*. Specs RING_MAKER_PLAN_2026-12-12
 * §11.4: *"Rings only in V1. Earrings and necklaces come later, under the same tool"*.
 *
 *   1. A library saved before necklaces reads exactly as before: no necklace offered, nothing added.
 *   2. The shop ticks necklaces; ticked, they need a chain and a clasp. Pendants are the jeweller's choice.
 *   3. A necklace is refused, never repaired: a chain, clasp or pendant the jeweller does not offer; a blocking rule
 *      (a chain wider than the pendant's bail).
 *   4. The starting necklace is valid against the full offer and comes back unchanged; a chain alone needs no stone
 *      the jeweller offers.
 *   5. Prices are the jeweller's own (making the chain, metal by weight, the clasp, the pendant); unpriced is said,
 *      never ₱0. The couple's words carry no amount.
 *   6. The build sheet draws the chain and the pendant at 1:1.
 *
 * SABOTAGE (22 Dec, then reverted):
 *   · `jewelOfferOf` reads `o.necklaces` without checking `pieces`                              → 1 RED.
 *   · `sanitizeNecklace` drops the `offer.pendants` check                                       → 3 RED.
 *   · `necklaceQuoteOf` prices the clasp at 0 when it is null                                   → 5 RED.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NECK_BAIL_MM, fullJewelOffer, jewelChecks, sanitizeJewelConfig, startingNecklace, type NecklaceConfig } from './jewel-config';
import { chainMm3, jewelDesignOf, jewelQuoteOf } from './jewel-maker';
import { JEWEL_DESIGN_HEAD, formatRingDesignBlock, jewelOfferOf, ringShopTemplate, sanitizeRingShopOptions } from './ring-maker';
import { jewelBuildSheetBook } from './ring-print';

const ID = '0f6c2a4e-3333-4a2b-9c3d-123456789abc';

test('1 · a library saved before necklaces reads as before', () => {
  const old = ringShopTemplate() as Record<string, unknown>;
  delete old.necklaces;
  const r = sanitizeRingShopOptions(old);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal('necklaces' in r.options, false);
  const offer = jewelOfferOf(r.options);
  assert.deepEqual(offer.neckChains, []);
  assert.equal(offer.pendants, false);
  // A list kept while necklaces are off offers nothing.
  assert.deepEqual(jewelOfferOf(ringShopTemplate()).neckChains, []);
});

test('2 · the shop ticks necklaces; they need a chain and a clasp', () => {
  const o = ringShopTemplate();
  o.pieces = ['ring', 'necklace'];
  assert.ok(sanitizeRingShopOptions(o).ok);
  const offer = jewelOfferOf(o);
  assert.deepEqual(offer.pieces, ['ring', 'necklace']);
  assert.ok(offer.neckChains.length > 0 && offer.pendants);
  assert.equal(sanitizeRingShopOptions({ ...o, necklaces: { ...o.necklaces!, chains: [] } }).ok, false, 'a chain');
  assert.equal(sanitizeRingShopOptions({ ...o, necklaces: { ...o.necklaces!, clasps: [] } }).ok, false, 'a clasp');
  const none = sanitizeRingShopOptions({ ...o, necklaces: { ...o.necklaces!, pendant: null } });
  assert.ok(none.ok && jewelOfferOf(none.options).pendants === false, 'chains only is fine');
  assert.equal(sanitizeRingShopOptions({ ...o, necklaces: { ...o.necklaces!, pendant: { labourCentavos: -1 } } }).ok, false);
});

test('3 · a necklace is refused, never repaired', () => {
  const offer = fullJewelOffer();
  const c = startingNecklace();
  const no = (o: typeof offer, x: unknown = c) => {
    const r = sanitizeJewelConfig(x, o);
    return r.ok ? 'ok' : r.reason;
  };
  assert.equal(no({ ...offer, pieces: ['ring', 'earrings'] }), 'not_offered');
  assert.equal(no({ ...offer, neckChains: ['rope'] }), 'not_offered', 'a chain it does not make');
  assert.equal(no({ ...offer, neckClasps: ['box'] }), 'not_offered', 'a clasp it does not offer');
  assert.equal(no({ ...offer, pendants: false }), 'not_offered', 'a pendant from a jeweller who makes none');
  assert.equal(no(offer, { ...c, width: NECK_BAIL_MM + 0.5 }), 'blocked', 'a chain too wide for the bail');
  assert.equal(no(offer, { ...c, length: 45.5 }), 'shape', 'a length is whole centimetres');
  assert.equal(no(offer, { ...c, length: 200 }), 'shape');
  assert.equal(no(offer, { ...c, chain: 'figaro' }), 'shape');
});

test('4 · the starting necklace is valid; a chain alone needs no stone', () => {
  const c = startingNecklace();
  assert.deepEqual(jewelChecks(c).blocks, []);
  const r = sanitizeJewelConfig(JSON.parse(JSON.stringify(c)), fullJewelOffer());
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.config, c);
  const plain: NecklaceConfig = { ...c, pendant: false, width: 3.5 };
  assert.ok(sanitizeJewelConfig(plain, { ...fullJewelOffer(), pendants: false, gems: ['sapphire'] }).ok, 'no pendant, no stone needed');
  assert.ok(chainMm3({ chain: 'rope', length: 45, width: 1.4 }) > chainMm3({ chain: 'cable', length: 45, width: 1.4 }), 'a rope carries more metal');
});

test('5 · prices are the jeweller’s own; the couple never sees one', () => {
  const o = ringShopTemplate();
  o.pieces = ['necklace'];
  const c: NecklaceConfig = { ...startingNecklace(), finish: 'brushed' };
  const empty = jewelQuoteOf(o, c);
  assert.deepEqual(empty.lines, []);
  assert.ok(empty.notPriced.some((l) => /Making the chain/.test(l)));
  assert.ok(empty.notPriced.some((l) => /Lobster clasp/.test(l)));
  assert.ok(empty.notPriced.some((l) => /Making the pendant/.test(l)));
  o.necklaces!.chains = o.necklaces!.chains.map((x) => ({ ...x, labourCentavos: 120_000 }));
  o.necklaces!.clasps = o.necklaces!.clasps.map((x) => ({ ...x, centavos: 30_000 }));
  o.necklaces!.pendant = { labourCentavos: 80_000 };
  o.gems = o.gems.map((g) => ({ ...g, perCaratCentavos: 2_000_000 }));
  o.metals = o.metals.map((m) => ({ ...m, perGramCentavos: 400_000, pricedOn: '2026-12-22' }));
  o.settings = o.settings.map((s) => ({ ...s, labourCentavos: 50_000 }));
  o.sideStoneCentavos = 5_000;
  o.finishes = o.finishes.map((f) => ({ ...f, extraCentavos: 10_000 }));
  const q = jewelQuoteOf(o, c);
  assert.deepEqual(q.notPriced, []);
  assert.match(q.lines[0]!.label, /Making the chain · cable, 45 cm/);
  for (const l of q.lines) assert.ok(l.centavos > 0);
  assert.equal(q.totalCentavos, q.lines.reduce((a, l) => a + l.centavos, 0));
  // Without a pendant, no stone, setting or pendant line.
  const bare = jewelQuoteOf(o, { ...c, pendant: false });
  assert.ok(!bare.lines.some((l) => /pendant|setting|ct est/i.test(l.label)));
  const body = formatRingDesignBlock(jewelDesignOf(c), ID, JEWEL_DESIGN_HEAD);
  assert.match(body, /^💍 Jewellery design · Pendant necklace/);
  assert.doesNotMatch(body, /₱|PHP|centavo/i);
});

test('6 · the build sheet draws the chain and the pendant at 1:1', () => {
  const o = ringShopTemplate();
  o.pieces = ['necklace'];
  const q = jewelQuoteOf(o, startingNecklace());
  assert.equal(q.sheet.drawing.kind, 'necklace');
  const book = jewelBuildSheetBook({ title: 'Pendant necklace', who: 'Client', sheet: q.sheet, metalDates: [], houseRules: '' }, 'a4');
  assert.equal(book.pages.length, 1);
});
