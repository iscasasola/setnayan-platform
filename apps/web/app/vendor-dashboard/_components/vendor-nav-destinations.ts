'use client';

/**
 * vendor-nav-destinations.ts — THE five, once.
 *
 * ─── 🔴 THIS FILE IS CLIENT-ONLY, AND THAT IS NOT A STYLE CHOICE ──────────
 * It calls `navIconComponent`, which lives in a `'use client'` module and
 * returns a React COMPONENT. Calling a client module's function from a server
 * component throws — and between 2026-08-14 and 2026-08-15 that is exactly
 * what happened: `layout.tsx` is a server component, it called
 * `resolveVendorDestinations`, the registry always serves a slot for
 * `vendor.sidebar.overview`, so the icon branch ran on EVERY request and every
 * one of a supplier's 63 screens answered with the "Something on our end
 * didn't work" page. Nothing was wrong with the menu; the resolution was
 * simply happening on the wrong side of the boundary.
 *
 * 🔑 THE TWO SIBLING RAILS ALREADY HAD THIS RIGHT. `admin-rail-context.tsx`
 * and `event-rail-context.tsx` are handed the SERIALIZABLE `navSlots` map and
 * resolve their own icons; only this one resolved on the server, and the sole
 * instance of a pattern is a tell. Whoever calls `resolveVendorDestinations`
 * must be a client component — `vendor-rail-context.tsx` is, and
 * `vendor-nav-boundary.test.ts` fails if a server one starts calling it again.
 *
 * One Shell slice 2 (2026-08-14). The shop's own menu now renders in the shared
 * front-door rail (`vendor-rail-context.tsx`) instead of the retiring
 * `<SidebarShell>` rail (`vendor-sidebar.tsx`). Both read this file, so the
 * conversion cannot quietly change what the menu IS.
 *
 * ─── WHY A THIRD FILE AND NOT A COPY ─────────────────────────────────────
 * `vendor-sidebar.tsx` already carried the five TWICE — once as
 * `VENDOR_NAV_GROUPS` and once as `VENDOR_SIDEBAR_TREE` — and the second
 * array's own comment is a promise that "the two stay in sync by covering the
 * same route set." A promise is not a mechanism. Adding a third hand-typed
 * copy for the rail is how the keys drift, and the keys are load-bearing in
 * four separate places at once (below).
 *
 * ─── THE KEYS ARE THE CONTRACT — DO NOT RENAME ONE ───────────────────────
 * `overview · shop · customers · performance · on-the-day` are read by:
 *   1. the role filter, which gates staff BY ITEM KEY
 *      (`VENDOR_SCOPED_NAV_ITEM_KEYS` — an agent sees overview + customers);
 *   2. the admin nav registry, whose slots are literally `vendor.sidebar.<key>`;
 *   3. the per-section localStorage open-state, `setnayan.nav.section.<key>`;
 *   4. the badge map, which lands both live counts on `customers`.
 * Rename one and all four fail — three of them silently.
 *
 * ─── THE FIVE ARE OWNER-LOCKED ───────────────────────────────────────────
 * Owner, 2026-07-12: *"overview, my shop, my customers, my performance, BEO
 * are all 1-page each with the different features integrated on that page."*
 * Every former sub-surface lives as a TAB inside its hub and the old routes
 * redirect in with their params preserved. Do NOT re-add children here —
 * extend the hub's own tab strip instead.
 *
 * ─── RE-CUT 2026-08-26 — LABELS AND ORDER ONLY, NEVER THE KEYS ───────────
 * Owner, after the admin console was re-cut the same way: *"we also want to
 * rearrange the vendor dashboard to be easy to manage for the vendors. where
 * they have customers, responses to requests, setting up their shop, setting
 * up their services, performance analysis"* — then, on the drawing,
 * *"yes i agree."*
 *
 * TWO THINGS MOVED AND NOTHING WAS ADDED:
 *   · `overview` is labelled **Today**. It is the room a shop owner opens in
 *     the morning to see who is waiting on them; "Overview" named the layout,
 *     not the job. Same rename the admin console took on 2026-08-26.
 *   · **My Customers now sits ahead of My Shop.** Setting up a shop is what
 *     you do once; people are what you do every day, so the daily job is
 *     nearer the top. Order is a display concern only — nothing reads it.
 *   · `on-the-day` drops the "(BEO)" parenthetical from the MENU. It is hotel
 *     and catering jargon and a florist does not use it; the room's own
 *     heading still may.
 *
 * ─── RE-CUT 2026-10-01 — FOUR WORDS, THE PHONE'S FOUR ────────────────────
 * Owner-APPROVED (DECISION_LOG "THE SUPPLIER PHONE APP — APPROVED, WITH THE
 * THREE RECOMMENDED ANSWERS"): the bar is **Today · Customers · Shop · More**,
 * and the rail uses the same four words in the same order (the
 * phone-menu-matches-sidebar rule). `performance` (Insights) and `on-the-day`
 * (Event Hub) left the menu for More, with Messages; their registry slots
 * still name their rows there. `overview · customers · shop` kept their keys —
 * the staff filter, the registry and the badge map read them. `more` is new.
 *
 * 🔑 THE KEYS DID NOT MOVE, and that is the whole reason this is safe: the
 * staff role filter, the admin's rename registry (`vendor.sidebar.<key>`),
 * the per-section localStorage and the badge map all key off them, and three
 * of those four fail SILENTLY. A label is a string; a key is a contract.
 * `vendor-rail-context.test.ts` pins the pair.
 *
 * ─── RE-CUT 2026-10-21 — TODAY · CUSTOMERS · SHOP · HUB, NO MORE ─────────
 * Owner, verbatim, to the supplier-dashboard audit
 * (`shots-2026-10-21/supplier-dash-audit/AUDIT.md`): *"Yes to all"*. This
 * SUPERSEDES the 2026-10-01 answer 1 (bar ends in More) and the 2026-10-08
 * answer 1 (More = Event Hub · Settings · More tools): every row More held has
 * a home now — Messages the envelope, How it is going a Shop segment, More
 * tools and Settings under the profile picture — so the fourth slot is the
 * room More was hiding, the **Event Hub**, under the word the couple's own
 * fourth tab uses (**Hub**, #6725). `on-the-day` takes its old key back (its
 * registry slot `vendor.sidebar.on-the-day` never left); `more` is gone.
 * `vendor-bar-is-four.test.ts` holds the four, on the bar and here.
 *
 * ─── THE ONE BUILD, 8 Nov 2026 — TODAY · CLIENTS · SHOP · PORTFOLIO ──────
 * Owner (BARS LOCKED 7 Nov, *"remove hub"*; v110 items 1–2): the Hub leaves the
 * bar and the rail (the room stays — a picked client's Hub page, Today's next
 * event and "Events you run" open it, and it lights Clients); "Customers" is
 * called **Clients** (key `customers` kept); **Portfolio** is the new fourth row
 * (`/vendor-dashboard/collections`, owner/admin only, like Shop). A teammate gets
 * Today · Clients every day. SUPERSEDES the 2026-10-21 re-cut above.
 * 🔒 supplier-bar-is-today-clients-shop-portfolio.test.ts
 *
 * ─── FIVE TABS, 1 Dec 2026 — TODAY · CLIENTS · SERVICE CARDS · SHOP · PORTFOLIO ──────────────────────────────────
 * Owner, on the five-tab drawing (corpus `prototypes/supplier_five_tabs_2026-12-01`, brief
 * `SUPPLIER_DASHBOARD_SIMPLER_BRIEF_2026-12-01.md` § 4.4 · § 5 · § 11): *"yes to all"*. **Service cards** is a tab of
 * its own (`services`, `/vendor-dashboard/services` — the list of cards + Add, everything else behind its ⚙), between
 * Clients and Shop; the daily jobs sit nearest the thumb. Today wears **ListChecks** — it is a list of things to
 * finish, not the shop (the storefront is Shop's). Service cards goes where Shop goes (owner/admin, Shop Manager,
 * Marketing — `lib/vendor-role.ts`). The rail's Plan row left (Plan is Shop's Plan tile). SUPERSEDES THE ONE BUILD's
 * four. 🔒 supplier-bar-is-today-clients-shop-portfolio.test.ts (it now holds the five).
 */

