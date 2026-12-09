/**
 * how-it-is-going-is-a-shop-segment.test.ts — owner "Yes to all", 2026-10-21,
 * item 2 of `shots-2026-10-21/supplier-dash-audit/AUDIT.md`.
 *
 * ── WHAT WAS WRONG ──────────────────────────────────────────────────────────
 * Shop's third segment, "How it is going", opened `/vendor-dashboard/performance`
 * — a page that drew NO Shop segments and lit the MORE tab (`/performance` sat in
 * `VENDOR_MORE_MATCH`, not in Shop's `activeMatch`). A supplier tapped Shop and
 * landed on a page whose bar said More, with no way back but the bar.
 *
 * ── THE PROPERTY ────────────────────────────────────────────────────────────
 *   1. EVERY Shop segment's address lights Shop and only Shop — on the phone bar
 *      (asked through the bar's OWN matcher, `bottomNavItemMatches`) and on the
 *      laptop rail (asked through the rail's OWN candidate list and resolver).
 *      Derived from `SHOP_SEGMENT_HREF`, so a fourth segment is covered the day
 *      it is added.
 *   2. Every page a segment opens draws the Shop switcher with ITS segment on,
 *      on every return path that renders the page. (How it is going is the Shop
 *      tab's own Analytics carousel since 11 Nov 2026, so it needs none.)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ONE_ANALYTICS_HREF, SHOP_SEGMENT_HREF, type ShopSegment } from '../shop/_components/shop-sections';
import { legacyRedirectTarget } from '@/lib/legacy-redirects';
import { bottomNavItemMatches } from '@/app/_components/nav/bottom-nav';
import { activeRailKey } from '@/app/_components/frontdoor/rail-active';
import { VENDOR_BOTTOM_NAV_ITEMS } from './vendor-bottom-nav';
import { resolveVendorDestinations, vendorRailCandidates, VENDOR_PORTFOLIO_EXTRA_MATCH, VENDOR_SHOP_EXTRA_MATCH } from './vendor-nav-destinations';
import { stripComments } from '@/lib/strip-comments';

const VD = join(import.meta.dirname, '..');
const pathOf = (href: string) => href.split('#')[0]!.split('?')[0]!;

/** Which bar tabs a URL lights, by the bar's own rule. */
const barLit = (path: string) => VENDOR_BOTTOM_NAV_ITEMS.filter((i) => bottomNavItemMatches(path, i)).map((i) => i.key);

/** Which rail row a URL lights, by the rail's own candidates and resolver. */
const railLit = (path: string) =>
  activeRailKey(vendorRailCandidates(resolveVendorDestinations({ role: 'admin' })), path);

/* 🖼 THE ONE BUILD (owner 7 Nov 2026): the photos are the PORTFOLIO tab now. Until the Shop lane drops its gallery
   segment, that segment's address (`/collections`) is Portfolio's — it lights Portfolio, and is held there instead. */
const PORTFOLIO_ROUTES = ['/vendor-dashboard/collections', ...VENDOR_PORTFOLIO_EXTRA_MATCH].map(pathOf);
const isPortfolio = (p: string) => PORTFOLIO_ROUTES.some((r) => p === r || p.startsWith(`${r}/`));
// Five tabs (owner 1 Dec 2026): the service cards are their own tab (`/vendor-dashboard/services`, builder A's) — they
// light that tab, not Shop, so they leave this Shop list.
const SEGMENT_ROUTES = [...new Set([...Object.values(SHOP_SEGMENT_HREF), ...VENDOR_SHOP_EXTRA_MATCH].map(pathOf))].filter(
  (p) => !isPortfolio(p) && p !== '/vendor-dashboard/services',
);

test('the Portfolio addresses light Portfolio, and only Portfolio, on the bar and the rail', () => {
  for (const path of PORTFOLIO_ROUTES) {
    assert.deepEqual(barLit(path), ['portfolio'], `${path} lights ${JSON.stringify(barLit(path))} on the bar`);
    assert.equal(railLit(path), 'portfolio', `${path} lights "${railLit(path)}" on the rail`);
  }
});

