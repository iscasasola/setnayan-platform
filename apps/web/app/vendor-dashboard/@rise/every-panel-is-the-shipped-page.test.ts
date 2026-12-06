/**
 * GUARD — EVERY SUPPLIER PAGE BEHIND A TAB OPENS ON TOP OF IT, AND IS THE SHIPPED PAGE (owner 6 Dec 2026, "build the
 * supplier panels too"; `lib/supplier-panels.ts`, the twin of the event dashboard's guard).
 *
 *   1. The console layout carries the `@rise` slot, and the slot clears itself: a `default`, a `page` (Today), a
 *      `[...rest]` catch-all and a loading boundary that draw nothing.
 *   2. Every row of `SUPPLIER_PANELS` has its intercept folder, whose page RE-EXPORTS the shipped page (no second body),
 *      whose layout frames it with `SupplierPanel at="<key>"`, and which has a loading file (the page's own skeleton
 *      where it has one).
 *   3. The frame is the shared one: `rise` → `RiseRoute`, `sheet` → the shared `Sheet` that leaves the history to the
 *      route (one Back lands on the tab) and steps back after its close; a panel keeps the tab's look.
 *   4. No intercept exists without a row (or the older risen pages, reused as they are), and a page the prototype
 *      places on top that does not open there is named, with its reason — never silently dropped.
 *   5. A static address beside an intercepted dynamic one loads whole, or is a panel of its own.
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
  type SupplierPanelKey,
} from '@/lib/supplier-panels';

const web = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const VD = join(web, 'app/vendor-dashboard');
const SLOT = join(VD, '@rise');
const src = (abs: string) => stripComments(readFileSync(abs, 'utf8'));
const keys = Object.keys(SUPPLIER_PANELS) as SupplierPanelKey[];
const hasPanelBelow = (k: string) => keys.some((o) => o !== k && o.startsWith(`${k}/`));
const panelDir = (k: string) => join(SLOT, `(.)${k}`, hasPanelBelow(k) ? '(panel)' : '');

test('1 · the console layout carries the slot, and the slot clears itself', () => {
  const layout = src(join(VD, 'layout.tsx'));
  assert.match(layout, /<BasicSetupHold hold=\{setupHold\}>\{children\}<\/BasicSetupHold>\s*\{rise\}/);
  for (const f of ['default.tsx', 'page.tsx', 'loading.tsx', '[...rest]/page.tsx']) {
    assert.match(src(join(SLOT, f)), /return null;/, `@rise/${f} draws something`);
  }
});

test('2 · every panel is the shipped page, framed once', () => {
  for (const key of keys) {
    const real = join(VD, key);
    const dir = panelDir(key);
    assert.ok(existsSync(join(real, 'page.tsx')), `${key}: no shipped page`);
    const rel = (f: string) => relative(dir, join(real, f)).replace(/\.tsx$/, '');
    const page = src(join(dir, 'page.tsx')).trim();
    assert.match(page, /^export \{ default(, dynamic)? \} from '[^']+';$/, `${key}: the panel page is not a bare re-export`);
    assert.ok(page.includes(`from '${rel('page.tsx')}'`), `${key}: the panel re-exports another page`);
    if (/^export const dynamic\b/m.test(readFileSync(join(real, 'page.tsx'), 'utf8'))) {
      assert.match(page, /export \{ default, dynamic \}/, `${key}: the page's dynamic setting is dropped in the panel`);
    }
    // A page that redirects every visitor (a forwarding address) would leave an empty panel.
    assert.doesNotMatch(src(join(real, 'page.tsx')), /^\s{2}(permanentRedirect|redirect)\(/m, `${key}: a forwarding address cannot be a panel`);
    assert.ok(!existsSync(join(real, 'layout.tsx')), `${key}: the page has a layout of its own the panel would skip`);
    const layout = src(join(dir, 'layout.tsx'));
    assert.ok(layout.includes(`<SupplierPanel at="${key}">`), `${key}: the layout does not frame the page as its own panel`);
    const loading = join(dir, 'loading.tsx');
    assert.ok(existsSync(loading), `${key}: no loading file — the panel would wait for the whole page to stand`);
    if (existsSync(join(real, 'loading.tsx'))) {
      assert.equal(src(loading).trim(), `export { default } from '${rel('loading.tsx')}';`, `${key}: not the page's own skeleton`);
    } else {
      assert.match(src(loading), /return null;/, `${key}: a made-up skeleton for a page that draws none`);
    }
  }
});

test('3 · the frame is the shared one, a sheet leaves the history to the route, and the tab keeps its look', () => {
  const panel = src(join(VD, '_components/supplier-panel.tsx'));
  assert.match(panel, /if \(panel\.kind === 'rise'\) \{\s*return \(\s*<RiseRoute title=\{panel\.title\} data=\{data\}>/);
  assert.match(panel, /<Sheet open=\{open\} onClose=\{close\} labelledById=\{id\} title=\{title\} wide backCloses=\{false\}>/);
  assert.match(panel, /setOpen\(false\);\s*window\.setTimeout\(\(\) => router\.back\(\), RISE_CLOSE_MS\);/, 'the sheet does not close, then return to the tab');
  assert.match(panel, /useWearsTheTabsLook\(\);/, 'a panel turns the tab under it to its own look');
  const hook = src(join(web, 'app/_components/rise/use-wears-the-tabs-look.ts'));
  assert.match(hook, /useLayoutEffect\(\(\) => \{\s*document\.documentElement\.setAttribute\(PANEL_OVER_ATTR, ''\);\s*window\.dispatchEvent\(new Event\(PANEL_OVER_EVENT\)\);/);
  assert.match(hook, /removeAttribute\(PANEL_OVER_ATTR\);\s*window\.setTimeout\(\(\) => window\.dispatchEvent\(new Event\(PANEL_OVER_EVENT\)\), 0\);/);
  for (const k of keys) assert.ok(SUPPLIER_PANELS[k].title.trim().length > 0, `${k}: no title`);
});

test('4 · no intercept without a row; every page left as it is is named with its reason', () => {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const abs = join(dir, name);
      if (statSync(abs).isDirectory()) walk(abs);
      else if (name === 'page.tsx') found.push(relative(SLOT, dir));
    }
  };
  walk(SLOT);
  const expected = new Set(keys.map((k) => relative(SLOT, panelDir(k))));
  const older = Object.keys(SUPPLIER_PANELS_ALREADY_RISEN);
  const resets = new Set(['', '[...rest]', '(.)services/new/[category]']);
  for (const f of found) {
    const ok = expected.has(f) || resets.has(f) || older.some((k) => f === `(.)${k}`);
    assert.ok(ok, `@rise/${f}: an intercept with no row in SUPPLIER_PANELS`);
  }
  for (const k of older) {
    assert.ok(existsSync(join(SLOT, `(.)${k}`, 'layout.tsx')), `${k}: named as already risen, but no risen layout`);
    assert.match(src(join(SLOT, `(.)${k}`, 'layout.tsx')), /<RiseRoute\b/, `${k}: the older risen page lost its frame`);
    assert.ok(!(k in SUPPLIER_PANELS), `${k}: framed twice`);
  }
  for (const [k, why] of Object.entries(SUPPLIER_PANELS_LEFT_AS_THEY_ARE)) {
    assert.ok(!(k in SUPPLIER_PANELS), `${k}: both a panel and left as it is`);
    assert.ok(why.length > 40, `${k}: no reason given`);
  }
});

test('5 · a static address beside an intercepted dynamic one loads whole, or is a panel of its own', () => {
  for (const k of keys) {
    const base = /^(.*)\/\[[^\]]+\]$/.exec(k)?.[1];
    if (!base) continue;
    const parent = join(VD, base);
    for (const name of readdirSync(parent)) {
      if (name.startsWith('[') || name.startsWith('_') || !statSync(join(parent, name)).isDirectory()) continue;
      if (!existsSync(join(parent, name, 'page.tsx'))) continue;
      const mine = join(SLOT, `(.)${base}`, name);
      assert.ok(existsSync(join(mine, 'page.tsx')) || existsSync(join(mine, '(panel)', 'page.tsx')), `${base}/${name}: swallowed by the ${k} panel`);
    }
  }
});
