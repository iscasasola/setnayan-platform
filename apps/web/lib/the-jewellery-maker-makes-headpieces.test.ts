/**
 * 💎 THE JEWELLERY MAKER MAKES BRIDAL HEADPIECES AND FLOWER-GIRL TIARAS — V2, step 3.
 *
 * Owner, 22 Dec 2026, verbatim: *"keep building the next versions of the makers"*. The owner had already added
 * headpiece and tiara to the jewellery services (`PLANNED_MAKER_SERVICES.jewellery`, lib/makers.ts).
 *
 *   1. A library saved before headpieces reads as before; ticked, headpieces need a base, a motif and a wearer.
 *   2. A headpiece is refused, never repaired: a base, motif, wearer or pearls the jeweller does not offer; a size the
 *      wearer cannot wear (a bride's span on a flower girl).
 *   3. Both starting headpieces (bride, flower girl) are valid against the full offer and come back unchanged.
 *   4. Prices are the jeweller's own (making the base, the motif, metal by weight, small stones, each pearl); unpriced
 *      is said, never ₱0. Metal-only has no stone or pearl line. The couple's words carry no amount.
 *   5. The build sheet draws the front across the page, with a comb's teeth.
 *   6. The piece kind was allowed in the database from the earrings' migration.
 *
 * SABOTAGE (22 Dec, then reverted):
 *   · `sanitizeHeadpiece` drops the `offer.pearls` check                                   → 2 RED.
 *   · `headpieceQuoteOf` prices pearls from the small-stone price                          → 4 RED.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HEAD_SPAN_MM, fullJewelOffer, headLayout, jewelChecks, sanitizeJewelConfig, startingHeadpiece, type HeadpieceConfig } from './jewel-config';
import { headpieceMm3, jewelDesignOf, jewelQuoteOf } from './jewel-maker';
import { JEWEL_DESIGN_HEAD, formatRingDesignBlock, jewelOfferOf, ringShopTemplate, sanitizeRingShopOptions } from './ring-maker';
import { jewelBuildSheetBook } from './ring-print';

const ID = '0f6c2a4e-4444-4a2b-9c3d-123456789abc';

test('1 · an old library reads as before; ticked, headpieces need their lists', () => {
  const old = ringShopTemplate() as Record<string, unknown>;
  delete old.headpieces;
  const r = sanitizeRingShopOptions(old);
  assert.ok(r.ok && !('headpieces' in r.options) && jewelOfferOf(r.options).headBases.length === 0);
  const o = ringShopTemplate();
  o.pieces = ['ring', 'headpiece'];
  assert.ok(sanitizeRingShopOptions(o).ok);
  assert.deepEqual(jewelOfferOf(o).headWearers, ['bride', 'child']);
  assert.equal(sanitizeRingShopOptions({ ...o, headpieces: { ...o.headpieces!, bases: [] } }).ok, false);
  assert.equal(sanitizeRingShopOptions({ ...o, headpieces: { ...o.headpieces!, motifs: [] } }).ok, false);
  assert.equal(sanitizeRingShopOptions({ ...o, headpieces: { ...o.headpieces!, wearers: [] } }).ok, false);
  const noPearls = sanitizeRingShopOptions({ ...o, headpieces: { ...o.headpieces!, pearl: null } });
  assert.ok(noPearls.ok && jewelOfferOf(noPearls.options).pearls === false);
});

test('2 · a headpiece is refused, never repaired', () => {
  const offer = fullJewelOffer();
  const c = startingHeadpiece('bride');
  const no = (o: typeof offer, x: unknown = c) => {
    const r = sanitizeJewelConfig(x, o);
    return r.ok ? 'ok' : r.reason;
  };
  assert.equal(no({ ...offer, pieces: ['ring'] }), 'not_offered');
  assert.equal(no({ ...offer, headBases: ['comb'] }), 'not_offered');
  assert.equal(no({ ...offer, headMotifs: ['bars'] }), 'not_offered');
  assert.equal(no({ ...offer, headWearers: ['child'] }), 'not_offered', 'a bride’s piece from a flower-girl-only shop');
  assert.equal(no({ ...offer, pearls: false }), 'not_offered', 'pearls from a jeweller who sets none');
  assert.ok(no({ ...offer, pearls: false }, { ...c, accent: 'stones' }) === 'ok', 'stones only is fine');
  assert.equal(no(offer, { ...c, wearer: 'child', span: HEAD_SPAN_MM.bride.max }), 'blocked', 'too wide for a child');
  assert.equal(no(offer, { ...c, span: HEAD_SPAN_MM.child.min }), 'shape', 'too narrow for a bride');
  assert.equal(no(offer, { ...c, base: 'crown' }), 'shape');
});

test('3 · both starting headpieces are valid and come back unchanged', () => {
  for (const w of ['bride', 'child'] as const) {
    const c = startingHeadpiece(w);
    assert.deepEqual(jewelChecks(c).blocks, [], w);
    const r = sanitizeJewelConfig(JSON.parse(JSON.stringify(c)), fullJewelOffer());
    assert.ok(r.ok, w);
    if (r.ok) assert.deepEqual(r.config, c);
    assert.ok(headpieceMm3(c) > 0);
  }
  assert.ok(headpieceMm3(startingHeadpiece('child')) < headpieceMm3(startingHeadpiece('bride')), 'a child’s tiara is lighter');
});

test('4 · prices are the jeweller’s own; the couple never sees one', () => {
  const o = ringShopTemplate();
  o.pieces = ['headpiece'];
  const c: HeadpieceConfig = startingHeadpiece('bride');
  const empty = jewelQuoteOf(o, c);
  assert.deepEqual(empty.lines, []);
  assert.ok(empty.notPriced.some((l) => /Making the bridal tiara/.test(l)));
  assert.ok(empty.notPriced.some((l) => /Pearls/.test(l)));
  o.headpieces!.bases = o.headpieces!.bases.map((b) => ({ ...b, labourCentavos: 500_000 }));
  o.headpieces!.motifs = o.headpieces!.motifs.map((m) => ({ ...m, labourCentavos: 200_000 }));
  o.headpieces!.pearl = { centavos: 15_000 };
  o.sideStoneCentavos = 5_000;
  o.metals = o.metals.map((m) => ({ ...m, perGramCentavos: 400_000, pricedOn: '2026-12-22' }));
  const q = jewelQuoteOf(o, c);
  assert.deepEqual(q.notPriced, []);
  const l = headLayout(c);
  assert.equal(q.lines.find((x) => /^Pearls/.test(x.label))?.centavos, 15_000 * l.pearls.length, 'each pearl at its own price');
  assert.equal(q.lines.find((x) => /^Small stones/.test(x.label))?.centavos, 5_000 * l.stones.length);
  const plain = jewelQuoteOf(o, { ...c, accent: 'none' });
  assert.ok(!plain.lines.some((x) => /Pearls|Small stones/.test(x.label)));
  const body = formatRingDesignBlock(jewelDesignOf(startingHeadpiece('child')), ID, JEWEL_DESIGN_HEAD);
  assert.match(body, /^💍 Jewellery design · Flower-girl tiara/);
  assert.doesNotMatch(body, /₱|PHP|centavo/i);
});

test('5 · the build sheet draws the front, with a comb’s teeth', () => {
  const o = ringShopTemplate();
  const q = jewelQuoteOf(o, { ...startingHeadpiece('bride'), base: 'comb', span: 80 });
  assert.equal(q.sheet.drawing.kind, 'headpiece');
  if (q.sheet.drawing.kind === 'headpiece') assert.ok(q.sheet.drawing.tines > 0);
  assert.ok(q.sheet.facts.some((f) => /teeth/.test(f)));
  const book = jewelBuildSheetBook({ title: 'Bridal hair comb', who: 'Client', sheet: q.sheet, metalDates: [], houseRules: '' }, 'a4');
  assert.equal(book.pages.length, 1);
});

test('6 · the database already allows the piece', () => {
  const mig = readFileSync(join(process.cwd(), '../../supabase/migrations/20271388959189_jewellery_maker_more_pieces.sql'), 'utf8');
  assert.match(mig, /'headpiece'/);
});
