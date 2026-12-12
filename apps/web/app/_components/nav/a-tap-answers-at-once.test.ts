/**
 * a-tap-answers-at-once.test.ts — A TAB ANSWERS THE FINGER AT ONCE, AND NO SLIDE WAITS FOR THE SERVER (owner 10 Dec 2026,
 * on his phone: *"pressing a button is not realtime. there is like a 1 second delay"* · *"on my phone there is an almost
 * 1 sec delay"* · *"facebook's buttons responds instantaneously"*).
 *
 * What it was (origin/main, read and measured in the labs): a bottom-bar tap was handled on `click` (finger lift), then
 * a View Transition held the OLD frame still until the new route committed, up to 600 ms (1.2 s for a bar-set change),
 * and only then did the pill move and the page slide. On a phone network the route almost never came in time: nothing
 * on screen moved for about a second.
 *
 * What holds now:
 *   1. The press lights its tab at once: the pill travels and the ink follows from the pointerdown (`going` in
 *      `BottomNavFlat`). Only the look: `aria-current` and the tap's meaning stay the address's.
 *   2. No tab's slide holds the frame longer than `SHAPE_BUDGET_MS` (≤ 100 ms): enough for the new page's SHAPE (its
 *      prefetched `loading.tsx`, its kept copy, a cached page) — never a wait for the server. Every View Transition
 *      starter in the app is named here, so a new one has to answer to this rule.
 *   3. A page that lands after the budget comes in from the tab's side (`noteTabArrival` → `tab-fwd` / `tab-back`):
 *      one arrival, never a frozen frame.
 *   4. Every tab's shape can be on screen without the server: no bar link opts out of prefetch, and every tab's page
 *      has a `loading.tsx` on its way down (its own, or its section's).
 *
 * 🛡 SABOTAGE (each seen RED, 10 Dec 2026, then restored): origin/main's `nav-slide-controller.tsx` · origin/main's
 * `bar-set-slide.tsx` · `SHAPE_BUDGET_MS = 600` · the pill back on `activeIndex` · `prefetch={false}` on the tab link ·
 * the `tab-fwd` entrance dropped from `takeEntrance`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { stripComments } from '@/lib/strip-comments';
import { SHAPE_BUDGET_MS, clearPush, noteTabArrival, takeEntrance } from '@/lib/page-arrival';
import type { BottomNavItem } from '@/app/_components/nav/types';
import { accountBarItems } from '@/lib/account-bar-items';
import { accountBarTabs } from '@/lib/account-bar';
import { customerBarItems } from '@/app/dashboard/[eventId]/_components/customer-nav-config';
import { vendorBarItems } from '@/app/vendor-dashboard/_components/vendor-bottom-nav';
import { ADMIN_BOTTOM_NAV_ITEMS } from '@/app/admin/_components/admin-bottom-nav';

(globalThis as unknown as { React: unknown }).React = React;

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const APP = join(WEB, 'app');
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

const nav = read('app/_components/nav/bottom-nav.tsx');
const controller = read('app/_components/nav/nav-slide-controller.tsx');
const barSet = read('app/_components/nav/bar-set-slide.tsx');

test('the press lights its tab at once — the look moves, the meaning stays', () => {
  assert.match(nav, /onPressStart=\{\(e\) => \{[\s\S]{0,500}setGoing\(i\);/, 'a press no longer lights its tab');
  assert.match(nav, /const litIndex = going \?\? activeIndex;/);
  assert.match(nav, /<TravelPill index=\{litIndex\}/, 'the pill waits for the address again');
  assert.match(nav, /aria-current=\{active \? 'page' : undefined\}/, 'the lit LOOK must not move the meaning');
  assert.ok((nav.match(/color: lit \? 'var\(--sn-dock-on-pill\)'/g) ?? []).length >= 2, 'the ink waits for the address again');
});

test('no slide holds the frame longer than the shape budget — never a wait for the server', () => {
  assert.ok(SHAPE_BUDGET_MS > 0 && SHAPE_BUDGET_MS <= 100, `SHAPE_BUDGET_MS is ${SHAPE_BUDGET_MS}`);
  const tab = controller.slice(controller.indexOf('function onClick(e: MouseEvent) {\n      if (e.defaultPrevented'), controller.indexOf('function onPicture('));
  assert.ok(tab.includes('startViewTransition'), 'the tab listener moved: point this guard at it');
  assert.match(tab, /\}, SHAPE_BUDGET_MS\);/, 'the tab slide is not bounded by the shape budget');
  assert.doesNotMatch(tab, /HOLD_MS|\bawait\b|fetch\(/, 'the tab slide waits on something else');
  assert.match(barSet, /Date\.now\(\) - t0 > SHAPE_BUDGET_MS/, 'the bar-set slide is not bounded by the shape budget');
  assert.doesNotMatch(barSet, /> 1200\b|\bawait\b/);

  // Every View Transition starter in the app answers to this guard.
  const starters: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) {
        if (name !== 'node_modules' && name !== 'dev' && !name.startsWith('.')) walk(p);
      } else if (/\.(ts|tsx)$/.test(name) && !/\.test\.|\.spec\./.test(name) && /\.startViewTransition!?\(/.test(readFileSync(p, 'utf8'))) {
        starters.push(relative(WEB, p));
      }
    }
  };
  for (const d of ['app', 'components', 'lib']) walk(join(WEB, d));
  assert.deepEqual(
    starters.sort(),
    ['app/_components/nav/bar-set-slide.tsx', 'app/_components/nav/nav-slide-controller.tsx'],
    'a new View Transition starter must be bounded by SHAPE_BUDGET_MS and named here',
  );
});

test('a page that lands after the budget comes in from the tab’s side', () => {
  const g = globalThis as unknown as { document?: unknown };
  const had = g.document;
  const dataset: Record<string, string> = {};
  g.document = { documentElement: { dataset } };
  try {
    clearPush();
    assert.equal(takeEntrance(), 'rise');
    noteTabArrival('fwd');
    assert.equal(takeEntrance(), 'tab-fwd');
    noteTabArrival('back');
    assert.equal(takeEntrance(), 'tab-back');
    dataset.snNavDir = 'fwd';
    assert.equal(takeEntrance(), 'slide', 'a slide in flight is the entrance');
    delete dataset.snNavDir;
    clearPush();
    assert.equal(takeEntrance(), 'rise');
  } finally {
    g.document = had;
  }
  const css = readFileSync(join(APP, 'globals.css'), 'utf8');
  assert.match(css, /\.sn-page-enter\[data-enter='tab-fwd'\] \{ animation-name: sn-tab-in-fwd; \}/);
  assert.match(css, /\.sn-page-enter\[data-enter='tab-back'\] \{ animation-name: sn-tab-in-back; \}/);
  assert.match(controller, /noteTabArrival\(dir\)/);
  assert.match(barSet, /noteTabArrival\(dir\)/);
});

/* ── every tab's shape can be on screen without the server ─────────────────────────────────────────────────────── */

