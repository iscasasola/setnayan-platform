/**
 * 💎 THE JEWELLERY MAKER MAKES EARRINGS — V2, step 1.
 *
 * Owner, 22 Dec 2026, verbatim: *"keep building the next versions of the makers"*. Specs RING_MAKER_PLAN_2026-12-12
 * §11.4: *"Rings only in V1. Earrings and necklaces come later, under the same tool"*.
 *
 *   1. A library saved before V2 reads exactly as before: rings only, no earrings offered.
 *   2. The shop ticks what it makes; a ticked piece needs its own list (a style, a back for each style).
 *   3. A pair is refused, never repaired: a style, back or part the jeweller does not offer; a blocking rule.
 *   4. Every starting pair is a valid design against the full offer, and comes back unchanged.
 *   5. Prices are the jeweller's own: an unpriced item is said, never drawn at ₱0; the prefill never offers below its
 *      extras. The couple never sees a cost: the design message carries no peso amount.
 *   6. The message head is pinned to the chat's card words, and a jewellery design opens the same card as a ring.
 *   7. A ring keeps its own path: its send, its store (no piece_kind written) and its read are unchanged.
 *
 * SABOTAGE (22 Dec, then reverted):
 *   · `jewelOfferOf` returns `pieces: ['ring', 'earrings']` for every library                 → 1 RED.
 *   · `sanitizeJewelConfig` drops the `offer.earBacks` check                                  → 3 RED.
 *   · `jewelQuoteOf` pushes a line for a null price as 0                                      → 5 RED.
 *   · `isRingDesign` reads only the ring head                                                 → 6 RED.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { EAR_STYLES, fullJewelOffer, jewelChecks, jewelOfferFrom, kindOfDesign, sanitizeJewelConfig, startingEarrings, type EarringConfig } from './jewel-config';
import { earringMm3, jewelDesignOf, jewelQuoteOf } from './jewel-maker';
import { fullRingOffer, startingRingConfig } from './ring-config';
import { JEWEL_DESIGN_HEAD, formatRingDesignBlock, jewelOfferOf, ringDesignRefOf, ringQuotePrefill, ringShopTemplate, sanitizeRingShopOptions } from './ring-maker';
import { JEWEL_DESIGN_HEAD_WORDS, isRingDesign } from './chat-card-lines';
import { makeQuoteExtrasCentavos, makeQuoteRefusal } from './make-a-quote';

const ID = '0f6c2a4e-2222-4a2b-9c3d-123456789abc';
const WEB = process.cwd();
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('1 · a library saved before V2 reads as rings only', () => {
  const old = ringShopTemplate() as Record<string, unknown>;
  delete old.pieces;
  delete old.earrings;
  const r = sanitizeRingShopOptions(old);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal('pieces' in r.options, false, 'nothing is added to an old library');
  const offer = jewelOfferOf(r.options);
  assert.deepEqual(offer.pieces, ['ring']);
  assert.deepEqual(offer.earStyles, []);
  assert.deepEqual(jewelOfferFrom(fullRingOffer()).pieces, ['ring'], 'an older open reads as rings only');
});

test('2 · the shop ticks what it makes, and a ticked piece needs its list', () => {
  const o = ringShopTemplate();
  o.pieces = ['ring', 'earrings'];
  assert.ok(sanitizeRingShopOptions(o).ok);
  assert.deepEqual(jewelOfferOf(o).pieces, ['ring', 'earrings']);
  assert.equal(sanitizeRingShopOptions({ ...o, pieces: [] }).ok, false, 'at least one piece');
  assert.equal(sanitizeRingShopOptions({ ...o, pieces: ['earrings', 'earrings'] }).ok, false, 'no piece twice');
  assert.equal(sanitizeRingShopOptions({ ...o, earrings: { styles: [], backs: o.earrings!.backs } }).ok, false, 'earrings need a style');
  const r = sanitizeRingShopOptions({ ...o, earrings: { styles: [{ id: 'hoop', labourCentavos: null }], backs: ['push'] } });
  assert.equal(r.ok, false, 'a hoop needs a hoop back');
  if (!r.ok) assert.match(r.problem, /back for your hoops/);
  // Earrings off: the list is kept, and the couple is offered no earrings.
  const off = sanitizeRingShopOptions({ ...o, pieces: ['ring'] });
  assert.ok(off.ok && off.options.earrings && jewelOfferOf(off.options).earStyles.length === 0);
});

test('3 · a pair is refused, never repaired', () => {
  const offer = fullJewelOffer();
  assert.equal(sanitizeJewelConfig(null, offer).ok, false);
  assert.equal(sanitizeJewelConfig({ v: 1, kind: 'earrings' }, offer).ok, false);
  const c = startingEarrings('drop');
  const no = (o: typeof offer, x: unknown = c) => {
    const r = sanitizeJewelConfig(x, o);
    return r.ok ? 'ok' : r.reason;
  };
  assert.equal(no({ ...offer, pieces: ['ring'] }), 'not_offered', 'a shop that does not make earrings');
  assert.equal(no({ ...offer, earStyles: ['stud', 'hoop'] }), 'not_offered', 'a style it does not make');
  assert.equal(no({ ...offer, earBacks: ['push', 'lever'] }), 'not_offered', 'a back it does not offer');
  assert.equal(no({ ...offer, gems: offer.gems.filter((g) => g !== c.gem) }), 'not_offered');
  assert.equal(no(offer, { ...c, back: 'hinged' }), 'blocked', 'a back that does not suit the style');
  assert.equal(no(offer, { ...c, drop: 8, stone: 9 }), 'blocked', 'a drop shorter than its stone');
  assert.equal(no(offer, { ...startingEarrings('hoop'), wire: 1.2 }), 'blocked', 'stones on a thin hoop');
  assert.equal(no(offer, { ...c, stone: 99 }), 'shape');
});

test('4 · every starting pair is valid and comes back unchanged', () => {
  for (const s of EAR_STYLES) {
    const c = startingEarrings(s.id);
    assert.deepEqual(jewelChecks(c).blocks, [], `${s.id} has a block`);
    const r = sanitizeJewelConfig(JSON.parse(JSON.stringify(c)), fullJewelOffer());
    assert.ok(r.ok, `${s.id} is refused`);
    if (r.ok) assert.deepEqual(r.config, c);
    assert.equal(kindOfDesign(c), 'earrings');
    assert.ok(earringMm3(c) > 0);
  }
  assert.equal(kindOfDesign(startingRingConfig('one')), 'ring');
});

test('5 · prices are the jeweller’s own; the couple never sees one', () => {
  const o = ringShopTemplate();
  o.pieces = ['ring', 'earrings'];
  const c: EarringConfig = { ...startingEarrings('drop'), finish: 'brushed' };
  const empty = jewelQuoteOf(o, c);
  assert.deepEqual(empty.lines, [], 'no line from a null price');
  assert.equal(empty.totalCentavos, 0);
  assert.ok(empty.notPriced.some((l) => /Making the pair/.test(l)));
  assert.doesNotMatch(empty.note, /not priced/i, "the couple reads the note (supplier walk 4, 23 Dec 2026)");
  o.earrings!.styles = o.earrings!.styles.map((s) => ({ ...s, labourCentavos: 150_000 }));
  o.gems = o.gems.map((g) => ({ ...g, perCaratCentavos: 2_000_000 }));
  o.sideStoneCentavos = 5_000;
  o.metals = o.metals.map((m) => ({ ...m, perGramCentavos: 400_000, pricedOn: '2026-12-22' }));
  const q = jewelQuoteOf(o, c);
  for (const l of q.lines) assert.ok(l.centavos > 0);
  assert.equal(q.totalCentavos, q.lines.reduce((a, l) => a + l.centavos, 0));
  assert.match(q.lines[0]!.label, /Making the pair/);
  assert.deepEqual(q.metalDates.length, 1);
  const pre = ringQuotePrefill(q, [{ id: 'card-1', name: 'Earrings' }]);
  assert.equal(makeQuoteRefusal({ picked: pre.picked.length, offerCentavos: pre.offerCentavos, validUntil: '2027-01-10', todayIso: '2026-12-22', eventDate: null, extrasCentavos: makeQuoteExtrasCentavos(pre.lines) }), null);
  // The couple's words: the design, its message and both faces of the card carry no amount.
  const body = formatRingDesignBlock(jewelDesignOf(c), ID, JEWEL_DESIGN_HEAD);
  assert.doesNotMatch(body, /₱|PHP|centavo/i);
  for (const f of ['lib/jewel-config.ts', 'app/_components/ring-maker/jewel-designer.tsx']) assert.doesNotMatch(read(f), /₱|centavos|Centavos/, `${f} carries a price`);
});

test('6 · the message head is pinned, and opens the same card', () => {
  assert.equal(JEWEL_DESIGN_HEAD, JEWEL_DESIGN_HEAD_WORDS);
  const body = formatRingDesignBlock(jewelDesignOf(startingEarrings('stud')), ID, JEWEL_DESIGN_HEAD);
  assert.ok(isRingDesign(body));
  assert.equal(ringDesignRefOf(body), ID);
  assert.equal(ringDesignRefOf(`hello ${body}`), null);
});

test('7 · a ring keeps its own path', () => {
  const server = read('lib/ring-maker.server.ts');
  assert.match(server, /kind === 'ring' \? \{\} : \{ piece_kind: kind \}/, 'a ring is stored as before (the column default)');
  assert.match(server, /kind === 'ring' \? sanitizeRingConfig\(row\.config, fullRingOffer\(\)\) : sanitizeJewelConfig\(row\.config, fullJewelOffer\(\)\)/);
  assert.match(server, /buildJewelDesign[\s\S]{0,400}readShopRingToolOpen\(admin, args\.vendorProfileId, args\.eventId\)[\s\S]{0,400}sanitizeJewelConfig\(args\.config, jewelOfferOf\(options\.data\)\)/, 'the same gate and library');
  const actions = read('app/_components/ring-maker/ring-actions.ts');
  assert.match(actions, /jewel\s*\?\s*await buildJewelDesign\([\s\S]{0,200}: await buildRingDesign\(/);
  assert.match(actions, /viewer === 'vendor'[\s\S]{0,700}jewelQuoteOf\(/, 'the quote is the jeweller’s alone');
  // The migration only adds the column (default 'ring') and its check — no amount, no rule.
  const mig = readFileSync(join(WEB, '../../supabase/migrations/20271388959189_jewellery_maker_more_pieces.sql'), 'utf8');
  assert.match(mig, /ADD COLUMN IF NOT EXISTS piece_kind TEXT NOT NULL DEFAULT 'ring'/);
  assert.doesNotMatch(mig.replace(/^--.*$/gm, ''), /price|amount|UPDATE|DELETE/i);
});
