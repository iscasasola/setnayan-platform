/**
 * account-bar-items.ts — THE ONE LIST of My Home's destinations (Home · People · Memories · Discover), read by the
 * phone bar (`app/dashboard/(launcher)/_components/account-bottom-nav.tsx`) AND the tablet/desktop rail
 * (`app/_components/frontdoor/front-door-shell.tsx`, `AccountRailTabs`). Moved here 2 Dec 2026 (owner: *"when I went
 * to tablet mode or desktop view, the sidebars did not update like how we updated the bottom navigation bars"*): the
 * rail drew its own hand-typed rows, so the bar changed and the rail did not. Same tabs, order, words, icons, badge
 * and lit tab now come from here, and `lib/every-rail-is-its-bar.test.ts` fails if the two ever part.
 *
 * Neutral module (no 'use client'): the client bar, the client rail and node tests all import it.
 */
import { House, Sparkles, Telescope, Users } from 'lucide-react';
import type { BottomNavItem } from '@/app/_components/nav/types';
import type { AccountBarTab } from '@/lib/account-bar';
import { HOME_HREF, MEMORIES_HOME, PEOPLE_HOME } from '@/lib/home-segments';
import { formatCount } from '@/lib/format-number';
import { DISCOVER_HREF } from '@/lib/discover-href';

/** The supplier bar's Today — the shop's first screen (`vendor-bottom-nav.tsx`), the Home tab's twin. */
const SHOP_TODAY_HREF = '/vendor-dashboard';

/**
 * 🏷 THE ADMIN'S RENAME (nav registry) for the two tabs that have a slot — the same slot on the bar and the rail, so a
 * rename reaches both or neither. Home and Discover have none (`customer.account.events` says "Events", the retired
 * name of the Home row, so it is deliberately not read here). The rail's `RAIL_SLOT` names these same keys.
 */
export const ACCOUNT_TAB_SLOTS: Readonly<Partial<Record<AccountBarTab, string>>> = {
  people: 'customer.account.people',
  memories: 'customer.account.library',
};

/** The tab words an admin renamed, from a registry map (or none): `{ people?, memories? }`. */
export function accountTabLabels(
  slots: Readonly<Record<string, { label: string } | undefined>> | null | undefined,
): Partial<Record<AccountBarTab, string>> {
  const out: Partial<Record<AccountBarTab, string>> = {};
  for (const [tab, slot] of Object.entries(ACCOUNT_TAB_SLOTS) as [AccountBarTab, string][]) {
    const label = slots?.[slot]?.label?.trim();
    if (label) out[tab] = label;
  }
  return out;
}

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
        // 🏠 On Home at `/dashboard` (any query) a re-tap stays: the top, never a reload of `?hub=1` (5 Dec 2026).
        firstScreenAnyQuery: true,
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
  {
    hasShop = false,
    seg = null,
    asking = null,
    labels = {},
  }: {
    hasShop?: boolean;
    seg?: string | null;
    asking?: number | null;
    /** The admin's renames (`accountTabLabels`) — a missing word keeps the code's. */
    labels?: Partial<Record<AccountBarTab, string>>;
  } = {},
): BottomNavItem[] {
  // 👆👆 THE ONE DOUBLE TAP (owner 13 Nov 2026): already on Home, a second quick tap opens your shop — the last-used
  // one, which `/vendor-dashboard` opens by the `sn_shop` cookie the account switcher's shop rows write — at Today's
  // last view (`tab-memory.ts`). No shop, no twin: the double tap is just the top.
  const on = barSeg(seg);
  return tabs.map((t) => {
    const named = tab(t, on, asking);
    const item = labels[t] ? { ...named, label: labels[t]! } : named;
    return t === 'home' && hasShop ? { ...item, twin: SHOP_TODAY_HREF } : item;
  });
}