import { Images, ListChecks, ShoppingBag, Tag, Users } from 'lucide-react';
import { navIconComponent } from '@/app/_components/nav/nav-icon-component';
import type { NavGroup, NavItem, NavBadge } from '@/app/_components/nav/types';
import type { NavSlotLite } from '@/lib/nav-registry-types';
import type { VendorTeamRole } from '@/lib/vendor-team';
import type { VendorDuty } from '@/lib/vendor-duties';
import { filterVendorNavGroups } from '@/lib/vendor-role';
import { vendorCustomersBadge } from '@/lib/nav-badges';
import type { RailMatchRow } from '@/app/_components/frontdoor/rail-active';

/**
 * The five destinations, in the owner's own order.
 *
 * 🪤 `matchPrefix: '__overview-exact__'` IS NOT A TYPO AND IS NOT DEAD DATA.
 * The shipped matcher is `pathname === href || pathname.startsWith(prefix +
 * '/')`, and EVERY vendor route begins with `/vendor-dashboard/`. Left to
 * default, Overview's prefix branch matches all 63 screens and the row is
 * perpetually lit — a rail that says you are on the Overview while you read
 * your Customers. The sentinel is a string no pathname can ever start with, so
 * the prefix branch is dead and only the exact equality survives.
 * Same trick as the couple's Home and the admin Overview.
 */
