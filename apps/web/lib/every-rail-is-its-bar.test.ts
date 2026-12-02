/**
 * every-rail-is-its-bar.test.ts — THE TABLET/DESKTOP RAIL IS THE PHONE BAR, on all three surfaces.
 *
 * Owner, 2 Dec 2026: *"when I went to tablet mode or desktop view, the sidebars did not update like how we updated the
 * bottom navigation bars."* The bars had been re-cut and approved (My Home: Home · People · Memories · Discover; the
 * event: Today · Guests · Suppliers · Memories · Hub; the supplier: Today · Clients · Service cards · Shop · Portfolio),
 * and each rail kept a list of its own — hand-typed rows, a second registry slot, a narrower "lights on" list.
 *
 * WHAT THIS HOLDS, per surface:
 *   · the rail draws the bar's OWN list (one source, read by both — no second hand-typed list);
 *   · same tabs, same order, same words, same icons, same badge number — with and without an admin's registry rename;
 *   · for every page any tab claims (and a few no tab claims), the rail lights the SAME tab the bar lights.
 * If you change a bar, the rail follows by construction; if you give a rail its own row, this fails.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { stripComments } from '@/lib/strip-comments';
import { bottomNavItemMatches } from '@/app/_components/nav/match-path';
import type { BottomNavItem } from '@/app/_components/nav/types';
import { activeRailKey } from '@/app/_components/frontdoor/rail-active';
import { RAIL_NAV_SLOT_KEYS } from '@/app/_components/frontdoor/rail-nav-slots';
import { AccountRailTabs } from '@/app/_components/frontdoor/account-rail-tabs';
import { accountBarItems, accountTabLabels, ACCOUNT_TAB_SLOTS } from '@/lib/account-bar-items';
import { accountBarTabs } from '@/lib/account-bar';
import { customerBarItems } from '@/app/dashboard/[eventId]/_components/customer-nav-config';
import { eventRailMatchRows } from '@/app/dashboard/[eventId]/_components/event-rail-match-rows';
import { vendorBarItems } from '@/app/vendor-dashboard/_components/vendor-bottom-nav';
import { resolveVendorDestinations, vendorRailCandidates } from '@/app/vendor-dashboard/_components/vendor-nav-destinations';
import { NAV_SLOT_DEFAULTS } from '@/lib/nav-registry-defaults';
import type { NavSlotLite } from '@/lib/nav-registry-types';

/* tsconfig's `"jsx": "preserve"` → classic runtime under tsx; set React before rendering. */
(globalThis as unknown as { React: unknown }).React = React;

