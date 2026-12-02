/**
 * rail-sub-rows.test.ts — THE RAIL'S ONE LEVEL MORE stays inside its tab (owner 2 Dec 2026, approved drawing
 * `prototypes/sidebar_rule_2026-12-02/`): *"the sidebar … navigate like how the bottom bar navigates, but also provides
 * additional menus as needed … easy to navigate, simple, and effective."*
 *
 * WHAT THIS HOLDS, for every surface, context and tab:
 *   · every row is a page its OWN tab already lights (on the bar's rule), so opening it keeps the same tab lit and the
 *     same list open — a row never jumps to another tab;
 *   · no row repeats the page its tab opens; keys are unique; at most RAIL_SUB_MAX rows; every icon resolves;
 *   · the list opens under the lit tab ONLY, and the row the page is on is the one lit.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { bottomNavItemMatches } from '@/app/_components/nav/match-path';
import { activeRailKey } from '@/app/_components/frontdoor/rail-active';
import { AccountRailTabs } from '@/app/_components/frontdoor/account-rail-tabs';
import { accountBarItems } from '@/lib/account-bar-items';
import { accountBarTabs } from '@/lib/account-bar';
import { customerBarItems } from '@/app/dashboard/[eventId]/_components/customer-nav-config';
import { eventRailMatchRows } from '@/app/dashboard/[eventId]/_components/event-rail-match-rows';
import { vendorBarItems } from '@/app/vendor-dashboard/_components/vendor-bottom-nav';
import { RAIL_SUB_MAX, RAIL_SUB_ICON_NAMES, litRailSubKey, type RailSubRow } from '@/lib/rail-sub-rows';
import { accountRailSubRows } from '@/lib/rail-sub-rows-account';
import { eventRailSubRows } from '@/lib/rail-sub-rows-event';
import { vendorRailSubRows } from '@/lib/rail-sub-rows-vendor';
import { ACCOUNT_SUB_ICONS } from '@/app/_components/frontdoor/rail-sub-icons-account';
import { EVENT_SUB_ICONS } from '@/app/dashboard/[eventId]/_components/event-rail-sub-icons';
import { VENDOR_SUB_ICONS } from '@/app/vendor-dashboard/_components/vendor-rail-sub-icons';
import type { RailSubIcons } from '@/app/_components/frontdoor/rail-sub-icons';

(globalThis as unknown as { React: unknown }).React = React;

const split = (href: string) => {
  const [path, q = ''] = href.split('#')[0]!.split('?');
  return { path: path!, params: new URLSearchParams(q) };
};

function shapeHolds(tag: string, tabHref: string | undefined, rows: readonly RailSubRow[], icons: RailSubIcons) {
  assert.ok(rows.length <= RAIL_SUB_MAX, `${tag}: ${rows.length} rows — more than ${RAIL_SUB_MAX}`);
  assert.equal(new Set(rows.map((r) => r.key)).size, rows.length, `${tag}: two rows share a key`);
  assert.equal(new Set(rows.map((r) => r.href)).size, rows.length, `${tag}: two rows open one page`);
  for (const r of rows) {
    assert.notEqual(r.href, tabHref, `${tag}: the ${r.key} row repeats the tab's own page`);
    assert.ok(icons[r.icon], `${tag}: the ${r.key} row's icon "${r.icon}" has no glyph in its surface's map`);
    assert.ok(r.label.trim().length > 0, `${tag}: the ${r.key} row has no word`);
  }
}

// ─── MY HOME ──────────────────────────────────────────────────────────────────────────────────────────────────────

const ACCOUNT_CTXS = [
  {},
  { showConnections: true, requestsWaiting: 3, hasShop: true },
  { showConnections: true, showDependents: true, requestsWaiting: 0 },
  { showConnections: true, showDependents: true, requestsWaiting: null, hasShop: true },
];

test('My Home · every row is a page its own tab lights, never the tab’s own page', () => {
  const tabs = accountBarTabs({ discoverOpen: true });
  for (const ctx of ACCOUNT_CTXS) {
    const sub = accountRailSubRows(ctx);
    for (const tab of tabs) {
      const rows = sub[tab as keyof typeof sub] ?? [];
      const tag = `${JSON.stringify(ctx)} ${tab}`;
      shapeHolds(tag, accountBarItems(tabs).find((i) => i.key === tab)?.href, rows, ACCOUNT_SUB_ICONS);
      for (const r of rows) {
        const { path, params } = split(r.href);
        const bar = accountBarItems(tabs, { seg: params.get('seg') });
        const lit = bar.filter((i) => bottomNavItemMatches(path, i)).map((i) => i.key);
        assert.deepEqual(lit, [tab], `${tag}: ${r.href} lights ${lit} on the bar, not ${tab}`);
      }
    }
  }
  // Requests shows only when someone waits (or the count could not be read), with the count.
  assert.ok(!accountRailSubRows({ showConnections: true, requestsWaiting: 0 }).people.some((r) => r.key === 'requests'));
  assert.equal(accountRailSubRows({ showConnections: true, requestsWaiting: 4 }).people.find((r) => r.key === 'requests')?.count, 4);
  assert.deepEqual(accountRailSubRows({ hasShop: false }).home, []);
});

test('My Home · the list opens under the lit tab only, and lights the row the page is on', () => {
  const sub = accountRailSubRows({ showConnections: true, requestsWaiting: 2, hasShop: true });
  const at = (seg: string | null, pathname = '/dashboard', extra = '') =>
    renderToStaticMarkup(
      createElement(AccountRailTabs, {
        seg,
        asking: 2,
        pathname,
        labels: {},
        subRows: sub,
        search: new URLSearchParams(`${seg ? `seg=${seg}` : ''}${extra}`),
      }),
    );
  const lists = (html: string) => [...html.matchAll(/data-rail-sub=""[^>]*aria-label="([^"]*)"/g)].length;
  const html = at('memories', '/dashboard', '&tab=albums');
  assert.equal(lists(html), 1, 'more than one list is open');
  assert.match(html, /data-on="true"[^>]*data-rail-sub-row="albums"|data-rail-sub-row="albums"[^>]*/);
  const on = [...html.matchAll(/<a [^>]*data-on="true"[^>]*data-rail-sub-row="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(on, ['albums'], 'the wrong row is lit');
  // People's own first view → no row lit (the tab row is).
  const p = at('people');
  assert.equal(lists(p), 1);
  assert.deepEqual([...p.matchAll(/<a [^>]*data-on="true"[^>]*data-rail-sub-row="([^"]+)"/g)].map((m) => m[1]), []);
  // Discover has no rows → no list.
  assert.equal(lists(at(null, '/explore')), 0);
});

// ─── AN EVENT ─────────────────────────────────────────────────────────────────────────────────────────────────────

const EVENT_ID = 'S89E-RAILSUB001';
const EVENT_CTXS = [
  { websiteEnabled: true, studioRows: [] },
  { websiteEnabled: true, seatingEnabled: false, studioRows: [] },
  { websiteEnabled: true, studioRows: [
    { key: 'mood-board', href: `/dashboard/${'S89E-RAILSUB001'}/add-ons/mood-board`, name: 'Mood Board' },
    { key: 'palogo', href: `/dashboard/${'S89E-RAILSUB001'}/monogram`, name: 'Logo Maker' },
  ] },
  { websiteEnabled: true, phase: 'after' as const, studioRows: [] },
];

test('An event · every row is a page its own tab lights, never the tab’s own page', () => {
  for (const ctx of EVENT_CTXS) {
    const studioRows = ctx.studioRows as never;
    const items = customerBarItems(EVENT_ID, { ...ctx, studioRows });
    const claims = eventRailMatchRows({ eventId: EVENT_ID, ...ctx, studioRows });
    const sub = eventRailSubRows(EVENT_ID, { seatingEnabled: ctx.seatingEnabled, studioRows, phase: ctx.phase });
    for (const key of Object.keys(sub)) {
      const rows = sub[key]!;
      const tag = `${JSON.stringify(ctx)} ${key}`;
      if (rows.length) assert.ok(items.some((i) => i.key === key), `${tag}: rows under a tab the bar does not have`);
      shapeHolds(tag, items.find((i) => i.key === key)?.href, rows, EVENT_SUB_ICONS);
      for (const r of rows) {
        const { path } = split(r.href);
        assert.equal(activeRailKey(claims, path), key, `${tag}: ${path} lights ${activeRailKey(claims, path)}, not ${key}`);
      }
    }
  }
  assert.ok(!eventRailSubRows(EVENT_ID, { seatingEnabled: false }).guests!.some((r) => r.key === 'seats'));
  assert.deepEqual(eventRailSubRows(EVENT_ID, {}).launch!.map((r) => r.key), ['eventhub']);
});

// ─── A SHOP ───────────────────────────────────────────────────────────────────────────────────────────────────────

test('A shop · every row is a page its own tab lights, never the tab’s own page', () => {
  const railKey = (k: string) => (k === 'profile' ? 'overview' : k);
  for (const role of ['owner', 'agent', 'viewer', 'admin'] as const) {
    const bar = vendorBarItems({ role });
    const sub = vendorRailSubRows({ role });
    for (const key of Object.keys(sub)) {
      const rows = sub[key]!;
      const tag = `${role} ${key}`;
      const tabItem = bar.find((b) => railKey(b.key) === key);
      if (!tabItem) continue; // the role has no such tab → the rows never draw
      shapeHolds(tag, tabItem.href, rows, VENDOR_SUB_ICONS);
      for (const r of rows) {
        const { path } = split(r.href);
        const lit = bar.find((b) => bottomNavItemMatches(path, b));
        assert.equal(lit ? railKey(lit.key) : null, key, `${tag}: ${path} lights ${lit?.key} on the bar, not ${key}`);
      }
    }
  }
  assert.ok(!vendorRailSubRows({ role: 'owner' }).shop!.some((r) => r.key === 'plan'), 'Plan came back (owner 1 Dec removed it)');
});

test('each surface has its own glyph map, and each surface loads only its own rows (Maker first-load ceiling)', () => {
  const read = (rel: string) => readFileSync(join(import.meta.dirname, '..', rel), 'utf8');
  for (const n of RAIL_SUB_ICON_NAMES) assert.ok(ACCOUNT_SUB_ICONS[n] || EVENT_SUB_ICONS[n] || VENDOR_SUB_ICONS[n], `${n} has no glyph on any surface`);
  assert.doesNotMatch(read('app/dashboard/[eventId]/_components/event-rail-context.tsx'), /rail-sub-icons-account|vendor-rail-sub-icons/, 'the event rail loads another surface’s glyphs');
  assert.doesNotMatch(read('app/_components/frontdoor/rail-sub-list.tsx'), /lib\/nav-icons/, 'the sub-list pulls the whole nav allowlist into the Maker again');
  assert.doesNotMatch(read('lib/rail-sub-rows.ts'), /^import (?!type)/m, 'the shared core imports a surface’s page lists again');
  const eventRail = read('app/dashboard/[eventId]/_components/event-rail-context.tsx');
  assert.doesNotMatch(eventRail, /from '@\/lib\/(rail-sub-rows-event|routes)'/, 'the event rail builds its rows on the client again — the route table rides into the Maker');
  assert.match(read('app/dashboard/[eventId]/layout.tsx'), /subRows=\{eventRailSubRows\(eventId, \{ seatingEnabled, studioRows, phase \}\)\}/);
});

// ─── WHICH ROW IS LIT ─────────────────────────────────────────────────────────────────────────────────────────────

test('litRailSubKey · the most specific row wins; the tab’s own page lights none', () => {
  const rows: RailSubRow[] = [
    { key: 'a', label: 'A', href: '/x/guests/invite', icon: 'Send' },
    { key: 'b', label: 'B', href: '/x/guests?view=seats', icon: 'LayoutGrid' },
    { key: 'c', label: 'C', href: '/dashboard?hub=1&seg=memories&tab=albums', icon: 'Images' },
  ];
  const q = (s: string) => new URLSearchParams(s);
  assert.equal(litRailSubKey(rows, '/x/guests/invite', q('')), 'a');
  assert.equal(litRailSubKey(rows, '/x/guests/invite/step-2', q('')), 'a');
  assert.equal(litRailSubKey(rows, '/x/guests/invited', q('')), null);
  assert.equal(litRailSubKey(rows, '/x/guests', q('view=seats')), 'b');
  assert.equal(litRailSubKey(rows, '/x/guests', q('')), null);
  assert.equal(litRailSubKey(rows, '/dashboard', q('seg=memories&tab=albums')), 'c', '`hub` never tells rows apart');
  assert.equal(litRailSubKey(rows, '/dashboard', q('seg=memories')), null);
  assert.equal(litRailSubKey(rows, '/x/guests', null), null);
});
