/**
 * GUARD — EVERY PAGE BEHIND A TAB OPENS ON TOP OF IT, AND IS THE SHIPPED PAGE (owner 6 Dec 2026, *"Yes real app
 * preview"*; brief `NEXT_BUILD_event_dashboard_preview.md`, `lib/event-panels.ts`).
 *
 *   1. The event layout carries the `@panel` slot inside the page's own providers, and the slot clears itself: a
 *      `default`, a `page` (Today), a `[...rest]` catch-all and a loading boundary that draw nothing.
 *   2. Every row of `EVENT_PANELS` has its intercept folder, whose page RE-EXPORTS the shipped page (no second body),
 *      whose layout frames it with `EventPanel at="<key>"`, and which has a loading file.
 *   3. The frame is the shared one: `rise` → `RiseRoute`, `sheet` → the shared `Sheet` that leaves the history to the
 *      route (one Back lands on the tab) and steps back after its close.
 *   4. No intercept exists without a row, and a page the map places on top that does not open there is named, with its
 *      reason, in `EVENT_PANELS_LEFT_AS_THEY_ARE` — never silently dropped.
 *   5. A static address beside an intercepted dynamic one (`orders/new` beside `orders/[orderId]`) loads whole.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { EVENT_PANELS, EVENT_PANELS_LEFT_AS_THEY_ARE, type EventPanelKey } from '@/lib/event-panels';

const web = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const EVENT = join(web, 'app/dashboard/[eventId]');
const SLOT = join(EVENT, '@panel');
const src = (abs: string) => stripComments(readFileSync(abs, 'utf8'));
const keys = Object.keys(EVENT_PANELS) as EventPanelKey[];

const outside = (k: string) => k.startsWith('(...)');
const realDir = (k: string) => (outside(k) ? join(web, 'app', k.slice('(...)'.length)) : join(EVENT, k));
const hasPanelBelow = (k: string) => keys.some((o) => o !== k && o.startsWith(`${k}/`));
const panelDir = (k: string) => join(SLOT, outside(k) ? k : `(.)${k}`, hasPanelBelow(k) ? '(panel)' : '');

test('1 · the event layout carries the slot inside the page providers, and the slot clears itself', () => {
  const layout = src(join(EVENT, 'layout.tsx'));
  assert.match(layout, /export default async function EventLayout\(\{ children, panel, params \}: Props\)/);
  assert.match(layout, /\{panel\}\s*\{children\}\s*<\/HomeCoverWordsProvider>/, 'the panel is not drawn beside the page, inside its providers');
  for (const f of ['default.tsx', 'page.tsx', 'loading.tsx', '[...rest]/page.tsx']) {
    assert.match(src(join(SLOT, f)), /return null;/, `@panel/${f} draws something`);
  }
});

test('2 · every panel is the shipped page, framed once', () => {
  for (const key of keys) {
    const real = realDir(key);
    const dir = panelDir(key);
    assert.ok(existsSync(join(real, 'page.tsx')), `${key}: no shipped page`);
    const rel = (f: string) => relative(dir, join(real, f)).replace(/\.tsx$/, '');
    const page = src(join(dir, 'page.tsx')).trim();
    assert.match(page, /^export \{ default(, dynamic)? \} from '[^']+';$/, `${key}: the panel page is not a bare re-export`);
    assert.ok(page.includes(`from '${rel('page.tsx')}'`), `${key}: the panel re-exports another page`);
    if (/^export const dynamic\b/m.test(readFileSync(join(real, 'page.tsx'), 'utf8'))) {
      assert.match(page, /export \{ default, dynamic \}/, `${key}: the page's dynamic setting is dropped in the panel`);
    }
    const layout = src(join(dir, 'layout.tsx'));
    assert.ok(layout.includes(`<EventPanel at="${key}">`), `${key}: the layout does not frame the page as its own panel`);
    // The page's own layout (a gate, Schedule's offline guard) runs inside the panel; one that joins parallel slots
    // (Details' `{ children, field }`) cannot, and is not the page.
    const props = (/export default (?:async )?function \w+\(\{([^}]*)\}/.exec(existsSync(join(real, 'layout.tsx')) ? src(join(real, 'layout.tsx')) : '')?.[1] ?? '')
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    if (props.length > 0 && props.every((x) => x === 'children' || x === 'params')) {
      assert.ok(layout.includes(`import PageLayout from '${rel('layout.tsx')}'`), `${key}: the page's own layout (its gate) is skipped`);
    }
    const loading = join(dir, 'loading.tsx');
    assert.ok(existsSync(loading), `${key}: no loading file — the panel would wait for the whole page to stand`);
    if (existsSync(join(real, 'loading.tsx'))) {
      assert.equal(src(loading).trim(), `export { default } from '${rel('loading.tsx')}';`, `${key}: not the page's own skeleton`);
    }
  }
});

test('3 · the frame is the shared one, and a sheet leaves the history to the route', () => {
  const panel = src(join(EVENT, '_components/event-panel.tsx'));
  assert.match(panel, /if \(panel\.kind === 'rise'\) \{\s*return \(\s*<RiseRoute title=\{panel\.title\} data=\{data\}>/);
  // A risen page keeps the event layout's page column (the same wrapper classes), so it never touches the screen's edge.
  const column = /<div className="(mx-auto w-full px-4 pb-6 pt-3 sm:px-6 sm:pt-6 lg:px-8)">\{children\}<\/div>\s*<\/RiseRoute>/.exec(panel)?.[1];
  assert.ok(column, 'a risen page lost its page column');
  assert.ok(src(join(EVENT, 'layout.tsx')).includes(`<div className="${column}">`), 'the risen column is not the event layout\'s own');
  assert.match(panel, /<Sheet open=\{open\} onClose=\{close\} labelledById=\{id\} title=\{title\} wide backCloses=\{false\}>/);
  assert.match(panel, /setOpen\(false\);\s*window\.setTimeout\(\(\) => router\.back\(\), RISE_CLOSE_MS\);/, 'the sheet does not close, then return to the tab');
  for (const k of keys) assert.ok(EVENT_PANELS[k].title.trim().length > 0, `${k}: no title`);
  // A late router commit can wipe the risen screen's history mark (the check-in desk at 1440): ✕ must still land.
  const route = src(join(web, 'app/_components/rise/rise-route.tsx'));
  assert.match(
    route,
    /if \(!st\?\.\[LAYER_MARK\]\) \{\s*const here = window\.location\.pathname;\s*window\.addEventListener\('popstate', \(\) => window\.location\.pathname === here && router\.back\(\), \{ once: true \}\);/,
    'a risen page whose mark was wiped stays up after ✕',
  );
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
  const resets = new Set(['', '[...rest]', '(.)orders/new']);
  for (const f of found) assert.ok(expected.has(f) || resets.has(f), `@panel/${f}: an intercept with no row in EVENT_PANELS`);
  for (const [k, why] of Object.entries(EVENT_PANELS_LEFT_AS_THEY_ARE)) {
    assert.ok(!(k in EVENT_PANELS), `${k}: both a panel and left as it is`);
    assert.ok(why.length > 40, `${k}: no reason given`);
  }
});

test('5 · a static address beside an intercepted dynamic one loads whole', () => {
  assert.ok(existsSync(join(EVENT, 'orders/new/page.tsx')));
  assert.match(src(join(SLOT, '(.)orders/new/page.tsx')), /return <LoadWhole \/>;/);
  for (const k of keys) {
    const m = /^(.*)\/\[[^\]]+\]$/.exec(k);
    const base = m?.[1];
    if (!base || outside(k)) continue;
    const parent = join(EVENT, base);
    for (const name of readdirSync(parent)) {
      if (name.startsWith('[') || name.startsWith('_') || !statSync(join(parent, name)).isDirectory()) continue;
      if (!existsSync(join(parent, name, 'page.tsx'))) continue;
      assert.ok(existsSync(join(SLOT, `(.)${base}`, name, 'page.tsx')), `${base}/${name}: swallowed by the ${k} panel`);
    }
  }
});
