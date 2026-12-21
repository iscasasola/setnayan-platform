/**
 * 👜 THE BAG'S BUILD SHEET (specs BAG_MAKER_PLAN_2026-12-12 §7, step B5). Owner, 21 Dec 2026: "make ring maker and other
 * makers live".
 *
 *   1. Every bag shape has its pieces at the stitching line, and the gown's true-size pages print them (page map, a
 *      5 cm test square on every page), seam allowance on by default.
 *   2. The sheet holds the cutting list, the metres (said as an estimate), the hardware with sizes, the details, the
 *      initials and label, and the copies table — and NO price anywhere.
 *   3. The bead count is the 3D's own spacing, under the gown's bead cap.
 *   4. Only the shop opens it (the design card's shop face), and it loads only when opened.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BAG_BEAD_CAP, BAG_SHAPES, fullBagOffer, shapeDefaults, startingBagConfig, type BagConfig } from './bag-config';
import { bagPieces } from './bag-pattern';
import { BAG_ESTIMATE_LINE, bagBeadEstimate, bagBuildSheet, bagSeamAllow, bagViewsSvg } from './bag-build-sheet';
import { GOWN_TEST_SQUARE_MM, gownPatternPages } from './gown-pattern/export';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const offer = fullBagOffer();
const base = startingBagConfig(offer);

test('1 · every shape has pieces, and the true-size pages print them with the test square', () => {
  for (const s of BAG_SHAPES) {
    const c = shapeDefaults(offer, s.id, base);
    const pieces = bagPieces(c);
    assert.ok(pieces.length >= 2, `${s.label}: too few pieces`);
    for (const p of pieces) assert.ok(p.outline.length >= 3 && p.count >= 1, `${s.label} · ${p.name}`);
    const book = gownPatternPages(pieces.map((p) => ({ p })), { sa: bagSeamAllow(), net: false, paper: 'a4', who: 'test' });
    assert.ok(book.total >= 2, `${s.label}: a page map and at least one page`);
    assert.equal(book.pages[0]!.kind, 'map');
    for (const pg of book.pages) assert.ok(pg.ops.some((o) => o.k === 'rect' && o.testSquare), `${s.label}: a page without the test square`);
  }
  assert.equal(GOWN_TEST_SQUARE_MM, 50);
  assert.deepEqual(bagSeamAllow(), { seam: 1, hem: 1, zip: 1, neck: 1 }, 'seam allowance on by default, 1 cm');
});

test('2 · the sheet has every part, the metres said as an estimate, and no price', () => {
  const c: BagConfig = { ...base, beads: 'pearls', lace: 'chantilly', flowers: true, initials: 'MA', copies: [{ role: 'Bridesmaid', name: 'Ana', initials: 'A', colour: null }] };
  const s = bagBuildSheet(c);
  assert.equal(s.bags, 2);
  assert.ok(s.cutting.some((r) => r.label === 'Front and back'));
  assert.ok(s.materials.some((r) => r.label === 'Lining' && /m$/.test(r.order)));
  assert.ok(s.hardware.length >= 1);
  assert.ok(s.details.some((r) => /lace/i.test(r.label)));
  assert.deepEqual(s.copies.map((x) => x.role), ['Bride', 'Bridesmaid']);
  assert.match(BAG_ESTIMATE_LINE, /estimate/);
  assert.doesNotMatch(JSON.stringify(s), /₱|centavos|price/i, 'the build sheet carries no money');
  const v = bagViewsSvg(c);
  assert.match(v.front, /<svg/);
  assert.match(v.side, /<svg/);
  assert.doesNotMatch(read('app/_components/bag-maker/bag-build-sheet.tsx'), /centavos|formatCentavosPhp|₱/);
});

test('3 · the bead count follows the density, under the bead cap', () => {
  assert.equal(bagBeadEstimate({ ...base, beads: 'none' }), 0);
  const low = bagBeadEstimate({ ...base, beads: 'beads', density: 0.1 });
  const high = bagBeadEstimate({ ...base, beads: 'beads', density: 1 });
  assert.ok(low > 0 && high > low);
  assert.ok(bagBeadEstimate({ ...base, beads: 'beads', density: 1, dims: [45, 40, 10] }) <= BAG_BEAD_CAP);
});

test('4 · only the shop opens it, from the design card, and it loads only then', () => {
  const card = read('app/_components/chat/cards/bag-design-card.tsx');
  assert.match(card, /lazy\(\(\) => import\('@\/app\/_components\/bag-maker\/bag-build-sheet'\)/);
  assert.match(card, /\{sheet && !bride \? \(/, 'the bride never opens the build sheet');
  assert.match(read('app/_components/bag-maker/bag-build-sheet.tsx'), /lazy\(\(\) => import\('@\/app\/vendor-dashboard\/clients\/\[eventId\]\/_components\/gown-pattern-pages'\)/, 'the pattern pages are the gown’s own, loaded on the tap');
});
