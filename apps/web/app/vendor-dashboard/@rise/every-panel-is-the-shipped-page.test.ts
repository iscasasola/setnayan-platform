/**
 * GUARD — EVERY SUPPLIER PAGE BEHIND A TAB OPENS ON TOP OF IT, AND IS THE SHIPPED PAGE (owner 6 Dec 2026, "build the
 * supplier panels too"; `lib/supplier-panels.ts`, the twin of the event dashboard's guard). Opened BY QUERY (the tab's
 * `?panel=`), so no page adds a route: Vercel caps a deployment at 2048 (the event preview of a5fc2806b went over).
 *
 *   1. The console layout carries the `@rise` slot and the doors; the slot's `page` and `[...rest]` draw the panel the
 *      query names, its `default` and `loading` draw nothing.
 *   2. Every query row maps to the shipped page's own module (and its own skeleton, never an invented one); every
 *      `address` row keeps an intercept that re-exports the page; no other intercept exists beside the older risen ones.
 *   3. The pure helpers round-trip every query row, keep the tab's own query, and never take a tab or another page.
 *   4. The frame is the shared one (`PanelFrame`), and every page left as it is is named with its reason.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import {
  SUPPLIER_PANELS,
  SUPPLIER_PANELS_ALREADY_RISEN,
  SUPPLIER_PANELS_LEFT_AS_THEY_ARE,
  readSupplierPanel,
  supplierPanelForPath,
  supplierPanelHref,
  type SupplierPanel,
  type SupplierPanelKey,
} from '@/lib/supplier-panels';
import { repeatsThePanelsName } from '../_components/panel-name';

const web = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const VD = join(web, 'app/vendor-dashboard');
const SLOT = join(VD, '@rise');
const src = (abs: string) => stripComments(readFileSync(abs, 'utf8'));
const keys = Object.keys(SUPPLIER_PANELS) as SupplierPanelKey[];
const byAddress = (k: SupplierPanelKey) => (SUPPLIER_PANELS[k] as SupplierPanel).via === 'address';
const hasAddressBelow = (k: string) => keys.some((o) => o !== k && o.startsWith(`${k}/`) && byAddress(o));
const folderOf = (k: string) => join(SLOT, `(.)${k}`, hasAddressBelow(k) ? '(panel)' : '');
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A loading file that is only `export { default } from '../(../)loading'`: the outer boundary, borrowed (pure). */
const borrowsOuterLoader = (code: string) => /^export \{ default \} from '(?:\.\.\/)+loading';$/.test(code.trim());