export const VENDOR_DESTINATIONS: readonly NavItem[] = [
  {
    key: 'overview',
    label: 'Today',
    href: '/vendor-dashboard',
    // ☑ A LIST TO FINISH (five tabs, owner 1 Dec 2026): Today is "nothing else but a full list of the things they need
    // to accomplish". Supersedes the 2026-10-24 storefront (`Store`) — the shop's face is the Shop tab's now. Registry
    // slot `vendor.sidebar.overview` says `ListChecks` too, and the registry wins — change both or neither.
    icon: ListChecks,
    matchPrefix: '__overview-exact__',
  },
  {
    key: 'customers',
    label: 'Clients',
    href: '/vendor-dashboard/customers',
    icon: Users,
    matchPrefix: '/vendor-dashboard/customers',
  },
  {
    // 🏷 SERVICE CARDS (five tabs, owner 1 Dec 2026): the shop's cards + Add; bundles, makers, categories and tools
    // behind its ⚙. Owner/admin, Shop Manager and Marketing — where Shop goes.
    key: 'services',
    label: 'Service cards',
    href: '/vendor-dashboard/services',
    icon: Tag,
    matchPrefix: '/vendor-dashboard/services',
  },
  {
    key: 'shop',
    label: 'Shop',
    href: '/vendor-dashboard/shop',
    icon: ShoppingBag,
    matchPrefix: '/vendor-dashboard/shop',
  },
  {
    // 🖼 PORTFOLIO (THE ONE BUILD, 8 Nov 2026): every photo and video the shop shows. Owner/admin only, like Shop.
    key: 'portfolio',
    label: 'Portfolio',
    href: '/vendor-dashboard/collections',
    icon: Images,
    matchPrefix: '/vendor-dashboard/collections',
  },
] as const;

/**
 * Rooms OUTSIDE `/vendor-dashboard/shop` that are Shop SEGMENTS, so they light
 * Shop — on the phone bar (`vendor-bottom-nav.tsx` spreads this into Shop's
 * `activeMatch`) and on the rail (`vendorRailCandidates`). ONE list for both.
 *
 *   · Page = Your page, and the two screens it opens (Your details · Your
 *     collections) — `shop-segments.tsx`. ⚠ The phone lit Shop here since
 *     2026-10-14 and the RAIL LIT NOTHING (its Shop row matched `/shop` only);
 *     `how-it-is-going-is-a-shop-segment.test.ts` found it on its first run.
 *   · How it is going = `/performance` (owner "Yes to all", 2026-10-21, item 2
 *     — DECISION_LOG 2026-10-08 answer 1 "Insights → Shop"); `/demand` is its
 *     redirect stub. They lit More until today, so a supplier who tapped the
 *     Shop segment landed on a page whose bar said More.
 *
 *   · Plan = `/subscription` (five tabs, owner 1 Dec 2026): the rail's own Plan row left — Plan is the Shop's Plan
 *     tile now — so the Plan hub lights Shop, on the rail as it already did on the bar.
 */
