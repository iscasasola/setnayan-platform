/**
 * 👗 gown/brand — the shop's branding on the gown stage (Carmina branding, specs PR #21), and the gate the Carmina stage
 * still opens through (`readShopMakerOpen` / `canOpenMaker`, lib/makers.ts).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { GOWN_BRAND_MARK_URL, GOWN_FLOOR_PRINT, gownFloorLogoOn, gownFloorPictureBox, gownFloorPrintZ } from './brand';
import { gownShopTemplate, sanitizeGownShopOptions } from '../gown-maker';
import { MAKERS, canOpenMaker, makerOf } from '../makers';

const WEB = join(__dirname, '../..');
const src = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));

test('the floor print sits in front of her hem: a ball gown pushes it further out', () => {
  const half = (GOWN_FLOOR_PRINT.widthM * GOWN_FLOOR_PRINT.px.h) / GOWN_FLOOR_PRINT.px.w / 2;
  assert.ok(Math.abs(gownFloorPrintZ(0.3) - (0.3 + GOWN_FLOOR_PRINT.gapM + half)) < 1e-9);
  assert.ok(gownFloorPrintZ(0.9) > gownFloorPrintZ(0.3));
  assert.ok(gownFloorPrintZ(-1) > 0, 'never behind her centre');
});

test('the picture fits above the caption band; the Setnayan mark gets more air than a logo', () => {
  const { w: W, h: H, band } = GOWN_FLOOR_PRINT.px;
  for (const own of [true, false]) {
    const b = gownFloorPictureBox(512, 784, own);
    assert.ok(b.x >= 0 && b.x + b.w <= W && b.y >= 0 && b.y + b.h <= H - band + 10, JSON.stringify(b));
  }
  assert.ok(gownFloorPictureBox(512, 784, false).h < gownFloorPictureBox(512, 784, true).h);
  assert.ok(existsSync(join(WEB, 'public', GOWN_BRAND_MARK_URL)), 'the Setnayan mark is served');
});

test('the floor switch: on by default, kept off only when the shop turns it off, and refused when it is not a yes or no', () => {
  const t = gownShopTemplate();
  assert.equal(gownFloorLogoOn(t), true);
  const off = sanitizeGownShopOptions({ ...t, floorLogo: false });
  assert.ok(off.ok && off.options.floorLogo === false && gownFloorLogoOn(off.options) === false);
  const on = sanitizeGownShopOptions({ ...t, floorLogo: true });
  assert.ok(on.ok && !('floorLogo' in on.options) && gownFloorLogoOn(on.options));
  assert.equal(sanitizeGownShopOptions({ ...t, floorLogo: 'yes' }).ok, false);
});

test('the gown still opens through the one gate: readShopMakerOpen for a shop, canOpenMaker for an admin', () => {
  // The shop side: the gown tool gate is the makers gate (whichever of #8531 or this lands second keeps this call).
  assert.match(src('lib/gown-maker.server.ts'), /readShopMakerOpen\(\s*admin\s*,\s*vendorProfileId\s*,\s*'gown'\s*,\s*eventId\s*\)/);
  // The admin side: Admin › Studio › Makers opens the Gown Maker only when canOpenMaker says so.
  const surface = src('app/admin/studio/_surfaces/makers-surface.tsx');
  assert.match(surface, /canOpenMaker\(viewer, makerOf\(open\)\)/);
  const gown = makerOf('gown');
  assert.equal(canOpenMaker({ setnayanAdmin: true }, gown), true);
  assert.equal(canOpenMaker({ setnayanAdmin: false, shopHolds: false }, gown), false);
  assert.equal(canOpenMaker({ setnayanAdmin: false, shopHolds: true }, gown), true);
  assert.ok(MAKERS.some((m) => m.key === 'gown' && m.built === 'app'));
  // Nothing in the Carmina stage reads a tool gate of its own.
  for (const f of ['lib/gown/brand.ts', 'lib/gown/quality.ts', 'lib/gown/body/carmina.ts', 'app/_components/plan3d/kit/gown-brand.tsx', 'app/_components/gown-maker/stage-buttons.tsx', 'app/_components/gown-maker/gown-designer.tsx']) {
    assert.doesNotMatch(src(f), /readShopSpecialToolOpen|attire_tool|readShopGownToolOpen/, f);
  }
});