/** The folders from `app/` down to the page an address renders (route groups included), or null. */
function routeChain(address: string): string[] | null {
  const segs = address.split(/[?#]/)[0]!.split('/').filter(Boolean);
  const kids = (dir: string) => readdirSync(dir).filter((n) => statSync(join(dir, n)).isDirectory() && !n.startsWith('@') && !n.startsWith('_'));
  const hasPage = (dir: string) => ['page.tsx', 'page.ts'].some((f) => existsSync(join(dir, f)));
  function walk(dir: string, i: number, chain: string[]): string[] | null {
    const groups = kids(dir).filter((n) => n.startsWith('('));
    if (i === segs.length) {
      if (hasPage(dir)) return chain;
      for (const gname of groups) {
        const hit = walk(join(dir, gname), i, [...chain, join(dir, gname)]);
        if (hit) return hit;
      }
      return null;
    }
    // Next's order: a static segment (here or inside a route group) before a dynamic one, before a catch-all.
    const s = segs[i]!;
    const step = (n: string, next: number) => walk(join(dir, n), next, [...chain, join(dir, n)]);
    for (const n of kids(dir)) {
      if (n === s) {
        const hit = step(n, i + 1);
        if (hit) return hit;
      }
    }
    for (const gname of groups) {
      const hit = walkStatic(join(dir, gname), i, [...chain, join(dir, gname)]);
      if (hit) return hit;
    }
    for (const n of kids(dir)) {
      if (/^\[[^.\]]+\]$/.test(n)) {
        const hit = step(n, i + 1);
        if (hit) return hit;
      }
    }
    for (const n of kids(dir)) {
      if (/^\[\[?\.\.\./.test(n)) {
        const hit = step(n, segs.length);
        if (hit) return hit;
      }
    }
    for (const gname of groups) {
      const hit = walk(join(dir, gname), i, [...chain, join(dir, gname)]);
      if (hit) return hit;
    }
    return null;
  }
  /** Inside a route group: only a STATIC match of this segment (its dynamic ones come after every static one). */
  function walkStatic(dir: string, i: number, chain: string[]): string[] | null {
    for (const n of kids(dir)) {
      if (n === segs[i]) {
        const hit = walk(join(dir, n), i + 1, [...chain, join(dir, n)]);
        if (hit) return hit;
      }
    }
    for (const gname of kids(dir).filter((n) => n.startsWith('('))) {
      const hit = walkStatic(join(dir, gname), i, [...chain, join(dir, gname)]);
      if (hit) return hit;
    }
    return null;
  }
  return walk(APP, 0, [APP]);
}

const EVENT_ID = 'S89E-TAPATONCE1';
function everyTab(): { bar: string; item: BottomNavItem }[] {
  const out: { bar: string; item: BottomNavItem }[] = [];
  for (const ctx of [
    { websiteEnabled: true, seatingEnabled: true },
    { websiteEnabled: true, seatingEnabled: true, phase: 'after' as const },
  ]) {
    for (const item of customerBarItems(EVENT_ID, ctx)) out.push({ bar: 'event', item });
  }
  for (const item of accountBarItems(accountBarTabs({ discoverOpen: true }), { hasShop: true })) out.push({ bar: 'account', item });
  for (const role of ['owner', 'agent', 'viewer'] as const) {
    for (const item of vendorBarItems({ role })) out.push({ bar: 'supplier', item });
  }
  for (const item of ADMIN_BOTTOM_NAV_ITEMS) out.push({ bar: 'admin', item });
  return out;
}

/** Tabs whose page draws no shape of its own while it loads, each with its reason. A new one fails the guard. */
const NO_SHAPE: Record<string, string> = {
  // The public front door (`app/(hub)/page.tsx`) has no boundary of its own: a tap on Discover holds the old page until
  // the server answers. Listed in the PR (10 Dec 2026) as a follow-up; a boundary there forces streaming on `/` too.
  '/?discover=1': 'app/(hub)/page.tsx has no loading.tsx',
};

test('every tab prefetches, and every tab’s page has a loading shape on its way down', () => {
  assert.doesNotMatch(nav, /\bprefetch=/, 'a bar link opts out of prefetch: its shape would wait for the server');
  const seen = new Set<string>();
  const report: string[] = [];
  const missing: string[] = [];
  for (const { bar, item } of everyTab()) {
    if (item.onSelect || !item.href || seen.has(item.href)) continue;
    seen.add(item.href);
    const chain = routeChain(item.href);
    assert.ok(chain, `${bar} · ${item.key}: ${item.href} renders no page`);
    const loading = [...chain].reverse().find((d) => existsSync(join(d, 'loading.tsx')));
    const page = chain[chain.length - 1]!;
    if (!loading) {
      if (!NO_SHAPE[item.href]) missing.push(`${bar} · ${item.key}: ${item.href}`);
      report.push(`${bar} · ${item.key} · ${item.href} → NO loading.tsx`);
      continue;
    }
    const src = readFileSync(join(loading, 'loading.tsx'), 'utf8');
    const draws = /return null;?\s*\}\}?\s*$/m.test(stripComments(src)) ? 'draws nothing' : 'draws';
    report.push(`${bar} · ${item.key} · ${item.href} → ${relative(WEB, join(loading, 'loading.tsx'))}${loading === page ? '' : ' (its section’s)'} · ${draws}`);
  }
  if (process.env.SHOW_SHAPES) console.log(report.join('\n'));
  assert.deepEqual(missing, [], 'a tab whose page has no loading shape waits for the server on every tap');
});
