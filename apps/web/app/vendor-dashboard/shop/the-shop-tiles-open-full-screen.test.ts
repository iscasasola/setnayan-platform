/**
 * 🖥 BUSINESS · PROMOTE · TOOLKIT · BADGES OPEN FULL SCREEN, LIKE SETTINGS, WITH THE EXIT IN THE UPPER LEFT.
 *
 * Owner, 15 Dec 2026, on the phone / Mac app: *"Toolkit going as a pop up. does not give the right interface for the
 * toolkit. fix this"* → *"Business, Promote, Toolkit, Badges should be like settings with a full screen interface"* →
 * *"with an exit on the upper left"*.
 *
 * What was wrong: the supplier panels of 6 Dec (c431ed968a, `lib/supplier-panels.ts`) gave the Shop's four tiles the
 * `sheet` frame — half the screen on a phone, a 440 px drawer on a computer, ✕ at the upper RIGHT — while the two tiles
 * beside them, Plan and Settings, kept the full screen they rose in (`@rise/(.)settings`, `RiseRoute` → `RiseScreen`).
 *
 * Held here:
 *   1 · THE FRAME — each of the four tiles' address opens the `rise` panel (RiseScreen: the whole screen), and so does
 *       every Toolkit page behind it (a shelf, a widget's page). Never `sheet`.
 *   2 · THE EXIT — the full screen's head starts with its exit (✕, named "Close"), before the title: the upper left.
 *       For these four the head runs the screen's whole width (the corner on a computer too) and the target is 44 px.
 *       ✕ goes back to where the supplier came from; an address loaded on its own lands on the tab (`PanelFrame`).
 *   3 · ONE STEP IN — a Toolkit shelf or widget page names the head with its own name and ‹ ("Back") in ✕'s place,
 *       one page back; the page's name is never lost with the pinned row's.
 *   4 · THE LINKS STILL LAND — `?maker=` still opens its maker over Shop; a tile's own address still reads as its page.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';
import {
  SHOP_FULL_SCREEN_TILES,
  SUPPLIER_PANELS,
  readSupplierPanel,
  supplierPanelData,
  supplierPanelForPath,
  supplierPanelIsShopFullScreen,
  supplierPanelStepsIn,
  type SupplierPanelKey,
} from '@/lib/supplier-panels';
import { SHOP_TOOL_HREF, oldShopDoor } from './_components/shop-sections';
import { RiseScreen } from '@/app/_components/rise/rise-screen';
import { STEP_BACK_LABEL } from '@/app/vendor-dashboard/_components/panel-name';

(globalThis as unknown as { React: unknown }).React = React;

const WEB = join(__dirname, '..', '..', '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const TILES = ['business', 'promote', 'toolkit', 'badges'] as const;
const TOOLKIT_PAGES: SupplierPanelKey[] = ['shop/store/[shelf]', 'shop/store/[shelf]/[item]'];

test('1 · each of the four tiles opens the full screen, never the sheet; so does every Toolkit page behind it', () => {
  assert.deepEqual(Object.keys(SHOP_FULL_SCREEN_TILES), [...TILES]);
  for (const tile of TILES) {
    const hit = supplierPanelForPath(SHOP_TOOL_HREF[tile], '');
    assert.equal(hit?.key, SHOP_FULL_SCREEN_TILES[tile], `${tile}: the tile's address does not open its own panel`);
    assert.equal(SUPPLIER_PANELS[hit!.key].kind, 'rise', `${tile}: opens as a pop-up (sheet), not full screen like Settings`);
  }
  for (const key of TOOLKIT_PAGES) assert.equal(SUPPLIER_PANELS[key].kind, 'rise', `${key}: a Toolkit page opens as a pop-up`);
  // The tile's own words head the screen.
  assert.equal(SUPPLIER_PANELS['shop/store'].title, 'Toolkit');
  assert.equal(SUPPLIER_PANELS['shop/business'].title, 'Business');
  assert.equal(SUPPLIER_PANELS['shop/promote'].title, 'Promote');
  // `rise` is the full screen: the shared frame hands it to RiseRoute → RiseScreen, the screen Settings rises in.
  const frame = code('app/_components/panels/panel-frame.tsx');
  assert.match(frame, /if \(kind === 'rise'\) \{\s*return \(\s*<RiseRoute\b/);
  assert.match(code('app/vendor-dashboard/@rise/(.)settings/layout.tsx'), /<RiseRoute\b/, 'Settings no longer rises full screen — re-read the ruling');
  const route = code('app/_components/rise/rise-route.tsx');
  assert.match(route, /<RiseScreen title=\{headTitle\} line=\{headLine\} back=\{over\?\.back\} onClose=\{leave\}/);
});

test('2 · the exit is the first thing in the head (upper left), named, 44 px, and goes back where the supplier came from', () => {
  const html = renderToStaticMarkup(
    React.createElement(RiseScreen, { title: 'Toolkit', onClose: () => {}, data: supplierPanelData('shop/store') } as React.ComponentProps<typeof RiseScreen>, 'rows'),
  );
  assert.match(html, /data-rise-screen="supplier-panel-shop-store"[^>]*class="fixed inset-0 [^"]*h-\[100dvh\]/, 'not the whole screen');
  const head = html.slice(html.indexOf('data-rise-head'), html.indexOf('data-rise-body'));
  const close = head.indexOf('data-rise-close');
  const title = head.indexOf('data-rise-title');
  assert.ok(close > 0 && title > close, 'the exit does not come before the title — it is not at the upper left');
  assert.match(head.slice(close, title), /<button[^>]*aria-label="Close"/, 'the exit has no accessible name');
  assert.match(head, />Toolkit</);
  // The corner and the 44 px target, for these four (supplier-panel.css, loaded with the panel).
  const css = code('app/vendor-dashboard/_components/supplier-panel.css');
  for (const tile of TILES) {
    const data = supplierPanelData(SHOP_FULL_SCREEN_TILES[tile]);
    assert.ok(css.split(`[data-rise-screen^='${data}']`).length - 1 >= 2, `${tile}: its head is not held to the corner / 44 px`);
  }
  assert.match(css, /\[data-rise-head\]\s*>\s*div:first-child \{\s*max-width: none;/, 'on a computer the exit sits over the centre column, not in the corner');
  assert.match(css, /\[data-rise-close\]\s*>\s*:is\(button, a\) \{\s*min-width: 44px;\s*min-height: 44px;/, 'the exit is under 44 px');
  // ✕ → back; an address loaded on its own (no tab under it in the history) → the tab's address.
  const route = code('app/_components/rise/rise-route.tsx');
  assert.match(route, /if \(onLeave\?\.\(\)\) return;/);
  assert.match(route, /else router\.back\(\);/);
  const frame = code('app/_components/panels/panel-frame.tsx');
  assert.match(frame, /here\.searchParams\.delete\(query\);\s*router\.replace\(here\.pathname \+ here\.search \+ here\.hash, \{ scroll: false \}\);/);
});

test('2b · Settings and Plan, the tiles beside them, hold their exit to the same corner (owner, 15 Dec 2026: "yes move settings and plan exit to upper left")', () => {
  const css = code('app/vendor-dashboard/_components/supplier-panel.css');
  for (const [dir, data] of [['(.)settings', 'avatar-settings'], ['(.)subscription', 'avatar-plan']] as const) {
    const layout = code(`app/vendor-dashboard/@rise/${dir}/layout.tsx`);
    assert.match(layout, new RegExp(`data="${data}"`), `${dir}: its screen was renamed — re-point the corner rule`);
    assert.match(layout, /import '\.\.\/\.\.\/_components\/supplier-panel\.css';/, `${dir}: the corner rule is not loaded with the screen`);
    // The corner rule and the 44 px rule each name it (and, since 15 Dec 2026, so do the tiles' own drawing rules).
    assert.ok(css.split(`[data-rise-screen='${data}']`).length - 1 >= 2, `${data}: its exit is not held to the corner / 44 px`);
  }
});

test('3 · one step in, the Toolkit page names the head and ‹ takes ✕’s place', () => {
  for (const key of TOOLKIT_PAGES) assert.equal(supplierPanelStepsIn(key), true, `${key}: loses its own name and its way back inside the full screen`);
  for (const tile of TILES) assert.equal(supplierPanelStepsIn(SHOP_FULL_SCREEN_TILES[tile]), false, `${tile}: the tile's own screen keeps ✕`);
  for (const key of ['shop/qrs/[code]', 'collections/albums', 'notifications'] as SupplierPanelKey[]) assert.equal(supplierPanelStepsIn(key), false, `${key}: changed`);
  const panel = code('app/vendor-dashboard/_components/supplier-panel.tsx');
  assert.match(panel, /<PanelStepsIn on=\{supplierPanelStepsIn\(at\)\}>/);
  const row = code('app/vendor-dashboard/_components/panel-name.tsx');
  assert.equal(STEP_BACK_LABEL, 'Back');
  assert.match(row, /const stepsIn = useContext\(StepsIn\) && !ghost && !same && Boolean\(title\);/);
  assert.match(row, /setHead\(\{ title, back: \{ label: STEP_BACK_LABEL, onBack: \(\) => window\.history\.back\(\) \} \}\);\s*return \(\) => setHead\(null\);/);
  // ‹ is drawn where ✕ was — the same spot in the head.
  const html = renderToStaticMarkup(
    React.createElement(
      RiseScreen,
      { title: 'Widgets', line: 'Toolkit', back: { label: STEP_BACK_LABEL, onBack: () => {} }, onClose: () => {}, data: supplierPanelData('shop/store/[shelf]') } as React.ComponentProps<typeof RiseScreen>,
      'rows',
    ),
  );
  const head = html.slice(html.indexOf('data-rise-head'), html.indexOf('data-rise-body'));
  assert.match(head.slice(head.indexOf('data-rise-close'), head.indexOf('data-rise-title')), /<button[^>]*aria-label="Back"/);
  assert.doesNotMatch(head, /aria-label="Close"/, 'two ways out in one head');
  assert.match(head, />Widgets<[\s\S]*>Toolkit</);
  // A pinned row whose ‹ and title stepped aside leaves no empty line.
  assert.match(code('app/vendor-dashboard/_components/supplier-panel.css'), /\[data-rise-screen\] \[data-panel-body\] \[data-tool-pin\] > div:first-child:empty \{\s*min-height: 0;/);
});

test('4 · the links still land: ?maker= opens its maker over Shop; a page’s address reads back as itself', () => {
  assert.equal(oldShopDoor({ maker: 'cake' }), null, '?maker= was forwarded away from Shop');
  assert.match(code('app/vendor-dashboard/shop/page.tsx'), /ShopMakerOver/);
  const item = supplierPanelForPath('/vendor-dashboard/shop/store/tools/cake_tool', '');
  assert.equal(item?.key, 'shop/store/[shelf]/[item]');
  assert.deepEqual(readSupplierPanel(item?.value)?.params, { shelf: 'tools', item: 'cake_tool' });
  assert.equal(readSupplierPanel('shop/badges?award=top10')?.search.award, 'top10');
});

test('5 · Back inside the Toolkit steps one page back; ✕ after a step still steps back to the tab', () => {
  // The page that arrived marks its entry as the screen's own (lib/a-step-inside-a-layer-keeps-it-open.test.ts).
  const row = code('app/vendor-dashboard/_components/panel-name.tsx');
  assert.match(row, /if \(!stepsIn \|\| !setHead\) return;\s*markEntryForOpenLayer\(\);/);
  // Every address opened by a press is remembered, not only the last, so the Toolkit's ✕ after a visit to a shelf
  // steps back to Shop instead of replacing the address and leaving a dead entry.
  const doors = code('app/_components/panels/use-panel-doors.ts');
  assert.match(doors, /const openedHere = new Set<string>\(\);/);
  assert.match(doors, /return openedHere\.has\(href\);/);
});

test('6 · the full screen keeps the page’s side margins (the page’s own root gives its padding up inside a panel)', () => {
  // panel-body.css zeroes the page root's side and top padding inside a panel: the frame's column is the one margin.
  assert.match(code('app/_components/panels/panel-body.css'), /\[data-panel-body\] > :not\(\[hidden\]\) \{\s*padding-left: 0;\s*padding-right: 0;/);
  const panel = code('app/vendor-dashboard/_components/supplier-panel.tsx');
  assert.match(panel, /const SHOP_FULL_SCREEN_COLUMN = 'w-full px-4 pt-3 sm:px-6';/, 'the four screens run edge to edge with no gutter');
  assert.match(panel, /column=\{supplierPanelIsShopFullScreen\(at\) \? SHOP_FULL_SCREEN_COLUMN : SUPPLIER_PAGE_COLUMN\}/);
  for (const key of [...Object.values(SHOP_FULL_SCREEN_TILES), ...TOOLKIT_PAGES]) assert.equal(supplierPanelIsShopFullScreen(key), true, key);
  for (const key of ['shop/qrs/[code]', 'collections/albums', 'notifications', 'deep-search'] as SupplierPanelKey[]) assert.equal(supplierPanelIsShopFullScreen(key), false, `${key}: its column changed`);
});
