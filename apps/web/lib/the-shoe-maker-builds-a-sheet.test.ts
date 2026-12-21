/**
 * 👟 THE SHOE MAKER BUILDS A SHEET — owner, 21 Dec 2026: *"make ring maker and other makers live"* (specs
 * SHOE_MAKER_PLAN_2026-12-12 S5: the measuring guide, size plus estimates, left and right, foot conditions, the
 * warnings — only three block an order — the build sheet and side drawing on the 1:1 pages, quote lines into Make a
 * quote; §4.3: the client's feet are kept only with their yes).
 *
 *   1. Feet: refused, never repaired; an estimate from the size is marked "est.".
 *   2. The warnings: exactly three can block; the rest advise.
 *   3. The sheet's numbers: the shoemaker's outranks the client's, which outranks the chart.
 *   4. The quote: the shop's own library prices as the offer and its lines; nothing unpriced is listed.
 *   5. The pages: a sheet, each foot and the side drawing, a 5 cm test square on every page, a foot drawn at its true
 *      length, and a page that cannot be true size says so. No price on any page.
 *   6. The server: the fit is the shop's own and only for its own design; feet are kept only with the tick, and only
 *      measured ones; the client's read carries no fit, no warnings and no quote.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { startingShoeConfig, type ShoeConfig } from './shoe-config';
import { shoeShopTemplate } from './shoe-shop';
import {
  SHOE_BLOCKING_WARNINGS,
  emptyShoeFeet,
  emptyShoeFit,
  sanitizeShoeFeet,
  sanitizeShoeFit,
  shoeFeetForSheet,
  shoeFeetFromSize,
  shoeFitWarnings,
  shoeOrderBlocked,
  shoeQuotePrefill,
  shoeSheetWords,
  type ShoeFeet,
} from './shoe-fit';
import { shoeBuildSheetBook } from './shoe-build-sheet';

const WEB = process.cwd();
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));
const bride: ShoeConfig = { ...startingShoeConfig('bride'), size: '7' };
const feetOf = (l: number | null, r: number | null, w: number | null = 9): ShoeFeet => ({
  ...emptyShoeFeet(),
  left: { lengthCm: l, widthCm: l === null ? null : w, ballCm: null, instepCm: null },
  right: { lengthCm: r, widthCm: r === null ? null : w, ballCm: null, instepCm: null },
});

test('1 · feet are refused, never repaired; an estimate from the size says "est."', () => {
  assert.equal(sanitizeShoeFeet(feetOf(24, 24.2)).ok, true);
  for (const bad of [feetOf(40, 24), feetOf(24, 2), { ...feetOf(24, 24), left: { toes: 5 } }, { ...feetOf(24, 24), conditions: ['gout'] }, { ...feetOf(24, 24), source: 'guess' }, null, []]) {
    assert.equal(sanitizeShoeFeet(bad).ok, false, `bad feet were kept: ${JSON.stringify(bad)}`);
  }
  assert.equal(sanitizeShoeFeet({ ...feetOf(24, 24), left: { lengthCm: Number.NaN } }).ok, false, 'a typed word was stored as a length');
  const est = shoeFeetFromSize(bride, ['bunion'])!;
  assert.equal(est.source, 'estimated');
  assert.equal(est.left.lengthCm, 24, 'the size’s own length did not come across');
  assert.deepEqual(est.conditions, ['bunion']);
  assert.equal(shoeFeetFromSize({ ...bride, size: null }), null, 'no size, yet estimates were invented');
  assert.equal(shoeSheetWords(shoeFeetForSheet(est, null).left.lengthCm), '24.0 cm est.', 'an estimate is not marked on the sheet');
  assert.equal(sanitizeShoeFit({ ...emptyShoeFit(), heelMm: 400 }).ok, false);
  assert.equal(sanitizeShoeFit({ ...emptyShoeFit(), last: 'x'.repeat(41) }).ok, false);
});

test('2 · exactly three warnings can block an order; the rest advise', () => {
  const ids = (w: ReturnType<typeof shoeFitWarnings>) => w.filter((x) => x.blocks).map((x) => x.id);
  assert.deepEqual(ids(shoeFitWarnings(bride, null, null)), ['no_length']);
  assert.deepEqual(ids(shoeFitWarnings(bride, feetOf(24, null), null)), ['one_foot']);
  assert.deepEqual(ids(shoeFitWarnings(bride, feetOf(24, 24, 20), null)), ['cannot_be_right']);
  assert.deepEqual(ids(shoeFitWarnings(bride, feetOf(24, 24), null)), [], 'two good feet are blocked');
  assert.equal(shoeOrderBlocked(shoeFitWarnings(bride, feetOf(24, 24.8), null)), false, 'uneven feet block instead of advising');
  assert.ok(shoeFitWarnings(bride, feetOf(24, 24.8), null).some((w) => w.id === 'uneven' && !w.blocks));
  assert.ok(shoeFitWarnings({ ...bride, heel: 'very_high' }, { ...feetOf(24, 24), conditions: ['bunion'] }, null).some((w) => w.id === 'heel_and_feet' && !w.blocks));
  // The source holds no fourth blocking warning: every `blocks: true` names one of the three.
  const src = read('lib/shoe-fit.ts');
  const all = [...src.matchAll(/id: '([a-z_]+)', words:[\s\S]*?blocks: (true|false)/g)];
  assert.ok(all.length >= 9, `the warnings could not be read (${all.length})`);
  const blocking = all.filter((m) => m[2] === 'true').map((m) => m[1]);
  assert.ok(blocking.length >= 3, `the blocking warnings could not be read (${blocking.length})`);
  for (const id of blocking) assert.ok((SHOE_BLOCKING_WARNINGS as readonly string[]).includes(id!), `a fourth warning blocks the order: ${id}`);
  assert.equal(SHOE_BLOCKING_WARNINGS.length, 3);
});

test('3 · the shoemaker’s number outranks theirs, which outranks the chart', () => {
  const fit = { ...emptyShoeFit(), left: { lengthCm: 24.4, widthCm: null, ballCm: null, instepCm: null } };
  const sheet = shoeFeetForSheet(feetOf(24, 24.2), fit);
  assert.deepEqual(sheet.left.lengthCm, { cm: 24.4, from: 'shop' });
  assert.deepEqual(sheet.right.lengthCm, { cm: 24.2, from: 'client' });
  assert.deepEqual(sheet.left.widthCm, { cm: 9, from: 'client' });
  assert.deepEqual(shoeFeetForSheet(null, null).left.lengthCm, { cm: null, from: null });
  // the shoemaker's measuring clears "only one foot" — their own fit counts
  assert.deepEqual(shoeFitWarnings(bride, feetOf(24, null), { ...emptyShoeFit(), right: { lengthCm: 24.1, widthCm: null, ballCm: null, instepCm: null } }).filter((w) => w.blocks), []);
});

test('4 · the quote: the shop’s own prices, unpriced picks not listed', () => {
  const lib = shoeShopTemplate();
  const c: ShoeConfig = { ...bride, type: 'pumps', material: 'lace', embellishment: 'pearls' };
  const priced = { ...lib, prices: { type: { pumps: 300 }, material: { lace: 50 }, embellishment: {} } };
  const q = shoeQuotePrefill(c, priced, 'note');
  assert.equal(q.offerCentavos, 350);
  assert.deepEqual(q.lines.map((l) => l.centavos), [50], 'an unpriced pick is listed, or a priced one is missing');
  assert.equal(q.note, 'note');
  assert.equal(shoeQuotePrefill(c, null, 'n').offerCentavos, 0, 'a library that did not read invents an offer');
  assert.ok(q.lines.reduce((a, l) => a + l.centavos, 0) <= q.offerCentavos, 'the lines are more than the offer');
});

test('5 · the pages: a sheet, each foot at true size, the side drawing; a test square on every page; no price', () => {
  const feet = feetOf(24, 24.3);
  const book = shoeBuildSheetBook({ who: 'Ana', config: bride, client: feet, fit: null, warnings: shoeFitWarnings(bride, feet, null), paper: 'a4' });
  assert.deepEqual(book.pages.map((p) => p.label), ['Build sheet', 'Left foot', 'Right foot', 'Side drawing']);
  for (const p of book.pages) {
    assert.ok(p.ops.some((o) => o.k === 'rect' && o.testSquare && o.w === 50 && o.h === 50), `${p.label}: no 5 cm test square`);
    for (const o of p.ops) if (o.k === 'text') assert.doesNotMatch(o.text, /₱|PHP|centavo|price/i, `${p.label}: a price on the page`);
  }
  const left = book.pages[1]!;
  const outline = left.ops.find((o) => o.k === 'path' && o.closed)!;
  assert.ok(outline.k === 'path');
  const ys = outline.pts.map((p) => p[1]);
  const len = Math.max(...ys) - 14;
  assert.ok(Math.abs(len - 240) < 0.01, `the left foot is drawn ${len} mm long, not its true 240 mm`);
  assert.ok(left.ops.some((o) => o.k === 'text' && /true size \(1:1\)/.test(o.text)));
  // a foot too long for the paper is drawn smaller and says so
  const big = shoeBuildSheetBook({ who: 'Ben', config: { ...startingShoeConfig('groom') }, client: feetOf(30, 30), fit: null, warnings: [], paper: 'letter' });
  assert.ok(big.pages[1]!.ops.some((o) => o.k === 'text' && /NOT true size/.test(o.text)), 'a scaled page claims to be 1:1');
  // no feet: the sheet alone, saying it is not ready
  const none = shoeBuildSheetBook({ who: 'Cy', config: bride, client: null, fit: null, warnings: shoeFitWarnings(bride, null, null), paper: 'a4' });
  assert.deepEqual(none.pages.map((p) => p.label), ['Build sheet']);
  assert.ok(none.pages[0]!.ops.some((o) => o.k === 'text' && o.text === 'Not ready to build'));
});

test('6 · the server: the fit is the shop’s, feet kept only with the tick, the client reads no fit', () => {
  const actions = read('app/_components/shoe-maker/shoe-actions.ts');
  const fit = actions.slice(actions.indexOf("if (op === 'fit') {"), actions.indexOf("if (op !== 'open' && op !== 'send')"));
  assert.match(fit, /\.eq\('vendor_profile_id', profile\.vendor_profile_id\)\.maybeSingle\(\);[\s\S]*if \(!row\) return fail\('This design is not your shop’s\.'\);[\s\S]*sanitizeShoeFit\(fit\)/, 'a shop saves a fit on another shop’s design');
  assert.match(actions, /const keepFailed = i\.keep === true && !!feet && feet\.source === 'measured' && shoeFeetMeasured\(feet\) \?/, 'feet are kept without the tick, or an estimate is kept as their feet');
  const design = actions.slice(actions.indexOf("if (op === 'design') {"), actions.indexOf("if (op === 'fit') {"));
  assert.match(design, /let forShop: ShoeDesignRead\['forShop'\] = null;\s*if \(isShop\) \{/, 'the client’s read carries the shop’s fit, warnings or prices');
  assert.match(design, /readShoeFitting\(supabase, ref\)/, 'the fit is read past the shop’s own session');
  const card = read('app/_components/chat/cards/shoe-design-card.tsx');
  assert.match(card, /forShop\.fit\.s !== 'unread' \? <ActionButton tone="neutral" icon=\{ClipboardList\} label="Build sheet"/, 'a fit that did not read opens as empty (a save would overwrite it)');
});