export const VENDOR_SHOP_EXTRA_MATCH: readonly string[] = [
  '/vendor-dashboard/website',
  '/vendor-dashboard/profile',
  '/vendor-dashboard/performance',
  '/vendor-dashboard/demand',
  '/vendor-dashboard/subscription',
];

/** Rooms outside `/customers` that light Clients: the Event Hub (it lives under a picked client — THE ONE BUILD) and
 *  the old Events address that forwards to it. ONE list for the bar's `activeMatch` and the rail. */
export const VENDOR_CLIENTS_EXTRA_MATCH: readonly string[] = ['/vendor-dashboard/on-the-day', '/vendor-dashboard/events'];

/** Rooms outside `/services` that light Service cards: Bundles (its ⚙'s first row) and the per-card details editor. */
export const VENDOR_SERVICES_EXTRA_MATCH: readonly string[] = ['/vendor-dashboard/packages', '/vendor-dashboard/attributes'];

/** Rooms outside `/collections` that light Portfolio: the inspiration library it draws from. */
export const VENDOR_PORTFOLIO_EXTRA_MATCH: readonly string[] = ['/vendor-dashboard/moodboard-library'];

/**
 * 🧭 EVERY PAGE EACH TAB LIGHTS, besides its own (`matchPrefix`) — ONE list for the phone bar AND the rail (2 Dec 2026,
 * owner: *"when I went to tablet mode or desktop view, the sidebars did not update like how we updated the bottom
 * navigation bars"*). The bar kept a wider hand-typed copy (Messages, Bookings, Verify, Team, … lit their tab on the
 * phone and nothing on the rail); now `vendorBarItems` and `vendorRailCandidates` both read this.
 * 🔒 lib/every-rail-is-its-bar.test.ts
 */
export const VENDOR_TAB_CLAIMS: Readonly<Record<string, readonly string[]>> = {
  // Clients — the booking pipeline and everything about the people who book: messages · clients · bookings · calendar
  // · contracts · proposals · earnings · payday · payment-options, and the Event Hub room under a picked client.
  customers: [
    '/vendor-dashboard/messages',
    '/vendor-dashboard/clients',
    '/vendor-dashboard/bookings',
    '/vendor-dashboard/calendar',
    '/vendor-dashboard/contracts',
    '/vendor-dashboard/proposals',
    '/vendor-dashboard/earnings',
    '/vendor-dashboard/payday',
    '/vendor-dashboard/payment-options',
    ...VENDOR_CLIENTS_EXTRA_MATCH,
  ],
  services: [...VENDOR_SERVICES_EXTRA_MATCH],
  // Shop — the storefront and its rooms. ⚠ NOT /settings · /notifications · /help (2026-10-21): the account's rooms,
  // opened from the profile picture, light no tab.
  shop: [
    ...new Set([
      '/vendor-dashboard/verify',
      '/vendor-dashboard/theft-watch',
      '/vendor-dashboard/recommendations',
      '/vendor-dashboard/partnerships',
      '/vendor-dashboard/team',
      '/vendor-dashboard/branches',
      '/vendor-dashboard/subscription',
      '/vendor-dashboard/repertoire',
      '/vendor-dashboard/activities',
      '/vendor-dashboard/manpower',
      ...VENDOR_SHOP_EXTRA_MATCH,
    ]),
  ],
  portfolio: [...VENDOR_PORTFOLIO_EXTRA_MATCH],
};

/**
 * The registry slot ONE tab's word and icon come from — the bar's (`vendor.bottom-nav.<key>`, Today = `home`), read by
 * the rail too, so an admin's rename reaches both or neither. (The rail read `vendor.sidebar.<key>` until 2 Dec 2026:
 * two slots for one tab, and a rename of one changed half the menu.)
 */
