/**
 * 🛡 EVERY MAKER HAS THE SHOP'S "LOGO ON THE FLOOR" SWITCH — ONE SETTING, ONE RULE, ALL FIVE MAKERS.
 *
 * Owner, 22 Dec 2026: "keep building the next versions of the makers" — the maker walkthrough's leftovers. Only the
 * Gown (Attire) and Jewellery makers let a shop turn off the logo printed on the stage floor; the Cake, Shoe and Bag
 * makers always printed it (`floor: true`). Now all five read the same switch the same way:
 *
 *   · Stored in the shop's own maker options (the jsonb `options` row each maker already has) as `floorLogo: false`;
 *     absent = on. No new column, no migration.
 *   · Read by ONE rule, `makerFloorLogoOn` (lib/maker-brand.ts). A value that is not a boolean is refused on save.
 *   · Each shop panel shows "Logo on the floor" under Shop branding, with the Gown's words. The corner mark always stays.
 *   · Each open read hands it to the designer, which passes it into its 3D as `brand.floor`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { makerFloorLogoOn } from '@/lib/maker-brand';
import { cakeShopTemplate, sanitizeCakeShopOptions } from '@/lib/cake-maker';
import { bagShopTemplate, sanitizeBagShopOptions } from '@/lib/bag-maker';
import { bouquetShopTemplate, sanitizeBouquetShopOptions } from '@/lib/bouquet-maker';
import { sanitizeShoeShopOptions, shoeShopTemplate } from '@/lib/shoe-shop';

const WEB = join(__dirname, '..');
const src = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));

const SANITIZERS = {
  cake: { template: cakeShopTemplate, check: sanitizeCakeShopOptions },
  bag: { template: bagShopTemplate, check: sanitizeBagShopOptions },
  shoe: { template: shoeShopTemplate, check: sanitizeShoeShopOptions },
  // 💐 The Bouquet Maker's library (B2, 22 Dec 2026) keeps the same switch from its first day.
  bouquet: { template: bouquetShopTemplate, check: sanitizeBouquetShopOptions },
} as const;

test('cake, bag and shoe keep the switch: off is stored, on is the default, anything else is refused', () => {
  for (const [name, { template, check }] of Object.entries(SANITIZERS)) {
    const on = check(template() as never);
    assert.ok(on.ok, `${name}: the template saves`);
    if (on.ok) {
      assert.equal('floorLogo' in on.options, false, `${name}: on is the default, not stored`);
      assert.equal(makerFloorLogoOn(on.options), true);
    }
    const off = check({ ...template(), floorLogo: false } as never);
    assert.ok(off.ok, `${name}: off saves`);
    if (off.ok) {
      assert.equal(off.options.floorLogo, false, `${name}: off is kept`);
      assert.equal(makerFloorLogoOn(off.options), false);
      // A re-read of the stored row keeps it (each read re-checks the stored options).
      const again = check(JSON.parse(JSON.stringify(off.options)));
      assert.ok(again.ok && again.options.floorLogo === false, `${name}: off survives a re-read`);
    }
    const explicitOn = check({ ...template(), floorLogo: true } as never);
    assert.ok(explicitOn.ok && makerFloorLogoOn(explicitOn.options), `${name}: on saves as on`);
    const bad = check({ ...template(), floorLogo: 'no' } as never);
    assert.equal(bad.ok, false, `${name}: a non-boolean is refused`);
  }
});

test('every shop panel shows "Logo on the floor" and writes floorLogo', () => {
  for (const f of ['cake', 'shoe', 'bag', 'gown', 'ring', 'bouquet']) {
    const panel = src(`app/vendor-dashboard/shop/_components/${f}-maker-panel.tsx`);
    assert.match(panel, /"Logo on the floor"/, `${f}: the switch is on the panel`);
    assert.match(panel, /floorLogo/, `${f}: it writes floorLogo`);
  }
  for (const f of ['cake', 'shoe', 'bag', 'bouquet']) {
    assert.match(src(`app/vendor-dashboard/shop/_components/${f}-maker-panel.tsx`), /makerFloorLogoOn\(o\)/, `${f}: read through the one rule`);
  }
});

test('every open read hands the switch on, and every designer draws the floor by it', () => {
  for (const f of ['bag-maker/bag-actions.ts', 'shoe-maker/shoe-actions.ts', 'gown-maker/gown-actions.ts', 'bouquet-maker/bouquet-actions.ts']) {
    assert.match(src(`app/_components/${f}`), /floorLogo: makerFloorLogoOn\(options\.data\)/, f);
  }
  assert.match(src('app/_components/ring-maker/ring-actions.ts'), /floorLogo: options\.data\.floorLogo !== false/);
  assert.match(src('app/_components/cake-maker/cake-actions.ts'), /options: options\.data,/, 'the cake read carries the shop’s options, switch included');

  assert.match(src('app/_components/cake-maker/cake-designer.tsx'), /floor: makerFloorLogoOn\(data\.options\)/);
  assert.match(src('app/_components/bag-maker/bag-designer.tsx'), /floor: data\.floorLogo !== false/);
  assert.match(src('app/_components/shoe-maker/shoe-chat-maker.tsx'), /floorLogo=\{read\.data\.floorLogo !== false\}/);
  assert.match(src('app/_components/shoe-maker/shoe-designer.tsx'), /brand=\{\{ logoUrl, floor: floorLogo \}\}/);
  for (const f of ['cake-maker/cake-designer.tsx', 'bag-maker/bag-designer.tsx', 'shoe-maker/shoe-designer.tsx']) {
    assert.doesNotMatch(src(`app/_components/${f}`), /floor: true \}/, `${f}: the floor print is never forced on`);
  }
});
