/**
 * 🏷 maker-brand — every maker's preview carries the SAME branding (owner 1–2 Dec 2026: "we want this applied to all
 * makers … including cake and shoe maker"). One rule file, one component file; a maker never draws its own.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { MAKER_BRAND_DEFAULT, MAKER_BRAND_MARK_URL, MAKER_FLOOR_PRINT, makerFloorLogoOn, makerFloorPrintDepth, makerFloorPrintZ } from './maker-brand';
import { GOWN_FLOOR_PRINT, gownFloorPrintZ } from './gown/brand';
import { CAKE_FLOOR_PRINT, cakeFloorPrintWidth } from './cake-3d/brand';

const WEB = join(__dirname, '..');
const src = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));

test('the gown keeps its own print exactly: 0.42 m, 3 cm past the hem, the shared picture and ink', () => {
  assert.equal(GOWN_FLOOR_PRINT.widthM, 0.42);
  assert.equal(GOWN_FLOOR_PRINT.gapM, 0.03);
  assert.deepEqual(GOWN_FLOOR_PRINT.px, MAKER_FLOOR_PRINT.px);
  assert.equal(GOWN_FLOOR_PRINT.opacity, 0.82);
  assert.equal(GOWN_FLOOR_PRINT.ink, 'rgba(60,52,44,0.72)');
  assert.equal(gownFloorPrintZ(0.3), makerFloorPrintZ(0.3, 0.42, 0.03));
});

test('a print sits in front of what it brands, never behind its centre', () => {
  assert.ok(Math.abs(makerFloorPrintZ(0.2, 0.2, 0.02) - (0.2 + 0.02 + makerFloorPrintDepth(0.2) / 2)) < 1e-12);
  assert.ok(makerFloorPrintZ(-1, 0.2, 0.02) > 0);
  assert.equal(makerFloorLogoOn(undefined), true);
  assert.equal(makerFloorLogoOn({ floorLogo: false }), false);
  assert.deepEqual(MAKER_BRAND_DEFAULT, { logoUrl: null, floor: true });
  assert.ok(existsSync(join(WEB, 'public', MAKER_BRAND_MARK_URL)), 'the Setnayan mark is served');
});

test('the cake print scales with the cake, within its bounds, and never wider than the board is across', () => {
  const small = cakeFloorPrintWidth(0.18), big = cakeFloorPrintWidth(0.6);
  assert.ok(small >= CAKE_FLOOR_PRINT.minM && big <= CAKE_FLOOR_PRINT.maxM && big >= small);
  assert.ok(cakeFloorPrintWidth(0.18) <= 2 * 0.18);
});

test('every built maker draws the ONE corner mark and floor print, never its own', () => {
  // The gown: its names are thin wrappers over the shared pieces.
  const gown = src('app/_components/plan3d/kit/gown-brand.tsx');
  assert.match(gown, /from '\.\/maker-brand'/);
  assert.match(gown, /<MakerCornerMark /);
  assert.match(gown, /<MakerFloorBrand /);
  assert.doesNotMatch(gown, /CanvasTexture|fillText|drawImage/, 'the gown paints nothing of its own');
  // The cake: the corner mark over its preview, the floor print painted by the shared hook and laid by its engine.
  assert.match(src('app/_components/plan3d/kit/cake-view.tsx'), /<MakerCornerMark /);
  const cake = src('app/_components/plan3d/kit/cake-figure-3d.tsx');
  assert.match(cake, /useMakerFloorPicture\(/);
  assert.match(cake, /setFloorPrint\(/);
  const engine = src('lib/cake-3d/engine.ts');
  assert.doesNotMatch(engine, /fillText\([^)]*Setnayan/, 'the engine never writes its own brand line');
  // Only the shared files paint the print.
  for (const f of ['app/_components/plan3d/kit/gown-brand.tsx', 'app/_components/plan3d/kit/cake-figure-3d.tsx', 'lib/cake-3d/brand.ts', 'lib/gown/brand.ts']) {
    assert.doesNotMatch(src(f), /made with/, `${f} spells the brand line itself`);
  }
});
