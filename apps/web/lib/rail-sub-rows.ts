/**
 * 🧭 THE RAIL'S ONE LEVEL MORE — the rows a tablet/desktop sidebar opens under its OPEN tab (owner 2 Dec 2026,
 * approved: *"the sidebar to be capable enough to navigate like how the bottom bar navigates, but also provides
 * additional menus as needed … easy to navigate, simple, and effective"*; drawing
 * `prototypes/sidebar_rule_2026-12-02/index.html` in the specs corpus).
 *
 * The rule, held by `lib/every-rail-is-its-bar.test.ts`:
 *   1. The top rows are the phone bar's own tabs (`accountBarItems` · `customerBarItems` · `VENDOR_BOTTOM_NAV_ITEMS`).
 *   2. Under the OPEN tab only, at most six rows, one level. Every row is a page that tab already lights (its claims),
 *      so opening it keeps the same tab lit and the same list open.
 *   3. A row never repeats the page its tab opens, and never names another tab's page.
 *   4. The words and addresses are each page's own: the section lists the pages already draw (`people-views`,
 *      `library-views`, `customers/segments`, `shop-sections`) and `lib/routes.ts`. Nothing here is a second copy.
 *
 * PLAIN DATA ONLY (an icon NAME, resolved on the client by `getLucideIcon`) — these cross the server→client boundary.
 */
import { routes } from '@/lib/routes';
import { homeSegHref } from '@/lib/home-segments';
import { PEOPLE_VIEW_LABEL, availablePeopleViews, defaultPeopleView, peopleViewHref, type PeopleView } from '@/lib/people-views';
import { guestsViewHref } from '@/lib/guests-views';
import type { VendorDuty } from '@/lib/vendor-duties';
import type { VendorTeamRole } from '@/lib/vendor-team';
import type { EventStudioRow } from '@/lib/customer-menu';
import { CUSTOMER_SEGMENTS, CUSTOMER_SEGMENT_LABEL, customersSegmentHref } from '@/app/vendor-dashboard/customers/segments';
import { SHOP_SEGMENT_HREF, SHOP_SEGMENT_LABEL } from '@/app/vendor-dashboard/shop/_components/shop-sections';
import { LENSES, KEPT } from '@/app/dashboard/(account)/library/_data/library-views';

export type RailSubRow = {
  key: string;
  label: string;
  href: string;
  /** A lucide name from the nav allowlist (`lib/nav-icons.ts`). */
  icon: string;
  /** A count beside the word (People › Requests). Null = could not be read: the row stays, with no number. */
  count?: number | null;
};

/** At most this many rows under one tab — the owner's "no long dump of every page". */
export const RAIL_SUB_MAX = 6;

// ── My Home ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export type AccountSubCtx = {
  /** `peopleConnectionsEnabled()` — Requests and Connected live on it. */
  showConnections?: boolean;
  /** The dependents flag AND the privacy control — Loved ones lives on it. */
  showDependents?: boolean;
  /** How many wait on my answer. 0 → no Requests row; null → the row stays without a number. */
  requestsWaiting?: number | null;
  /** The person runs a shop — Home's Shop section. */
  hasShop?: boolean;
};

const PEOPLE_VIEW_ICON: Readonly<Record<PeopleView, string>> = {
  requests: 'Inbox',
  connected: 'UsersRound',
  following: 'UserCheck',
  followers: 'Users',
  alaga: 'Heart',
  samahan: 'Handshake',
};
const LENS_ICON: Readonly<Record<string, string>> = {
  owned: 'Camera',
  attended: 'CalendarCheck',
  with_me: 'AtSign',
  albums: 'Images',
  vendors: 'Heart',
};
/** Memories' rows: the lenses and the kept shelves that are not another tab's word (People) or the tab's own page (Recent). */
const MEMORIES_ROWS: readonly string[] = ['owned', 'attended', 'with_me', 'albums', 'vendors'];

export type AccountSubTab = 'home' | 'people' | 'memories' | 'discover';

export function accountRailSubRows(ctx: AccountSubCtx = {}): Record<AccountSubTab, RailSubRow[]> {
  const gates = { showConnections: !!ctx.showConnections, showDependents: !!ctx.showDependents };
  const waiting = ctx.requestsWaiting === undefined ? null : ctx.requestsWaiting;
  const first = defaultPeopleView(gates);
  const people = availablePeopleViews(gates)
    .filter((v) => v !== first && (v !== 'requests' || waiting !== 0))
    .map<RailSubRow>((v) => ({
      key: v,
      label: PEOPLE_VIEW_LABEL[v],
      href: peopleViewHref(v, gates),
      icon: PEOPLE_VIEW_ICON[v],
      ...(v === 'requests' ? { count: waiting } : {}),
    }));
  const words = new Map<string, string>([...LENSES, ...KEPT].map((l) => [l.key, l.label]));
  const memories = MEMORIES_ROWS.filter((k) => words.has(k)).map<RailSubRow>((k) => ({
    key: k,
    label: words.get(k)!,
    href: `${homeSegHref('memories')}&tab=${k}`,
    icon: LENS_ICON[k] ?? 'Images',
  }));
  return {
    // Home opens Events; its other section is the shop, for a person who runs one.
    home: ctx.hasShop ? [{ key: 'shop', label: 'Shop', href: homeSegHref('shop'), icon: 'Store' }] : [],
    people: people.slice(0, RAIL_SUB_MAX),
    memories: memories.slice(0, RAIL_SUB_MAX),
    // Discover is one page; its chips choose inside it.
    discover: [],
  };
}

// ── An event ────────────────────────────────────────────────────────────────────────────────────────────────────────

