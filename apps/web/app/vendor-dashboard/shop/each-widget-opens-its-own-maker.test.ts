/**
 * each-widget-opens-its-own-maker.test.ts — 🔒 THE CAKE MAKER, ATTIRE MAKER AND SONG BANK "OPEN" LAND ON THEIR OWN MAKER.
 *
 * The same loop as B4 (`the-scanner-door-opens-the-scanner.test.ts`), for the paid widgets: Toolkit › <widget> › Open
 * and the item page's Where it works › On its own went to `/vendor-dashboard/shop?tool=<key>#tools`. Shop's old `#tools`
 * anchor (`OLD_SHOP_ANCHORS.tools`) lands on the Toolkit, and the Shop face no longer draws Your widgets, so the panel
 * the `?tool=` asked for was never mounted: Open went round in a circle (controller, 9 Dec 2026).
 *
 * Now, per widget:
 *   · Cake Maker   → `/vendor-dashboard/shop?maker=cake_tool`   — Shop mounts the maker over its face, the Cake Maker's
 *                                                                  set-up (`CakeMakerPanel`) open on arrival;
 *   · Attire Maker → `/vendor-dashboard/shop?maker=attire_tool` — the same, `GownMakerPanel`;
 *   · Song bank    → `/vendor-dashboard/repertoire`             — the Song bank IS that page (its `page` door).
 *
 * Each href is checked against a route that exists on disk, is not forwarded by Shop's old-address doors, and opens
 * that widget. SABOTAGE (seen red, 9 Dec): `widgetOwnHref` put back to `?tool=<key>#tools` → the Cake Maker, Attire
 * Maker and Song bank tests fail; `opensOverShop(inUrl)` put back to `inUrl === 'scanner'` in `shop-makers.tsx` → the
 * "opens on arrival" test fails.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { routes } from '@/lib/routes';
import { SPECIALIZED_TOOLS } from '@/lib/specialized-tools';
import { WIDGETS_OPEN_OVER_SHOP, storeToolOf, widgetOwnHref, widgetPlaces } from '@/lib/supplier-store';
import { OLD_SHOP_ANCHORS, oldShopDoor } from './_components/shop-sections';

const here = dirname(fileURLToPath(import.meta.url));
const APP = join(here, '..', '..');
const read = (...p: string[]) => stripComments(readFileSync(join(here, ...p), 'utf8'));
const makers = read('_components', 'shop-makers.tsx');
const views = read('store', '_components', 'store-views.tsx');
const over = read('_components', 'shop-maker-over.tsx');
const page = read('page.tsx');

/** Shop's own "is a maker asked?" (`shopMakerAsked`, a server file), held here by its source and run on its keys. */
const MAKER_KEYS = ['forms', 'offers', 'templates', ...WIDGETS_OPEN_OVER_SHOP] as readonly string[];
const shopMakerAsked = (sp: Record<string, string>) => typeof sp.maker === 'string' && MAKER_KEYS.includes(sp.maker);
test('Shop’s maker keys are the forms, offers, templates and every widget that opens over Shop', () => {
  assert.match(over, /export const SHOP_MAKER_KEYS = \['forms', 'offers', 'templates', \.\.\.WIDGETS_OPEN_OVER_SHOP\] as const;/);
  assert.match(over, /return typeof sp\.maker === 'string' && \(SHOP_MAKER_KEYS as readonly string\[\]\)\.includes\(sp\.maker\);/);
  assert.match(page, /shopMakerAsked\(sp\) \? \(\s*<Suspense fallback=\{null\}>\s*<ShopMakerOver sp=\{sp\} \/>/, 'Shop no longer mounts the maker');
});

/** The page file a `/vendor-dashboard/...` path is served from (no dynamic segments in these three). */
const pageOf = (href: string) => join(APP, new URL(href, 'https://x').pathname.replace(/^\//, ''), 'page.tsx');
const queryOf = (href: string) => Object.fromEntries(new URL(href, 'https://x').searchParams);

/** Every widget's Open, both doors: the Toolkit's row and the item page's Where it works › On its own. */
function doorsOf(key: string) {
  const own = widgetPlaces(storeToolOf(key as never)!).find((p) => p.key === 'own');
  assert.ok(own, `${key} has no "On its own" place`);
  return [widgetOwnHref(key), own.href];
}

for (const [key, title, panel] of [
  ['cake_tool', 'Cake Maker', 'CakeMakerPanel'],
  ['attire_tool', 'Attire Maker', 'GownMakerPanel'],
] as const) {
  test(`${title} › Open lands on ?maker=${key}: Shop mounts it and opens ${panel}`, () => {
    const want = routes.vendorDashboard.shop.maker(key);
    assert.equal(want, `/vendor-dashboard/shop?maker=${key}`);
    for (const door of doorsOf(key)) {
      assert.equal(door, want, `${title}'s Open is not its own maker`);
      assert.doesNotMatch(door, /#tools|[?&]tool=/, `${title}'s Open is the old address that loops to the Toolkit`);
      assert.ok(existsSync(pageOf(door)), `${door} has no page`);
      const sp = queryOf(door);
      assert.equal(oldShopDoor(sp), null, `Shop forwards ${door} away`);
      assert.ok(shopMakerAsked(sp), `Shop mounts nothing over its face for ${door}`);
    }
    // The panel the maker opens is that widget's own set-up.
    const tool = SPECIALIZED_TOOLS.find((t) => t.key === key)!;
    const body = makers.slice(makers.indexOf('function ToolBody('));
    assert.match(body, new RegExp(`tool\\.door\\.kind === '${tool.door.kind}'[\\s\\S]*?<${panel} />`), `${key} does not open ${panel}`);
  });
}

test('Song bank › Open lands on its own page (Your songs), never a Shop panel', () => {
  const want = routes.vendorDashboard.repertoire();
  for (const door of doorsOf('song_bank')) {
    assert.equal(door, want, 'the Song bank’s Open is not its page');
    assert.doesNotMatch(door, /#tools|[?&]tool=/);
    assert.ok(existsSync(pageOf(door)), `${door} has no page`);
  }
  const tool = SPECIALIZED_TOOLS.find((t) => t.key === 'song_bank')!;
  assert.deepEqual(tool.door, { kind: 'page', href: want }, 'the Song bank’s own door moved; re-aim this guard');
  const songs = read('..', 'repertoire', 'page.tsx');
  assert.match(songs, /readPaidWidgetStatus\(admin, profile\.vendor_profile_id, 'song_bank'\)/, 'the page no longer holds the Song bank');
  assert.match(songs, /<RepertoireView/);
});

test('why the old address looped, and that both doors read one place', () => {
  assert.equal(OLD_SHOP_ANCHORS.tools, routes.vendorDashboard.shop.store.index(), 'Shop’s #tools lands on the Toolkit');
  assert.match(views, /export function toolOpenHref\(key: string\): string \{\s*return widgetOwnHref\(key\);/);
  assert.deepEqual([...WIDGETS_OPEN_OVER_SHOP], ['scanner', 'cake_tool', 'attire_tool']);
});

test('over Shop, the asked widget’s panel opens on arrival, and closing clears the address', () => {
  assert.match(makers, /opensOverShop\(inUrl\) \? inUrl :/, '?maker=<widget> does not open its panel on arrival');
  assert.match(makers, /if \(opensOverShop\(inUrl\)\) go\(null\)/, 'closing leaves ?maker=<widget> in the address');
});
