/**
 * 💎 THE JEWELLERY MAKER SENDS A SET TOGETHER — V2.
 *
 * Owner, 22 Dec 2026, verbatim: *"keep building the next versions of the makers"*. A couple whose jeweller makes more
 * than rings can send their rings, earrings, necklace and headpiece as ONE "Jewellery set" card; the jeweller's Make a
 * quote prefills ONE quote with a section per piece from their own prices; the build sheet prints every piece.
 *
 *   1. The set's message draws the jewellery card, names its set last, and carries no price. A piece sent on its own
 *      reads exactly as before (its ref is not a set's).
 *   2. A set is two or more pieces, each once.
 *   3. The quote is the pieces' own quotes added up, every line named by its piece; unpriced items stay said, by piece.
 *      Make a quote's prefill is the set total, the lines after the first as extras.
 *   4. The build sheet is every piece's pages in one book, numbered across the set, each page naming its piece.
 *   5. The server stores the pieces with one set id and posts ONE message; a failed write drops the whole set. The card
 *      reads a set as one card. Each piece is checked exactly as a single send checks it.
 *   6. The column is additive and nullable (a piece sent on its own has none).
 *
 * SABOTAGE (22 Dec, then reverted):
 *   · `jewelSetQuoteOf` drops the piece name from each line                               → 3 RED.
 *   · `checkSetKinds` allows the same piece twice                                         → 2 RED.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { startingEarrings, startingNecklace, startingHeadpiece } from './jewel-config';
import { startingRingConfig } from './ring-config';
import { jewelDesignOf, jewelQuoteOf } from './jewel-maker';
import { JEWEL_DESIGN_HEAD, formatRingDesignBlock, ringDesignOf, ringDesignRefOf, ringQuoteOf, ringQuotePrefill, ringShopTemplate } from './ring-maker';
import { QUOTE_NOTE_MAX } from './make-a-quote';
import { JEWEL_SET_HEAD, checkSetKinds, formatJewelSetBlock, jewelSetQuoteOf, jewelSetRefOf, jewelSetTitle } from './jewel-set';
import { JEWEL_SET_HEAD_WORDS, isRingDesign } from './chat-card-lines';
import { jewelBuildSheetBook, jewelSetBuildSheetBook, ringBuildSheetBook } from './ring-print';

const SET = '7a1c2b3d-4e5f-4a6b-8c7d-0123456789ab';
const ONE = '0f6c2a4e-4444-4a2b-9c3d-123456789abc';
const src = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

const ring = startingRingConfig();
const ear = startingEarrings();
const neck = startingNecklace();

test('1 · the set’s message draws the card, names its set, carries no price', () => {
  assert.equal(JEWEL_SET_HEAD, JEWEL_SET_HEAD_WORDS);
  const body = formatJewelSetBlock(
    [
      { kind: 'necklace', design: jewelDesignOf(neck) },
      { kind: 'ring', design: ringDesignOf(ring, null) },
      { kind: 'earrings', design: jewelDesignOf(ear) },
    ],
    SET,
  );
  assert.ok(body.startsWith(`${JEWEL_SET_HEAD}Rings, earrings and a necklace`));
  assert.ok(isRingDesign(body));
  assert.equal(jewelSetRefOf(body), SET);
  assert.equal(ringDesignRefOf(body), null, 'a set is not read as one design');
  assert.ok(body.indexOf('\nRings: ') < body.indexOf('\nEarrings: ') && body.indexOf('\nEarrings: ') < body.indexOf('\nNecklace: '), 'the maker’s order');
  assert.doesNotMatch(body, /₱|PHP|centavo/i);
  assert.ok(body.length <= 4000);
  const single = formatRingDesignBlock(jewelDesignOf(ear), ONE, JEWEL_DESIGN_HEAD);
  assert.equal(jewelSetRefOf(single), null);
  assert.equal(ringDesignRefOf(single), ONE);
  assert.equal(jewelSetTitle(['headpiece', 'ring']), 'Rings and a headpiece');
});

test('2 · a set is two or more pieces, each once', () => {
  assert.equal(checkSetKinds(['ring']), 'count');
  assert.equal(checkSetKinds([]), 'count');
  assert.equal(checkSetKinds(['ring', 'ring']), 'repeat');
  assert.equal(checkSetKinds(['ring', 'earrings', 'necklace', 'headpiece', 'ring']), 'count');
  assert.equal(checkSetKinds(['ring', 'earrings', 'necklace', 'headpiece']), null);
});

test('3 · one quote, a section per piece, from the jeweller’s own prices', () => {
  const o = ringShopTemplate();
  o.pieces = ['ring', 'earrings', 'necklace'];
  o.metals = o.metals.map((m) => ({ ...m, perGramCentavos: 400_000, pricedOn: '2026-12-22' }));
  o.bandLabourCentavos = 300_000;
  const rq = ringQuoteOf(o, ring);
  const eq = jewelQuoteOf(o, ear);
  const nq = jewelQuoteOf(o, neck);
  const q = jewelSetQuoteOf([
    { kind: 'earrings', title: 'E', quote: eq },
    { kind: 'ring', title: 'R', quote: rq },
    { kind: 'necklace', title: 'N', quote: nq },
  ]);
  assert.equal(q.totalCentavos, rq.totalCentavos + eq.totalCentavos + nq.totalCentavos);
  assert.equal(q.lines.length, rq.lines.length + eq.lines.length + nq.lines.length);
  assert.ok(q.lines.every((l) => /^(Rings|Earrings|Necklace) · /.test(l.label)), 'every line is named by its piece');
  const firstEar = q.lines.findIndex((l) => l.label.startsWith('Earrings · '));
  assert.ok(q.lines.slice(0, firstEar).every((l) => l.label.startsWith('Rings · ')), 'sections in the maker’s order');
  assert.equal(q.notPriced.length, rq.notPriced.length + eq.notPriced.length + nq.notPriced.length);
  assert.ok(q.notPriced.every((n) => /^(Rings|Earrings|Necklace) · /.test(n)));
  assert.deepEqual(q.metalDates, [...new Set([...rq.metalDates, ...eq.metalDates, ...nq.metalDates])], 'each date once');
  assert.ok(q.metalDates.length > 0);
  assert.match(q.note, /^Jewellery set: rings, earrings and a necklace/);
  assert.ok(q.note.length <= QUOTE_NOTE_MAX);
  const pre = ringQuotePrefill(q, []);
  assert.equal(pre.offerCentavos, q.totalCentavos);
  assert.deepEqual(pre.lines, q.lines.slice(1));
});

test('4 · the build sheet prints every piece, numbered across the set', () => {
  const o = ringShopTemplate();
  const rq = ringQuoteOf(o, ring);
  const eq = jewelQuoteOf(o, ear);
  const hq = jewelQuoteOf(o, startingHeadpiece('bride'));
  const rs = { title: 'R', who: 'Client', quote: rq, hands: ring.pieces.map((p) => p.w) };
  const es = { title: 'E', who: 'Client', sheet: eq.sheet, metalDates: [], houseRules: '' };
  const hs = { title: 'H', who: 'Client', sheet: hq.sheet, metalDates: [], houseRules: '' };
  const n = ringBuildSheetBook(rs, 'a4').pages.length + jewelBuildSheetBook(es, 'a4').pages.length + jewelBuildSheetBook(hs, 'a4').pages.length;
  const book = jewelSetBuildSheetBook(
    [
      { kind: 'sheet', label: 'Rings', sheet: rs },
      { kind: 'jewel', label: 'Earrings', sheet: es },
      { kind: 'jewel', label: 'Headpiece', sheet: hs },
    ],
    'a4',
  );
  assert.equal(book.pages.length, n);
  assert.equal(book.total, n);
  const words = book.pages.map((p) => p.ops.flatMap((op) => (op.k === 'text' && /^Page /.test(op.text) ? [op.text] : [])));
  assert.deepEqual(words[0], [`Page 1 of ${n} · Rings`]);
  assert.deepEqual(words[n - 1], [`Page ${n} of ${n} · Headpiece`]);
});

test('5 · the server stores one set and posts one message; the card reads it as one', () => {
  const actions = src('app/_components/ring-maker/ring-actions.ts');
  assert.match(actions, /if \(op === 'send_set'\)/);
  assert.match(actions, /const setId = crypto\.randomUUID\(\);/);
  assert.match(actions, /storeRingDesign\(admin, \{ threadId, built: b\.built, userId: user\.id, setId \}\)/);
  assert.equal((actions.match(/await dropRingSet\(admin, setId\);/g) ?? []).length, 2, 'a failed store or a failed post drops the whole set');
  assert.match(actions, /buildJewelDesign\(admin, \{ vendorProfileId: t\.vendor_profile_id, eventId: t\.event_id, config \}\)[\s\S]*?buildRingDesign\(admin/, 'each piece is checked as a single send is');
  assert.match(actions, /const setRef = jewelSetRefOf\(msg\.body\);/);
  assert.match(actions, /if \(viewer === 'vendor'\) \{\n    const admin = createAdminClient\(\);[\s\S]*?jewelSetQuoteOf/, 'the quote is the jeweller’s alone');
  const server = src('lib/ring-maker.server.ts');
  assert.match(server, /\.\.\.\(args\.setId \? \{ set_id: args\.setId \} : \{\}\)/, 'a piece sent on its own is written as before');
  const card = src('app/_components/chat/cards/ring-design-card.tsx');
  assert.match(card, /if \(read\.data\.op === 'set'\) return <SetCard/);
  assert.match(card, /prefill=\{ringQuotePrefill\(quote, cards\)\}/);
  assert.match(card, /what=\{\{ kind: 'set', who, parts: sheetParts \}\}/);
  const designer = src('app/_components/ring-maker/ring-designer.tsx');
  assert.match(designer, /set && set\.picked\.length \? await set\.send\(checked\.config\) : await send\(checked\.config\)/);
  assert.match(src('app/_components/ring-maker/jewel-designer.tsx'), /set && set\.picked\.length \? await set\.send\(checked\.config\) : await send\(checked\.config\)/);
});

test('6 · the column is additive and nullable', () => {
  const mig = readFileSync(join(__dirname, '../../../supabase/migrations/20271389554680_jewellery_maker_sets.sql'), 'utf8');
  assert.match(mig, /ADD COLUMN IF NOT EXISTS set_id UUID NULL;/);
  assert.doesNotMatch(mig, /GRANT|CREATE POLICY|DROP/);
});
