/**
 * GUARD — EVERY PAGE BEHIND A TAB OPENS ON TOP OF IT, AND IS THE SHIPPED PAGE (owner 6 Dec 2026, *"Yes real app
 * preview"*; brief `NEXT_BUILD_event_dashboard_preview.md`, `lib/event-panels.ts`). Vercel caps a deployment at 2048
 * routes and an intercept folder costs one (the preview of a5fc2806b went over), so a panel opens BY QUERY on the tab's
 * own address; only the pages that write their own address keep an intercept.
 *
 *   1. The event layout carries the `@panel` slot and the doors inside the page's providers; the slot's pages draw the
 *      panel a `?panel=` names, or nothing.
 *   2. Every `query` row resolves to its real page module through the static map — its page, its skeleton, and its
 *      layout exactly when that layout gates or adds to the page — and every `address` row has its intercept folder,
 *      which runs the shipped page inside the panel (`staysInPanel`). No other intercept exists.
 *   3. The pure helpers round-trip every row: a pressed address → `?panel=` → the same row and params.
 *   4. The frame is the shared one (Sheet / RiseRoute, ✕ back to the tab, the tab's look kept).
 *   5. A page the map places on top that does not open there is named, with its reason, never silently dropped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import {
  EVENT_PANELS,
  EVENT_PANELS_LEFT_AS_THEY_ARE,
  eventPanelForPath,
  onAddressPanel,
  eventPanelHref,
  readEventPanel,
  type EventPanel,
  type EventPanelKey,
} from '@/lib/event-panels';

const web = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const EVENT = join(web, 'app/dashboard/[eventId]');
const SLOT = join(EVENT, '@panel');
const src = (abs: string) => stripComments(readFileSync(abs, 'utf8'));
const keys = Object.keys(EVENT_PANELS) as EventPanelKey[];
const byAddress = (k: EventPanelKey) => (EVENT_PANELS[k] as EventPanel).via === 'address';
const outside = (k: string) => k.startsWith('(...)');
const realDir = (k: string) => (outside(k) ? join(web, 'app', k.slice('(...)'.length)) : join(EVENT, k));
const spec = (k: string) => (outside(k) ? `@/app/${k.slice('(...)'.length)}` : `@/app/dashboard/[eventId]/${k}`);
const layoutProps = (dir: string) =>
  (/export default (?:async )?function \w+\(\{([^}]*)\}/.exec(existsSync(join(dir, 'layout.tsx')) ? src(join(dir, 'layout.tsx')) : '')?.[1] ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
const layoutRides = (dir: string) => {
  const p = layoutProps(dir);
  return p.length > 0 && p.every((x) => x === 'children' || x === 'params');
};

test('1 · the layout carries the slot and the doors; the slot draws the panel its query names', () => {
  const layout = src(join(EVENT, 'layout.tsx'));
  assert.match(layout, /export default async function EventLayout\(\{ children, panel, params \}: Props\)/);
  // The panel, the doors and the page, in that order and nothing between them, inside what the seat may change.
  assert.match(layout, /<SeatMayChangeProvider [^\n]*>\s*\{panel\}\s*<EventPanelDoors eventId=\{eventId\} \/>\s*\{children\}\s*<\/SeatMayChangeProvider>\s*<\/HomeCoverWordsProvider>/);
  for (const f of ['default.tsx', 'loading.tsx']) assert.match(src(join(SLOT, f)), /return null;/, `@panel/${f} draws something`);
  for (const f of ['page.tsx', '[...rest]/page.tsx']) {
    assert.match(src(join(SLOT, f)), /<EventPanelFromQuery eventId=\{eventId\} searchParams=\{searchParams\} \/>/, `@panel/${f}`);
  }
  const q = src(join(EVENT, '_components/event-panel-from-query.tsx'));
  assert.match(q, /const open = readEventPanel\(search\[EVENT_PANEL_PARAM\], eventId\);/);
  assert.match(q, /<EventPanel at=\{open\.key\} byQuery>\s*<PanelPage modules=\{modules\} params=\{open\.params\} search=\{open\.search\} \/>/);
});

test('2 · every row is the real page: query rows through the map, address rows through their intercept', () => {
  const map = src(join(EVENT, '_components/event-panel-pages.ts'));
  for (const key of keys) {
    const dir = realDir(key);
    assert.ok(existsSync(join(dir, 'page.tsx')), `${key}: no shipped page`);
    const row = new RegExp(`^  '${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}': \\{ (.*) \\},$`, 'm').exec(map);
    if (byAddress(key)) {
      assert.equal(row, null, `${key}: an address panel is in the query map too`);
      const folder = join(SLOT, outside(key) ? key : `(.)${key}`);
      const rel = (f: string) => relative(folder, join(dir, f)).replace(/\.tsx$/, '');
      // The shipped page's own module, run inside the panel (`staysInPanel`: a `notFound()` stays in the panel).
      const intercept = src(join(folder, 'page.tsx'));
      assert.ok(intercept.includes(`import Page from '${rel('page.tsx')}';`), `${key}: not the shipped page`);
      assert.match(intercept, /export default staysInPanel\(Page\);/, `${key}: the shipped page is not run inside its panel`);
      assert.ok(src(join(folder, 'layout.tsx')).includes(`<EventPanel at="${key}">`), `${key}: not framed as its own panel`);
      if (layoutRides(dir)) assert.ok(src(join(folder, 'layout.tsx')).includes(`import PageLayout from '${rel('layout.tsx')}'`), `${key}: its own layout is skipped`);
      assert.ok(existsSync(join(folder, 'loading.tsx')), `${key}: no loading file`);
      continue;
    }
    assert.ok(row, `${key}: no module in EVENT_PANEL_PAGES — the panel would draw nothing`);
    const parts = row?.[1] ?? '';
    assert.ok(parts.includes(`page: () => import('${spec(key)}/page')`), `${key}: the map imports another page`);
    assert.equal(parts.includes(`loading: () => import('${spec(key)}/loading')`), existsSync(join(dir, 'loading.tsx')), `${key}: its skeleton is skipped or invented`);
    assert.equal(parts.includes(`layout: () => import('${spec(key)}/layout')`), layoutRides(dir), `${key}: its own layout is skipped or a slot-joining one rides`);
  }
  // No intercept folder without an address row: each one is a route Vercel counts.
  const intercepts: string[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      const a = join(d, n);
      if (statSync(a).isDirectory()) walk(a);
      else if (n === 'page.tsx') intercepts.push(relative(SLOT, d));
    }
  };
  walk(SLOT);
  const allowed = new Set(['', '[...rest]', ...keys.filter(byAddress).map((k) => (outside(k) ? k : `(.)${k}`))]);
  for (const f of intercepts) assert.ok(allowed.has(f), `@panel/${f}: an intercept route with no address row (each costs a Vercel route)`);
  assert.ok(keys.filter(byAddress).length <= 6, 'more than a handful of intercept routes — open them by query');
});

test('3 · the pure helpers round-trip every query row', () => {
  const E = 'e0e0e0e0-0000-4000-8000-000000000001';
  for (const key of keys) {
    const fill = (k: string) => k.replace(/^\(\.\.\.\)/, '').replace(/\[(\w+)\]/g, (_m, n: string) => `${n}-1`);
    const path = outside(key) ? `/${fill(key)}` : `/dashboard/${E}/${fill(key)}`;
    const hit = eventPanelForPath(path, '?x=1', E);
    if (byAddress(key)) {
      assert.equal(hit, null, `${key}: an address panel was taken by the query doors`);
      continue;
    }
    assert.ok(hit, `${key}: a press on its address does not open it`);
    assert.equal(hit!.key, key);
    const href = eventPanelHref(`/dashboard/${E}/guests`, 'gview=list', hit!.value);
    const q = new URL(href, 'https://x.test').searchParams;
    assert.equal(q.get('gview'), 'list', 'the tab lost its own query');
    const back = readEventPanel(q.get('panel') ?? undefined, E);
    assert.equal(back?.key, key, `${key}: ?panel= does not read back as itself`);
    assert.equal(back?.params.eventId, E);
    for (const m of key.matchAll(/\[(\w+)\]/g)) assert.equal(back?.params[m[1] ?? ''], `${m[1]}-1`);
    assert.deepEqual(back?.search, { x: '1' }, `${key}: the page's own search is lost`);
  }
  // The tabs and other pages are never taken.
  for (const p of ['', '/guests', '/vendors', '/launch', '/memories', '/guests/new', '/orders/new/x']) assert.equal(eventPanelForPath(`/dashboard/${E}${p}`, '', E), null, p);
  assert.equal(eventPanelForPath('/dashboard/another/guests/invite', '', E), null, 'another event');
});

test('4 · the frame is the shared one: Sheet or RiseRoute, ✕ back to the tab, the tab’s look kept', () => {
  const frame = src(join(web, 'app/_components/panels/panel-frame.tsx'));
  assert.match(frame, /<RiseRoute key=\{round\} title=\{title\} data=\{data\} onLeave=\{query \? home : undefined\} standsFirst>\s*<div className=\{column\} data-panel-body="">[\s\S]{0,200}<Suspense fallback=\{null\}>\{children\}<\/Suspense>\s*<\/div>/);
  assert.match(frame, /<SheetRoute key=\{round\} title=\{title\} data=\{data\} home=\{home\}>/);
  // A frame that has LEFT opens again for the next address that names a panel (Back from Contracts to Documents), and
  // never for the tab's own address on the way out (`opensAgain`, lib/a-panel-keeps-the-tabs-place.test.ts).
  assert.match(frame, /if \(!left\.current\) return;[\s\S]{0,600}if \(!opensAgain\([^\n]*\)\) return;\s*left\.current = false;\s*setRound\(\(n\) => n \+ 1\);/);
  assert.match(frame, /const home = \(\): boolean => \{\s*left\.current = true;/);
  // ✕ on a panel loaded on its own goes to the tab — decided at close, from the address as it then is.
  assert.match(frame, /if \(!here\.searchParams\.has\(query\) \|\| panelOpenedHere\(here\.pathname \+ here\.search\)\) return false;\s*here\.searchParams\.delete\(query\);\s*router\.replace\(here\.pathname \+ here\.search \+ here\.hash, \{ scroll: false \}\);/);
  assert.match(frame, /<Sheet\s+open=\{open\}\s+onClose=\{close\}\s+labelledById=\{id\}\s+named\s+head=\{[\s\S]*?\s+wide\s+backCloses=\{false\}\s*>/);
  assert.match(frame, /setOpen\(false\);\s*window\.setTimeout\(\(\) => home\(\) \|\| router\.back\(\), RISE_CLOSE_MS\);/);
  assert.match(frame, /document\.documentElement\.setAttribute\(PANEL_OVER_ATTR, byQuery \? window\.location\.pathname : ''\);/);
  const panel = src(join(EVENT, '_components/event-panel.tsx'));
  const column = /const EVENT_PAGE_COLUMN = '([^']+)';/.exec(panel)?.[1];
  assert.ok(column && src(join(EVENT, 'layout.tsx')).includes(`<div className="${column}">`), 'a risen page lost the event layout’s page column');
  const route = src(join(web, 'app/_components/rise/rise-route.tsx'));
  assert.match(route, /if \(onLeave\?\.\(\)\) return;/);
  // A late router commit can wipe the risen screen's mark (the check-in desk at 1440): ✕ still lands — by path AND search.
  assert.match(route, /const here = window\.location\.pathname \+ window\.location\.search;\s*window\.addEventListener\('popstate', \(\) => window\.location\.pathname \+ window\.location\.search === here && router\.back\(\), \{ once: true \}\);/);
  for (const k of keys) assert.ok(EVENT_PANELS[k].title.trim().length > 0, `${k}: no title`);
});

test('5 · every page left as it is is named with its reason', () => {
  for (const [k, why] of Object.entries(EVENT_PANELS_LEFT_AS_THEY_ARE)) {
    assert.ok(!(k in EVENT_PANELS), `${k}: both a panel and left as it is`);
    assert.ok(why.length > 40, `${k}: no reason given`);
  }
});

test('from a page that keeps its own address, a link goes to the page itself — its intercept would swallow the panel', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const at = (rel: string) => onAddressPanel(`/dashboard/${id}/${rel}`, id);
  for (const rel of ['schedule', 'sponsors', 'story', 'vendors/categories', 'vendors/abc/workspace']) assert.equal(at(rel), true, rel);
  for (const rel of ['vendors', 'guests', 'budget', 'vendors/abc/review', '']) assert.equal(at(rel), false, rel);
  const listen = readFileSync(join(__dirname, '../_components/event-panel-listen.ts'), 'utf8');
  assert.match(listen, /if \(onAddressPanel\(here\.pathname, eventId\)\) return null;/);
});