const WEB = join(import.meta.dirname, '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

/** The tab the BAR lights: the first item its own matcher accepts (what `BottomNav` does). */
const barLit = (items: readonly BottomNavItem[], path: string) => items.find((i) => bottomNavItemMatches(path, i))?.key ?? null;
/** Every page any tab claims, plus a child page of each prefix claim and a few pages no tab claims. */
function probePaths(items: readonly BottomNavItem[], extra: string[]): string[] {
  const out = new Set<string>(extra);
  for (const it of items) {
    for (const p of it.activeMatchAlsoExact ?? []) out.add(p);
    for (const p of Array.isArray(it.activeMatch) ? it.activeMatch : [it.activeMatch]) {
      out.add(p);
      if (!it.activeMatchExact) out.add(`${p}/x1`);
    }
  }
  return [...out];
}

function slotsFromDefaults(): Record<string, NavSlotLite> {
  const map: Record<string, NavSlotLite> = {};
  for (const d of NAV_SLOT_DEFAULTS) {
    map[d.key] = {
      label: d.label,
      icon: { kind: d.iconKind, lucideName: d.lucideName ?? null, customRef: d.customRef ?? null } as NavSlotLite['icon'],
      isHidden: false,
    };
  }
  return map;
}
const rename = (slots: Record<string, NavSlotLite>, key: string, label: string, lucideName = 'Heart') => {
  slots[key] = { ...slots[key]!, label, icon: { ...slots[key]!.icon, kind: 'lucide', lucideName } as NavSlotLite['icon'] };
};

// ─── MY HOME ──────────────────────────────────────────────────────────────────────────────────────────────────────

test('My Home · the rail draws the account bar’s own list (no hand-typed rows)', () => {
  const shell = code('app/_components/frontdoor/front-door-shell.tsx');
  const rows = code('app/_components/frontdoor/account-rail-tabs.tsx');
  assert.match(shell, /<AccountRailTabsBySeg\b/, 'the signed-in rail no longer draws the bar’s rows');
  assert.match(rows, /accountBarItems\(accountBarTabs\(/, 'the rail no longer reads the bar’s list');
  assert.match(rows, /bottomNavItemMatches\(pathname, item\)/, 'the rail no longer lights by the bar’s rule');
  assert.doesNotMatch(shell, /PEOPLE_HOME|MEMORIES_HOME|data-home-door/, 'the rail grew its own People/Memories doors again');
  // The registry words: the bar and the rail read the same two slots.
  assert.deepEqual([...RAIL_NAV_SLOT_KEYS].sort(), Object.values(ACCOUNT_TAB_SLOTS).sort());
});

test('My Home · same tabs, order, words, icons, mark and lit tab — at every seg and page', () => {
  const tabs = accountBarTabs({ discoverOpen: true });
  for (const asking of [null, 0, 3]) {
    for (const seg of [null, 'people', 'memories']) {
      const labels = accountTabLabels({ 'customer.account.library': { label: 'Alaala' } });
      const bar = accountBarItems(tabs, { seg, asking, labels });
      for (const path of probePaths(bar, ['/dashboard/profile', '/features', '/admin'])) {
        const html = renderToStaticMarkup(createElement(AccountRailTabs, { seg, asking, pathname: path, labels }));
        // One row per `<a …>…</a>`: [whole, href, on, key, word, rest].
        const rows = [...html.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => {
          const attr = (n: string) => new RegExp(`${n}="([^"]*)"`).exec(m[1]!)?.[1] ?? '';
          return [m[0], attr('href'), attr('data-on'), attr('data-account-tab'), /fd-label-text">([^<]+)</.exec(m[2]!)?.[1] ?? '', m[2]!];
        });
        assert.deepEqual(rows.map((r) => r[3]), bar.map((i) => i.key), 'tabs or order differ');
        assert.deepEqual(rows.map((r) => r[1]!.replace(/&amp;/g, '&')), bar.map((i) => i.href), 'a door differs');
        assert.deepEqual(rows.map((r) => r[4]), bar.map((i) => i.label), 'a word differs');
        assert.deepEqual(
          rows.map((r) => /fd-ct[^>]*>([^<]+)</.exec(r[5]!)?.[1] ?? null),
          bar.map((i) => (i.badge && i.badge.count > 0 ? String(i.badge.count) : null)),
          'the People mark differs',
        );
        const lit = rows.filter((r) => r[2] === 'true').map((r) => r[3]);
        const barOn = bar.filter((i) => bottomNavItemMatches(path, i)).map((i) => i.key);
        assert.deepEqual(lit, barOn, `${path} ?seg=${seg}: the rail lights ${lit} where the bar lights ${barOn}`);
      }
    }
  }
  // The icons are the bar's: one glyph per row, the bar's glyph.
  const html = renderToStaticMarkup(createElement(AccountRailTabs, { seg: null, asking: null, pathname: '/dashboard', labels: {} }));
  const glyphs = [...html.matchAll(/class="lucide lucide-([a-z-]+)/g)].map((m) => m[1]);
  assert.equal(glyphs.length, tabs.length);
  for (const it of accountBarItems(tabs)) {
    const name = (it.icon as { displayName?: string }).displayName ?? '';
    assert.ok(glyphs.some((g) => g!.replace(/-/g, '') === name.toLowerCase()), `the ${it.key} row lost the bar’s ${name}`);
  }
});

// ─── THE EVENT ────────────────────────────────────────────────────────────────────────────────────────────────────

const EVENT_ID = 'S89E-RAILISBAR1';
const CTXS = [
  { websiteEnabled: true },
  { websiteEnabled: false, seatingEnabled: false },
  { websiteEnabled: true, phase: 'after' as const },
  { websiteEnabled: true, storeShell: true },
];

test('The event · the rail draws the bar’s own items, by the bar’s slots', () => {
  const rail = code('app/dashboard/[eventId]/_components/event-rail-context.tsx');
  assert.match(rail, /customerBarItems\(eventId,/, 'the rail no longer draws the bar’s items');
  assert.doesNotMatch(rail, /buildCustomerNavGroups|applyRegistry|customer\.sidebar\./, 'the rail grew a second list or slot');
  const bar = code('app/dashboard/[eventId]/_components/customer-bottom-nav.tsx');
  assert.match(bar, /customerBarItems\(eventId,/, 'the bar no longer reads the shared list');
  assert.match(code('app/dashboard/[eventId]/_components/event-rail-match-rows.ts'), /barItemsAsRailRows\(\s*customerBarItems\(/);
});

test('The event · an admin’s rename and a hidden tab reach the bar and the rail alike', () => {
  const slots = slotsFromDefaults();
  rename(slots, 'customer.bottom-nav.guests', 'Bisita');
  slots['customer.bottom-nav.memories'] = { ...slots['customer.bottom-nav.memories']!, isHidden: true };
  const items = customerBarItems(EVENT_ID, { websiteEnabled: true, navSlots: slots, guestCount: 35 });
  assert.equal(items.find((i) => i.key === 'guests')?.label, 'Bisita');
  assert.equal(items.find((i) => i.key === 'guests')?.badge?.count, 35);
  assert.ok(!items.some((i) => i.key === 'memories'));
  const rows = eventRailMatchRows({ eventId: EVENT_ID, websiteEnabled: true, navSlots: slots });
  assert.ok(!rows.some((r) => r.key === 'memories'), 'a hidden tab still lights on the rail');
});

test('The event · for every page a tab claims, the rail lights the tab the bar lights', () => {
  for (const ctx of CTXS) {
    const items = customerBarItems(EVENT_ID, { ...ctx, studioRows: [] });
    const rows = eventRailMatchRows({ eventId: EVENT_ID, ...ctx, studioRows: [] });
    const base = `/dashboard/${EVENT_ID}`;
    for (const path of probePaths(items, [`${base}/details`, `${base}/settings`, '/dashboard'])) {
      assert.equal(activeRailKey(rows, path), barLit(items, path), `${JSON.stringify(ctx)} ${path}`);
    }
  }
});

// ─── THE SUPPLIER ─────────────────────────────────────────────────────────────────────────────────────────────────

const ROLES = [
  { role: 'owner' as const, duty: null },
  { role: 'agent' as const, duty: null },
  { role: 'viewer' as const, duty: null },
  { role: 'admin' as const, duty: 'marketing' as const },
  { role: 'admin' as const, duty: 'event_crew' as const },
  { role: 'admin' as const, duty: 'helper' as const },
];
const railKey = (k: string) => (k === 'profile' ? 'overview' : k);

test('The supplier · same tabs, order, words, icons and badge for every role — renamed or not', () => {
  const renamed = slotsFromDefaults();
  rename(renamed, 'vendor.bottom-nav.services', 'Mga serbisyo');
  rename(renamed, 'vendor.bottom-nav.home', 'Ngayon', 'Sun');
  for (const navSlots of [undefined, slotsFromDefaults(), renamed]) {
    for (const who of ROLES) {
      const bar = vendorBarItems({ ...who, navSlots, bookingsBadge: 2, threadsBadge: 3 });
      const rail = resolveVendorDestinations({ ...who, navSlots, bookingsBadge: 2, threadsBadge: 3 });
      const tag = `${who.role}/${who.duty} ${navSlots === renamed ? 'renamed' : navSlots ? 'defaults' : 'no registry'}`;
      assert.deepEqual(rail.map((r) => r.key), bar.map((b) => railKey(b.key)), `${tag}: tabs or order differ`);
      assert.deepEqual(rail.map((r) => r.label), bar.map((b) => b.label), `${tag}: a word differs`);
      assert.deepEqual(rail.map((r) => r.href), bar.map((b) => b.href), `${tag}: a door differs`);
      assert.deepEqual(rail.map((r) => r.icon), bar.map((b) => b.icon), `${tag}: an icon differs`);
      assert.deepEqual(rail.map((r) => r.badge?.count ?? null), bar.map((b) => b.badge?.count ?? null), `${tag}: a badge differs`);
    }
  }
  assert.equal(resolveVendorDestinations({ role: 'owner', navSlots: renamed }).find((d) => d.key === 'overview')?.label, 'Ngayon');
});

test('The supplier · for every page a tab claims, the rail lights the tab the bar lights', () => {
  for (const who of ROLES) {
    const bar = vendorBarItems(who);
    const rows = vendorRailCandidates(resolveVendorDestinations(who));
    for (const path of probePaths(bar, ['/vendor-dashboard/settings', '/vendor-dashboard/help', '/vendor-dashboard/notifications'])) {
      const b = barLit(bar, path);
      assert.equal(activeRailKey(rows, path), b === null ? null : railKey(b), `${who.role}/${who.duty} ${path}`);
    }
  }
  const src = code('app/vendor-dashboard/_components/vendor-bottom-nav.tsx');
  assert.match(src, /VENDOR_DESTINATIONS\.map\(/, 'the supplier bar typed its own list again');
  assert.doesNotMatch(src, /'\/vendor-dashboard\/[a-z-]+'/, 'the supplier bar typed a page of its own — add it to VENDOR_TAB_CLAIMS');
});