export type EventSubCtx = {
  /** Only an explicit false drops the seat plan (the bar's own gate). */
  seatingEnabled?: boolean;
  /** The event's products — Mood Board and Logo Maker are Hub rows only when the event has them. */
  studioRows?: ReadonlyArray<EventStudioRow>;
};

export function eventRailSubRows(eventId: string, ctx: EventSubCtx = {}): Record<string, RailSubRow[]> {
  const d = routes.dashboard;
  const has = (key: string) => (ctx.studioRows ?? []).some((r) => r.key === key);
  const guests: RailSubRow[] = [
    { key: 'invite', label: 'Invite', href: `${d.guests.index(eventId)}/invite`, icon: 'Send' },
    { key: 'confirm', label: 'Confirm', href: d.guests.claims(eventId), icon: 'CircleCheck' },
    ...(ctx.seatingEnabled === false ? [] : [{ key: 'seats', label: 'Seat plan', href: guestsViewHref(eventId, 'seats'), icon: 'LayoutGrid' }]),
    { key: 'dayof', label: 'Day-of check-in', href: d.guests.checkin(eventId), icon: 'QrCode' },
    { key: 'qr', label: 'Event QR', href: d.eventQr(eventId), icon: 'QrCode' },
  ];
  const hub: RailSubRow[] = [
    { key: 'eventhub', label: 'Event Hub', href: routes.siteEditor.detail(eventId), icon: 'Globe' },
    ...(has('mood-board') ? [{ key: 'mood', label: 'Mood Board', href: d.addOns.moodBoard.index(eventId), icon: 'Palette' }] : []),
    ...(has('palogo') ? [{ key: 'logo', label: 'Logo Maker', href: d.monogram(eventId), icon: 'Type' }] : []),
  ];
  return {
    home: [
      { key: 'schedule', label: 'Schedule', href: d.schedule(eventId), icon: 'CalendarClock' },
      { key: 'budget', label: 'Budget', href: d.budget(eventId), icon: 'Wallet' },
    ],
    guests: guests.slice(0, RAIL_SUB_MAX),
    explore: [
      { key: 'find', label: 'Find suppliers', href: d.vendors.categories(eventId), icon: 'Search' },
      { key: 'chats', label: 'Chats', href: d.messages.index(eventId), icon: 'MessageSquare' },
      { key: 'contracts', label: 'Contracts', href: d.contracts.index(eventId), icon: 'FileSignature' },
    ],
    launch: hub,
    // Memories' albums are one page; its own picker chooses.
    memories: [],
  };
}

// ── A shop ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export type VendorSubCtx = { role: VendorTeamRole | null; duty?: VendorDuty | null };

/**
 * Which TABS a person gets is `resolveVendorDestinations` (role and duty); a row here opens only under a tab they have,
 * and each page still checks its own capability. `role`/`duty` stay on the signature for a row that needs them.
 */
export function vendorRailSubRows(_who: VendorSubCtx): Record<string, RailSubRow[]> {
  const v = routes.vendorDashboard;
  return {
    overview: [],
    // Clients' own sections after Events (the hub itself): Dates · Money (`customers/segments.ts`).
    customers: CUSTOMER_SEGMENTS.filter((s) => s !== 'events').map((s) => ({
      key: s,
      label: CUSTOMER_SEGMENT_LABEL[s],
      href: customersSegmentHref(s),
      icon: s === 'dates' ? 'CalendarDays' : 'Wallet',
    })),
    // One page of cards.
    services: [],
    // Shop's own sections (`shop-sections.ts`) that are not another tab (Portfolio, Bundles and services). ✂ No Plan row:
    // owner 1 Dec 2026 removed the rail's Plan door ("Plan → Shop grid › Plan").
    shop: [
      { key: 'details', label: SHOP_SEGMENT_LABEL.details, href: SHOP_SEGMENT_HREF.details, icon: 'User' },
      { key: 'page', label: SHOP_SEGMENT_LABEL.page, href: SHOP_SEGMENT_HREF.page, icon: 'Globe' },
      { key: 'promote', label: SHOP_SEGMENT_LABEL.promote, href: SHOP_SEGMENT_HREF.promote, icon: 'Megaphone' },
      { key: 'tools', label: SHOP_SEGMENT_LABEL.tools, href: SHOP_SEGMENT_HREF.tools, icon: 'Wrench' },
      { key: 'insights', label: SHOP_SEGMENT_LABEL.insights, href: SHOP_SEGMENT_HREF.insights, icon: 'BarChart2' },
    ],
    portfolio: [{ key: 'moodboard', label: 'Moodboard library', href: v.moodboardLibrary(), icon: 'Palette' }],
  };
}

// ── Which row is lit ────────────────────────────────────────────────────────────────────────────────────────────────

/** `hub=1` only says "open Home"; it never tells two rows apart. */
const QUIET_PARAMS = new Set(['hub']);

/**
 * The row the page is on: its path is the page's path (or a parent of it), and every one of its own query words is
 * on the page's address. The most specific wins. None → null (the tab's own page: the tab row is the lit one).
 */
export function litRailSubKey(
  rows: readonly RailSubRow[],
  pathname: string,
  search: { get(name: string): string | null } | null | undefined,
): string | null {
  let best: { key: string; score: number } | null = null;
  for (const r of rows) {
    const [rawPath, rawQuery = ''] = r.href.split('#')[0]!.split('?');
    const path = rawPath!;
    if (!(pathname === path || pathname.startsWith(path + '/'))) continue;
    const want = [...new URLSearchParams(rawQuery)].filter(([k]) => !QUIET_PARAMS.has(k));
    if (!want.every(([k, val]) => search?.get(k) === val)) continue;
    const score = path.length * 10 + want.length;
    if (!best || score > best.score) best = { key: r.key, score };
  }
  return best?.key ?? null;
}