export function vendorTabSlot(key: string): string {
  return `vendor.bottom-nav.${key === 'overview' || key === 'profile' ? 'home' : key}`;
}

/**
 * Every (key, href) the rail's ONE `activeRailKey` resolution weighs: the rows
 * themselves and the rooms that light a row they do not start with. Pure, so a test asks the rail's own list which row a URL lights instead
 * of rebuilding it (`how-it-is-going-is-a-shop-segment.test.ts`).
 *
 * An extra only joins when this person HAS that row (staff have no Shop and no
 * More), so a scoped teammate is never shown a lit row they lack.
 */
export function vendorRailCandidates(
  destinations: readonly NavItem[],
): RailMatchRow[] {
  return [
    ...destinations,
    ...destinations.flatMap((d) => (VENDOR_TAB_CLAIMS[d.key] ?? []).map((href) => ({ key: d.key, href }))),
  ];
}

/** The five wrapped as the single labelled group the old sidebar rendered. */
export function vendorNavGroups(): NavGroup[] {
  return [{ key: 'shell-business', label: 'Menu', items: [...VENDOR_DESTINATIONS] }];
}

/**
 * The rows THIS person should see, named as THIS deployment names them, with
 * whatever real counts are waiting for them.
 *
 * Order is deliberate and matches the shipped sidebar exactly:
 *   role filter → registry labels → badges.
 * The registry runs before the badges so an admin-renamed row keeps its count;
 * running it after would overwrite the badge with the plain slot item.
 */
export function resolveVendorDestinations({
  role,
  duty = null,
  navSlots,
  bookingsBadge = 0,
  threadsBadge = 0,
}: {
  role: VendorTeamRole | null;
  /** The person's supplier role (six roles, owner 19 Nov 2026). Null = the rank rule. */
  duty?: VendorDuty | null;
  navSlots?: Record<string, NavSlotLite>;
  /** Pending-inquiry count. Real layout data; 0 omits the badge. */
  bookingsBadge?: number;
  /** Unread-thread count. Real layout data; 0 omits the badge. */
  threadsBadge?: number;
}): NavItem[] {
  /*
    STAFF SCOPING IS BY ITEM KEY, and it is NOT ownership. `/vendor-dashboard`
    admits the shop's owner OR anyone on its team, so a row gated on "do you
    own this shop" would vanish for staff who can legitimately open the page.
    `filterVendorNavGroups` gates on the key against the scoped-keys set, which
    is the same rule the phone's bottom bar uses.
  */
  const scoped = filterVendorNavGroups(vendorNavGroups(), role, duty);
  const items = [...(scoped[0]?.items ?? [])];

  /*
    THE ADMIN'S RENAME, OR THE WORD IN THE CODE. The phone bar already reads
    these slots; if the rail hard-coded its own words a rename would apply on
    the phone and not on the laptop — two answers to one question, with no
    error to notice. A hidden slot drops the row, matching the shipped
    overlay; an absent registry is a no-op, so a failed read fails OPEN to the
    in-code words rather than to a blank menu.
  */
  const named = navSlots
    ? items.flatMap((item) => {
        const slot = navSlots[vendorTabSlot(item.key)];
        if (!slot) return [item];
        if (slot.isHidden) return [];
        return [{ ...item, label: slot.label, icon: navIconComponent(slot.icon) }];
      })
    : items;

  /*
    Both live counts land on My Customers — the hub that holds the booking
    pipeline AND the message threads under the 5-page IA. Built by the SHARED
    helper the phone bar calls, so the laptop and the phone can never disagree
    about the number. A zero or a failed read omits the badge; it is never
    fabricated and never shown as 0.
  */
  const badges: Record<string, NavBadge | undefined> = {
    customers: vendorCustomersBadge(bookingsBadge, threadsBadge),
  };
  return named.map((item) => {
    const badge = badges[item.key];
    return badge && badge.count > 0 ? { ...item, badge } : item;
  });
}
