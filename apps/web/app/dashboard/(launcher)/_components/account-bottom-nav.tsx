'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { House, Sparkles, Telescope, Users } from 'lucide-react';
import { BottomDock, BottomNav } from '@/app/_components/nav/bottom-nav';
import type { BottomNavItem } from '@/app/_components/nav/types';
import type { AccountBarTab } from '@/lib/account-bar';
import type { ShellBoundary } from '@/app/_components/shell-boundary';
import { HOME_HREF, MEMORIES_HOME, PEOPLE_HOME } from '@/lib/home-segments';
import { formatCount } from '@/lib/format-number';
import { DISCOVER_HREF } from '@/lib/discover-href';

/** The supplier bar's Today — the shop's first screen (`vendor-bottom-nav.tsx`), the Home tab's twin. */
const SHOP_TODAY_HREF = '/vendor-dashboard';

/**
 * AccountBottomNav — the phone bar on the account-level screens (the Events
 * board, Memories, People and the other account spokes). Desktop keeps the rail.
 *
 * ── WHAT IT IS (owner "yes to all", 21 Oct 2026) ───────────────────────────────
 * The approved prototype `account_bottom_bar_2026-10-21.html`: Events · Discover
 * · Memories · People, plus Shop for an account that owns one. WHICH tabs is not
 * decided here — the layouts ask `accountBarTabs()` (lib/account-bar.ts) and
 * hand the answer in, so the server, this bar and the guard share one rule.
 * 🔁 Their ORDER was re-ruled 11 Nov 2026 (owner: *"Events - People - Shop -
 * Memories - Discover"*, DECISION_LOG "THE ACCOUNT BAR ORDER"); that order is
 * also `accountBarTabs()`'s, and the record below is written in it.
 *
 * ── WHAT IT REPLACES ───────────────────────────────────────────────────────────
 * `HomePillNav`, a hand-rolled floating glass pill (Home · Memories · ＋ · People
 * · Spaces). It was the one phone bar the 2026-09-25 "the phone's bottom bar is
 * anchored" ruling never reached, because it was not a <BottomNav> and so
 * <BottomDock> never wrapped it. It now IS the canonical bar, inside the dock,
 * exactly as the event, supplier and HQ bars are (lint-bottom-nav.mjs).
 *   · "Home" → "Events": same glyph, same door. Two Homes read as one place.
 *   · The raised ＋ knob is GONE (supersedes the 2026-07-29/30 "Create is the
 *     raised knob, dead-centre"). Create lives on the board it starts from.
 *   · "Spaces" → "Shop", and only for an owner. Admin is never a tab.
 *
 * ── EVERY TARGET IS AN EXISTING, RENDERED DOOR ─────────────────────────────────
 * `/dashboard?hub=1` · `/dashboard?seg=people` · `/dashboard?seg=memories` ·
 * `/?discover=1` (and `/vendor-dashboard` as Home's double tap). Home carries `?hub=1` for the reason the avatar sheet's
 * Home does: plain `/dashboard` re-fires the board's auto-jump for a couple with
 * one upcoming event, so "Events" would drop them back inside the wedding they
 * were leaving. The tab still LIGHTS on the board's path (matching ignores the
 * query).
 *
 * ── `data-account-bar` ─────────────────────────────────────────────────────────
 * The wrapper's marker is how the shared top bar knows it is on an account-level
 * screen and draws the mark AND the word "Setnayan" side by side there (owner
 * ruling 4, `front-door.css`) — CSS reading the page, so the shell's JavaScript,
 * which the Maker's at-ceiling first load carries, gains nothing.
 */

/*
 * 🏠 HOME · PEOPLE · MEMORIES · DISCOVER (owner 2 Dec 2026, "yes to all 10" answer 2 — DECISION_LOG 2026-12-02 "MY HOME
 * SIMPLER: YES TO ALL 10"; drawing `prototypes/my_home_simpler_2026-12-02/` frame 7). Home is one list ("Yours"), and
 * People and Memories are its two pages with their own lists, so they are tabs again — the same shape as the event and
 * supplier bars. It supersedes the 11 Nov two-tab Home · Discover ("HOME PAGE v3 APPROVED") and the 23 Nov "no bottom
 * bar because this is a unipage" (Unihome v5).
 *
 * 🔑 THREE TABS SHARE ONE PATH. People and Memories live at `/dashboard?seg=people|memories` — Home's own page, under the
 * same `(hub)` layout, so the bar and the rail never remount on the tap (DECISION_LOG 2026-11-17). The canonical bar
 * lights a tab by its PATH, so which of the three is lit is decided here from `?seg=`: the item for the page you are on
 * is the one that claims `/dashboard` exactly. Home also lights on the create flow; People on an alaga's page and a
 * group's room (`/dashboard/people/…`, `/dashboard/samahan/…`); Memories on Life-Flash; every old section address still
 * forwards (`/dashboard/people` · `/dashboard/library`).
 */
