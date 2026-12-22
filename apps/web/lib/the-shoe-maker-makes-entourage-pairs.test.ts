/**
 * 👯 THE SHOE MAKER'S V2 · ENTOURAGE PAIRS — one design, a pair per person, each with its own name and size.
 *
 * Owner, 22 Dec 2026: *"keep building the next versions of the makers"*. Specs SHOE_MAKER_PLAN_2026-12-12 §4.2 (owner
 * 12 Dec: yes): *"Entourage pairs, the same as the bag: one design, a pair per person, each with her own feet."*
 *
 *   1. A pair's role is on the design's own line; the check refuses a pair with no name, a size off the chart or a role
 *      that does not wear this type; a design sent before v2 reads with no pairs.
 *   2. `fitShoeConfig` keeps pairs real when the type changes line: roles and sizes are snapped, never guessed across charts.
 *   3. The shop decides how many pairs it makes on one design (its library, the shop's own pick; 1 = none); a library
 *      saved before v2 reads with the default; Send is refused past the shop's number.
 *   4. The words: one Entourage row with every pair (name, role, size), on the card, the message and the quote's note.
 *   5. The quote: each pair is the same design, so the shop's own prices count once per pair, and the lines say so. One
 *      pair is quoted exactly as before. No peso amount in code.
 *   6. The warnings: pairs only ADVISE. The three that block an order are still the client's own feet, and only those.
 *   7. The build sheet: an Entourage pairs page with one row per pair (name, role, size, width, the estimated length and
 *      width, "est."), and a tick box for the fitting.
 *   8. The designer: an Entourage step only when the shop makes more than one pair; a name per pair; Add stops at the
 *      shop's number.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { SHOE_PAIR_ROLES, fitShoeConfig, sanitizeShoeConfig, startingShoeConfig, type ShoeConfig } from './shoe-config';
import { shoeDesignOf, shoeDesignRows, shoePairCount, shoeQuoteNote } from './shoe-maker';
import { SHOE_PAIRS_DEFAULT, fitShoeConfigTo, sanitizeShoeShopOptions, shoeOfferOf, shoeOfferProblem, shoeShopTemplate } from './shoe-shop';
import { SHOE_BLOCKING_WARNINGS, shoeFitWarnings, shoePairFeetEstimate, shoeQuotePrefill } from './shoe-fit';
import { shoeBuildSheetBook } from './shoe-build-sheet';

const WEB = process.cwd();
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

const bride: ShoeConfig = {
  ...startingShoeConfig('bride'),
  size: '7',
  pairs: [
    { role: 'maid_of_honour', name: 'Ana', size: '6.5', width: 'standard' },
    { role: 'bridesmaid', name: 'Bea', size: null, width: 'wide' },
  ],
};

test('1 · each pair has a name, a role on this line and a size on this chart; older designs read', () => {
  const ok = sanitizeShoeConfig(bride);
  assert.ok(ok.ok);
  if (ok.ok) assert.deepEqual(ok.config.pairs, bride.pairs);
  const refused = (pairs: unknown) => sanitizeShoeConfig({ ...bride, pairs }).ok;
  assert.equal(refused([{ role: 'bridesmaid', name: '  ', size: null, width: 'standard' }]), false, 'a pair with no name');
  assert.equal(refused([{ role: 'groomsman', name: 'Cy', size: null, width: 'standard' }]), false, 'a groomsman in a pump');
  assert.equal(refused([{ role: 'bridesmaid', name: 'Di', size: '44', width: 'standard' }]), false, 'a size off the chart');
  assert.equal(refused([{ role: 'bridesmaid', name: 'Di', size: null, width: 'huge' }]), false, 'a width off the list');
  assert.equal(refused('Ana'), false);
  const old = { ...startingShoeConfig('bride') } as Partial<ShoeConfig>;
  delete old.pairs;
  const r = sanitizeShoeConfig(old);
  assert.ok(r.ok && r.config.pairs.length === 0, 'a design sent before v2 no longer reads');
  for (const line of ['women', 'men', 'kids'] as const) assert.ok(SHOE_PAIR_ROLES.some((x) => x.lines.includes(line) && x.id !== 'other'), line);
  // the best woman stands where the best man stands (owner 2026-09-30), and a matron of honour beside the maid
  assert.ok(SHOE_PAIR_ROLES.find((r) => r.id === 'best_woman')!.lines.includes('men'));
  assert.ok(SHOE_PAIR_ROLES.some((r) => r.id === 'matron_of_honour'));
});

test('2 · a change of type keeps the pairs real', () => {
  const men = fitShoeConfig({ ...bride, wearer: 'groom' });
  assert.equal(men.pairs.length, 2);
  for (const p of men.pairs) {
    assert.ok(SHOE_PAIR_ROLES.find((r) => r.id === p.role)!.lines.includes('men'), `${p.role} stayed on a men's shoe`);
    assert.equal(p.size, null, 'a size was carried across charts');
  }
  assert.ok(sanitizeShoeConfig(men).ok);
});

test('3 · the shop decides how many pairs on one design', () => {
  assert.equal(shoeShopTemplate().pairsMax, SHOE_PAIRS_DEFAULT);
  const { pairsMax: _drop, ...old } = shoeShopTemplate();
  const r = sanitizeShoeShopOptions(old);
  assert.ok(r.ok && r.options.pairsMax === SHOE_PAIRS_DEFAULT, 'a library saved before v2 no longer reads');
  assert.equal(sanitizeShoeShopOptions({ ...shoeShopTemplate(), pairsMax: 0 }).ok, false);
  assert.equal(sanitizeShoeShopOptions({ ...shoeShopTemplate(), pairsMax: 2.5 }).ok, false);
  assert.equal(sanitizeShoeShopOptions({ ...shoeShopTemplate(), pairsMax: 99 }).ok, false);
  const one = shoeOfferOf({ ...shoeShopTemplate(), pairsMax: 1 });
  assert.match(shoeOfferProblem(bride, one) ?? '', /one pair per design/, 'Send let pairs through a shop that makes one');
  assert.match(shoeOfferProblem(bride, shoeOfferOf({ ...shoeShopTemplate(), pairsMax: 2 })) ?? '', /up to 2 pairs/);
  assert.equal(shoeOfferProblem(bride, shoeOfferOf({ ...shoeShopTemplate(), pairsMax: 3 })), null);
  assert.equal(fitShoeConfigTo(bride, shoeOfferOf({ ...shoeShopTemplate(), pairsMax: 2 })).pairs.length, 1, 'the designer kept more pairs than the shop makes');
  const actions = read('app/_components/shoe-maker/shoe-actions.ts');
  assert.match(actions, /const problem = shoeOfferProblem\(checked\.config, shoeOfferOf\(options\.data\)\);/, 'Send no longer checks the shop’s number');
});

test('4 · the words: one Entourage row with every pair', () => {
  const row = shoeDesignRows(bride).find((r) => r.label === 'Entourage');
  assert.deepEqual(row, { label: 'Entourage', words: '2 more pairs: Ana, Maid of honour, PH 6.5 · Bea, Bridesmaid, size not picked, wide' });
  assert.ok(!shoeDesignRows(startingShoeConfig('bride')).some((r) => r.label === 'Entourage'));
  assert.match(shoeQuoteNote(shoeDesignOf(bride)), /Entourage: 2 more pairs/);
  assert.equal(shoePairCount(bride), 3);
});

test('5 · the quote counts the shop’s own prices once per pair', () => {
  const opts = { ...shoeShopTemplate(), prices: { type: { pumps: 300 }, material: { satin: 50 }, embellishment: {} } };
  const one = shoeQuotePrefill({ ...bride, pairs: [] }, opts, 'n');
  assert.equal(one.offerCentavos, 350);
  assert.deepEqual(one.lines, [{ label: 'Satin upper', centavos: 50 }], 'one pair is no longer quoted as before');
  const three = shoeQuotePrefill(bride, opts, 'n');
  assert.equal(three.offerCentavos, 1050);
  assert.deepEqual(three.lines, [{ label: 'Satin upper × 3 pairs', centavos: 150 }]);
  assert.ok(three.lines.reduce((a, l) => a + l.centavos, 0) <= three.offerCentavos);
  assert.doesNotMatch(read('lib/shoe-fit.ts'), /₱|PHP\s*\d/, 'a peso amount in code');
});

test('6 · pairs only advise; the three that block are the client’s own feet', () => {
  assert.deepEqual([...SHOE_BLOCKING_WARNINGS], ['no_length', 'one_foot', 'cannot_be_right']);
  const feet = { v: 1 as const, left: { lengthCm: 24, widthCm: 9, ballCm: null, instepCm: null }, right: { lengthCm: 24, widthCm: 9, ballCm: null, instepCm: null }, conditions: [], source: 'measured' as const };
  const w = shoeFitWarnings(bride, feet, null);
  const ids = w.map((x) => x.id);
  assert.ok(ids.includes('pairs_no_size') && ids.includes('pairs_estimates'));
  assert.ok(w.every((x) => !x.blocks), 'an entourage pair blocks the order');
  assert.match(w.find((x) => x.id === 'pairs_no_size')!.words, /Bea/);
  assert.ok(w.every((x) => !x.blocks || (SHOE_BLOCKING_WARNINGS as readonly string[]).includes(x.id)));
});

test('7 · the build sheet: an Entourage pairs page, one row per pair, estimates marked', () => {
  assert.deepEqual(shoePairFeetEstimate(bride, bride.pairs[0]!), { lengthCm: 23.5, widthCm: 8.9 });
  assert.equal(shoePairFeetEstimate(bride, bride.pairs[1]!), null);
  const book = shoeBuildSheetBook({ who: 'Client', config: bride, client: null, fit: null, warnings: shoeFitWarnings(bride, null, null), paper: 'a4' });
  assert.deepEqual(book.pages.map((p) => p.label), ['Build sheet', 'Entourage pairs']);
  const page = book.pages[1]!;
  const texts = page.ops.flatMap((o) => (o.k === 'text' ? [o.text] : []));
  for (const t of ['Ana', 'Maid of honour', 'PH 6.5', '23.5 est.', 'Bea', 'Bridesmaid', 'Wide']) assert.ok(texts.includes(t), `missing ${t}`);
  assert.equal(page.ops.filter((o) => o.k === 'rect' && !o.testSquare).length, 2, 'a tick box per pair');
  assert.ok(page.ops.some((o) => o.k === 'rect' && o.testSquare), 'the page has no test square');
  assert.doesNotMatch(JSON.stringify(book), /₱|centavo/i);
  const none = shoeBuildSheetBook({ who: 'Client', config: { ...bride, pairs: [] }, client: null, fit: null, warnings: [], paper: 'a4' });
  assert.ok(!none.pages.some((p) => p.label === 'Entourage pairs'));
});

test('8 · the designer: a step only when the shop makes more than one pair', () => {
  const d = read('app/_components/shoe-maker/shoe-designer.tsx');
  assert.match(d, /const pairsMax = offer \? offer\.pairsMax : SHOE_PAIRS_MAX \+ 1;/);
  assert.match(d, /pairsMax > 1 \? \['who', 'shape', 'look', 'size', 'pairs', 'notes'\] : \['who', 'shape', 'look', 'size', 'notes'\]/);
  assert.match(d, /\{shoePairCount\(config\) < pairsMax \? \(/, 'Add goes past the shop’s number');
  assert.match(d, /placeholder="Name \(needed\)"/);
  assert.match(read('app/vendor-dashboard/shop/_components/shoe-maker-panel.tsx'), /name="Pairs on one design"/, 'the shop cannot set its number');
});