test('1 · the layout carries the slot and the doors; the slot draws the panel its query names', () => {
  const layout = src(join(VD, 'layout.tsx'));
  assert.match(layout, /<BasicSetupHold hold=\{setupHold\} fields=\{[^}]*\}>\{children\}<\/BasicSetupHold>\s*(?:\{\s*\}\s*)?<Arriving>\{rise\}<\/Arriving>\s*(?:\{\s*\}\s*)?<SupplierPanelDoors \/>/);
  // Whom an Account Manager checks with reaches the panel as it reaches the page under it.
  const around = layout.slice(layout.indexOf('<MoneyCheck who={moneyCheckWith}>'), layout.indexOf('</MoneyCheck>'));
  for (const inside of ['{children}', '{rise}']) assert.ok(around.includes(inside), `${inside} stands outside MoneyCheck`);
  for (const f of ['default.tsx', 'loading.tsx']) assert.match(src(join(SLOT, f)), /return null;/, `@rise/${f} draws something`);
  for (const f of ['page.tsx', '[...rest]/page.tsx']) {
    assert.match(src(join(SLOT, f)), /<SupplierPanelFromQuery searchParams=\{searchParams\} \/>/, `@rise/${f}`);
  }
  const q = src(join(VD, '_components/supplier-panel-from-query.tsx'));
  assert.match(q, /const open = readSupplierPanel\(search\[SUPPLIER_PANEL_PARAM\]\);/);
  assert.match(q, /<SupplierPanel at=\{open\.key\} byQuery params=\{open\.params\}>\s*<PanelPage modules=\{modules\} params=\{open\.params\} search=\{open\.search\} \/>/);
  // The doors load their listener by import() once the page has drawn (main's lazy doors, `event-panel-doors.tsx`).
  const doors = src(join(VD, '_components/supplier-panel-doors.tsx'));
  assert.match(doors, /import\('\.\/supplier-panel-listen'\)/);
  assert.doesNotMatch(doors, /from '@\/lib\/supplier-panels'|from '@\/app\/_components\/panels\/use-panel-doors'/, 'the table or the listener is in the first load');
  const listen = src(join(VD, '_components/supplier-panel-listen.ts'));
  assert.match(listen, /return listenForPanelDoors\(router, \(url\) => \{\s*const hit = supplierPanelForPath\(url\.pathname, url\.search\);/);
});

test('2 · every row is the shipped page: query rows through the map, address rows through their intercept', () => {
  const map = src(join(VD, '_components/supplier-panel-pages.ts'));
  for (const key of keys) {
    const dir = join(VD, key);
    assert.ok(existsSync(join(dir, 'page.tsx')), `${key}: no shipped page`);
    assert.ok(!existsSync(join(dir, 'layout.tsx')), `${key}: the page has a layout of its own the panel would skip`);
    // A page that forwards every visitor would leave an empty panel.
    assert.doesNotMatch(src(join(dir, 'page.tsx')), /^\s{2}(permanentRedirect|redirect)\(/m, `${key}: a forwarding address cannot be a panel`);
    const row = new RegExp(`^  '${esc(key)}': \\{ (.*) \\},$`, 'm').exec(map);
    if (byAddress(key)) {
      assert.equal(row, null, `${key}: an address panel is in the query map too`);
      const folder = folderOf(key);
      const rel = (f: string) => relative(folder, join(dir, f)).replace(/\.tsx$/, '');
      const page = src(join(folder, 'page.tsx')).trim();
      assert.match(page, new RegExp(`^export \\{ default(, dynamic)? \\} from '${esc(rel('page.tsx'))}';$`), `${key}: not the shipped page`);
      if (/^export const dynamic\b/m.test(readFileSync(join(dir, 'page.tsx'), 'utf8'))) assert.match(page, /export \{ default, dynamic \}/);
      assert.ok(src(join(folder, 'layout.tsx')).includes(`<SupplierPanel at="${key}">`), `${key}: not framed as its own panel`);
      assert.ok(existsSync(join(folder, 'loading.tsx')), `${key}: no loading file`);
      continue;
    }
    assert.ok(row, `${key}: no module in SUPPLIER_PANEL_PAGES — the panel would draw nothing`);
    const parts = row?.[1] ?? '';
    assert.ok(parts.includes(`page: () => import('@/app/vendor-dashboard/${key}/page')`), `${key}: the map imports another page`);
    // The page's own skeleton rides with it; a loader that only borrows an outer boundary (Today's Ghost, re-exported so
    // its own address keeps the loader it had) is not the page's skeleton, so it must not draw inside the panel.
    const own = existsSync(join(dir, 'loading.tsx')) && !borrowsOuterLoader(src(join(dir, 'loading.tsx')));
    assert.equal(parts.includes(`loading: () => import('@/app/vendor-dashboard/${key}/loading')`), own, `${key}: its skeleton is skipped, invented or borrowed`);
    assert.ok(!parts.includes('layout:'), `${key}: a layout rides that the page does not have`);
  }
  // No intercept folder without an address row (or an older risen page): each one is a route Vercel counts.
  const found: string[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      const a = join(d, n);
      if (statSync(a).isDirectory()) walk(a);
      else if (n === 'page.tsx') found.push(relative(SLOT, d));
    }
  };
  walk(SLOT);
  const older = Object.keys(SUPPLIER_PANELS_ALREADY_RISEN).map((k) => `(.)${k}`);
  const allowed = new Set(['', '[...rest]', '(.)services/new/[category]', ...older, ...keys.filter(byAddress).map((k) => relative(SLOT, folderOf(k)))]);
  for (const f of found) assert.ok(allowed.has(f), `@rise/${f}: an intercept route with no address row (each costs Vercel routes)`);
  assert.ok(keys.filter(byAddress).length <= 4, 'more than a handful of intercept routes — open them by query');
  for (const k of Object.keys(SUPPLIER_PANELS_ALREADY_RISEN)) {
    assert.match(src(join(SLOT, `(.)${k}`, 'layout.tsx')), /<RiseRoute\b/, `${k}: the older risen page lost its frame`);
    assert.ok(!(k in SUPPLIER_PANELS), `${k}: framed twice`);
  }
});

test('3 · the pure helpers round-trip every query row', () => {
  for (const key of keys) {
    const fill = key.replace(/\[(\w+)\]/g, (_m, n: string) => `${n}-1`);
    const hit = supplierPanelForPath(`/vendor-dashboard/${fill}`, '?x=1');
    if (byAddress(key)) {
      assert.equal(hit, null, `${key}: an address panel was taken by the query doors`);
      continue;
    }
    assert.equal(hit?.key, key, `${key}: a press on its address does not open it`);
    const href = supplierPanelHref('/vendor-dashboard/customers', 'gear=1', hit!.value);
    const q = new URL(href, 'https://x.test').searchParams;
    assert.equal(q.get('gear'), '1', 'the tab lost its own query');
    const back = readSupplierPanel(q.get('panel') ?? undefined);
    assert.equal(back?.key, key, `${key}: ?panel= does not read back as itself`);
    for (const m of key.matchAll(/\[(\w+)\]/g)) assert.equal(back?.params[m[1] ?? ''], `${m[1]}-1`);
    assert.deepEqual(back?.search, { x: '1' }, `${key}: the page's own search is lost`);
  }
  // The five tabs, the older risen pages, the pages left as they are and other areas are never taken.
  for (const p of ['', '/customers', '/services', '/shop', '/collections', '/settings', '/profile', '/messages', '/contracts', '/shop/qrs', '/services/requests/new']) {
    assert.equal(supplierPanelForPath(`/vendor-dashboard${p}`, ''), null, p || 'Today');
  }
  assert.equal(supplierPanelForPath('/dashboard/x/disputes', ''), null, 'another area');
});

test('4 · the frame is the shared one, and every page left as it is is named with its reason', () => {
  const panel = src(join(VD, '_components/supplier-panel.tsx'));
  assert.match(panel, /<PanelFrame\s+kind=\{panel\.kind\}\s+title=\{title\}\s+data=\{supplierPanelData\(at\)\}\s+query=\{byQuery \? SUPPLIER_PANEL_PARAM : undefined\}/);
  for (const k of keys) assert.ok(SUPPLIER_PANELS[k].title.trim().length > 0, `${k}: no title`);
  // The tab keeps its place: the shared frame puts it back (`useKeepsTheTabsPlace`, panel-frame.tsx), never a local copy.
  assert.match(src(join(web, 'app/_components/panels/panel-frame.tsx')), /useKeepsTheTabsPlace\(\);/);
  assert.ok(!existsSync(join(VD, '_components/supplier-panel-scroll.ts')), 'a second copy of the scroll fix');
  for (const [k, why] of Object.entries(SUPPLIER_PANELS_LEFT_AS_THEY_ARE)) {
    assert.ok(!(k in SUPPLIER_PANELS), `${k}: both a panel and left as it is`);
    assert.ok(why.length > 40, `${k}: no reason given`);
  }
});

test('5 · one header: a pinned row that only repeats the panel’s name is not drawn twice inside the panel', () => {
  // The rule (pure): the same name, whatever its case, spacing or apostrophe; anything else, or no panel, stays.
  assert.equal(repeatsThePanelsName('Deep Search', 'deep  search'), true);
  assert.equal(repeatsThePanelsName('Your shop’s QR', "Your shop's QR"), true);
  assert.equal(repeatsThePanelsName('Toolkit', 'Marketing'), false, 'a Toolkit shelf’s own name is hidden');
  assert.equal(repeatsThePanelsName('Bundles', 'Packages'), false);
  assert.equal(repeatsThePanelsName(null, 'Business'), false, 'the page on its own address loses its title');
  // The panel hands its name down; ToolPin's row asks it, whole (back + title only) or keeping its count or line.
  const panel = src(join(VD, '_components/supplier-panel.tsx'));
  assert.match(panel, /<PanelNameProvider name=\{title\}>\{children\}<\/PanelNameProvider>/);
  assert.match(panel, /import '\.\/supplier-panel\.css';/);
  const pin = src(join(VD, '_components/tool-page.tsx'));
  const fn = pin.slice(pin.indexOf('export function ToolPin('), pin.indexOf('export function ToolSection('));
  assert.match(fn, /<ToolPinRow\s+title=\{title\}\s+whole=\{!right && !sub\}/);
  const row = src(join(VD, '_components/panel-name.tsx'));
  assert.match(row, /data-page-name=\{same && whole \? '' : undefined\}/);
  assert.match(row, /data-names-the-panel=\{same && !whole \? '' : undefined\}/);
  // A row that keeps a count loses only its title, kept for a screen reader.
  const css = src(join(VD, '_components/supplier-panel.css'));
  assert.match(css, /\[data-panel-body\] \[data-names-the-panel\] h1 \{[^}]*position: absolute;[^}]*clip: rect\(0, 0, 0, 0\);/);
  assert.doesNotMatch(css, /display: none/, 'the title is gone for a screen reader too');
});