type BarSeg = 'people' | 'memories' | null;

/** Which page of Home `?seg=` names — People, Memories, or neither (Home itself). */
export function barSeg(seg: string | null | undefined): BarSeg {
  return seg === 'people' || seg === 'memories' ? seg : null;
}

function tab(key: AccountBarTab, seg: BarSeg, asking: number | null): BottomNavItem {
  const here = (k: AccountBarTab) => ((seg ?? 'home') === k ? ['/dashboard'] : []);
  switch (key) {
    case 'home':
      return {
        key: 'home',
        label: 'Home',
        href: HOME_HREF,
        icon: House,
        activeMatchAlsoExact: here('home'),
        activeMatch: ['/dashboard/create-event'],
      };
    case 'people':
      return {
        key: 'people',
        label: 'People',
        href: PEOPLE_HOME,
        icon: Users,
        activeMatchAlsoExact: here('people'),
        activeMatch: ['/dashboard/people', '/dashboard/samahan'],
        // 🙋 The people waiting on you ride the door while there are any (brief § 3.3; drawing frame 7, "People carries
        // the 'asking you' count only while above 0"). An unread count draws nothing here — People says so itself.
        ...(asking && asking > 0 ? { badge: { count: asking, tone: 'orange' as const, label: `${formatCount(asking)} asking you` } } : {}),
      };
    case 'memories':
      return {
        key: 'memories',
        label: 'Memories',
        href: MEMORIES_HOME,
        icon: Sparkles,
        activeMatchAlsoExact: here('memories'),
        activeMatch: ['/dashboard/library', '/dashboard/life-flash'],
      };
    case 'discover':
      return {
        key: 'discover',
        label: 'Discover',
        // 🧭 Discover's own door, not the bare `/` — a signed-in `/` opens Home now (23 Nov 2026, lib/discover-way-back.ts).
        href: DISCOVER_HREF,
        // The rail's glyph for the same door (owner 2026-09-21: Compass is Suppliers).
        icon: Telescope,
        activeMatch: '/',
        activeMatchExact: true,
        // The signed-in search's results page is Discover's answer — the widest
        // place, everything you may reach (lib/shell-search.ts) — so Discover is
        // lit there. Where Discover is not a tab (the store app), nothing is.
        activeMatchAlsoExact: ['/dashboard/search'],
      };
  }
}

/** The bar's items for a list of tabs — exported so the guard renders the real list. */
export function accountBarItems(
  tabs: readonly AccountBarTab[],
  { hasShop = false, seg = null, asking = null }: { hasShop?: boolean; seg?: string | null; asking?: number | null } = {},
): BottomNavItem[] {
  // 👆👆 THE ONE DOUBLE TAP (owner 13 Nov 2026): already on Home, a second quick tap opens your shop — the last-used
  // one, which `/vendor-dashboard` opens by the `sn_shop` cookie the account switcher's shop rows write — at Today's
  // last view (`tab-memory.ts`). No shop, no twin: the double tap is just the top.
  const on = barSeg(seg);
  return tabs.map((t) => {
    const item = tab(t, on, asking);
    return t === 'home' && hasShop ? { ...item, twin: SHOP_TODAY_HREF } : item;
  });
}

/*
 * 🔁 THE OTHER TAB KEEPS ITS LAST STATE (T5; owner 9 Nov 2026, DECISION_LOG row 44a4c660, widened 13 Nov to "any
 * menu"): from Discover, Home comes back to the section you left AND the place in it. That is the shared bar's job now,
 * the same for every tab on every bar (`app/_components/nav/tab-memory.ts`, wired in `BottomNav`) — the Home tab's last
 * address is `/dashboard?seg=…`. Re-tapping Home ON Home is the page's to answer (the top, `useTabReselect('home')`).
 */
export function AccountBottomNav({
  tabs,
  boundary,
  hasShop = false,
  asking = null,
}: {
  tabs: readonly AccountBarTab[];
  boundary?: ShellBoundary;
  hasShop?: boolean;
  /** People waiting on you (the layout's read) — People's mark. null = not read: no mark. */
  asking?: number | null;
}) {
  return (
    <div data-account-bar="">
      {/* 📱→🖥 The dock leaves at the shell's line — 701 on both account layouts (plan D5, 2026-11-13). */}
      <BottomDock boundary={boundary}>
        {/* `?seg=` is read on the client; until it is (a static render), the bar draws by path alone — Home lit. */}
        <Suspense fallback={<BottomNav items={accountBarItems(tabs, { hasShop, asking })} />}>
          <BarBySeg tabs={tabs} hasShop={hasShop} asking={asking} />
        </Suspense>
      </BottomDock>
    </div>
  );
}

function BarBySeg({ tabs, hasShop, asking }: { tabs: readonly AccountBarTab[]; hasShop: boolean; asking: number | null }) {
  const seg = useSearchParams()?.get('seg') ?? null;
  return <BottomNav items={accountBarItems(tabs, { hasShop, seg, asking })} />;
}