test('every Shop segment lights Shop, and only Shop, on the phone bar', () => {
  assert.ok(SEGMENT_ROUTES.includes('/vendor-dashboard/performance'), 'premise: How it is going is /performance');
  for (const path of SEGMENT_ROUTES) {
    assert.deepEqual(barLit(path), ['shop'], `${path} lights ${JSON.stringify(barLit(path))} on the bar — a Shop segment must light Shop`);
  }
});

test('every Shop segment lights Shop on the laptop rail', () => {
  for (const path of SEGMENT_ROUTES) {
    assert.equal(railLit(path), 'shop', `${path} lights "${railLit(path)}" on the rail — a Shop segment must light Shop`);
  }
});

/** The page file a segment address renders. */
function pageFor(path: string): string {
  return join(VD, path.replace(/^\/vendor-dashboard\/?/, ''), 'page.tsx');
}

/**
 * Where a segment's page draws its switcher — the page file, or the one screen it hands its whole body to (Details:
 * `profile/page.tsx` renders `<DetailsScreen>`, which draws the row; the dev lab draws the same screen).
 */
const SCREEN_FOR: Partial<Record<ShopSegment, string>> = {
  details: join(VD, 'profile', '_components', 'details-screen.tsx'),
};

/*
  THE ONE BUILD (C4, v113 — integration 8 Nov): two segment addresses are no longer Shop SUB-screens, so they carry no
  switcher back to Shop: `services` IS the Shop tab (`/vendor-dashboard/shop` — one scroll, cover + rows + ⚙, its ▾ row
  dropped; `shop/the-shop-sections-are-v13.test.ts` pins that), and `gallery` is the Portfolio TAB (its own bar tab and
  pinned row — the test above holds it lighting Portfolio). Every other segment is still a sub-screen and keeps it.
*/
/* 🎠 And since 11 Nov 2026 (owner: "Analytics should be the carousel"), `insights` is a SECTION of the Shop tab —
   `/vendor-dashboard/shop/business`, the one Analytics carousel — so it is not a sub-screen either. */
/* 📋🧰 And since 19 Nov 2026 (owner, "Yes, all three": the menu follows the page) `templates` and `tools` are SECTIONS of
   the Shop tab too — `/vendor-dashboard/shop#makers` and `#tools` — never sub-screens. */
const TABS_NOT_SUBSCREENS: readonly ShopSegment[] = ['services', 'gallery', 'insights', 'templates', 'tools'];

test('every page a Shop segment opens draws the Shop switcher with that segment on', () => {
  for (const [seg, href] of Object.entries(SHOP_SEGMENT_HREF) as [ShopSegment, string][]) {
    if (TABS_NOT_SUBSCREENS.includes(seg)) continue;
    const src = stripComments(readFileSync(SCREEN_FOR[seg] ?? pageFor(pathOf(href)), 'utf8'));
    const on = (src.match(new RegExp(`<ShopSegments\\s+on="${seg}"`, 'g')) ?? []).length;
    assert.ok(on >= 1, `${href} draws no <ShopSegments on="${seg}"> — the supplier lands with no way back to Shop`);
  }
});

test('How it is going is the Shop tab’s own Analytics carousel — the old page only redirects onto it', () => {
  // RE-AIMED (five tabs, 1 Dec 2026): the carousel is the Shop's Business screen, one tile in from the face.
  assert.equal(SHOP_SEGMENT_HREF.insights, '/vendor-dashboard/shop/business', 'How it is going no longer opens the carousel');
  const shop = stripComments(readFileSync(join(VD, 'shop', 'business', 'page.tsx'), 'utf8'));
  assert.match(shop, /<OneAnalyticsSection\b/, 'Shop › Business lost its Analytics section');
  // The old address is a row of the one redirect list since consolidation Phase 3 (8 Dec 2026), not a stub page.
  assert.equal(legacyRedirectTarget('/vendor-dashboard/performance'), ONE_ANALYTICS_HREF, 'the old address no longer lands on the carousel');
});
