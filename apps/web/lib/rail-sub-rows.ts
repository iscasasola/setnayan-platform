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
 * PLAIN DATA ONLY (an icon NAME, drawn on the client by `rail-sub-icons.ts`) — these cross the server→client boundary.
 *
 * ⚡ ONE FILE PER SURFACE (`rail-sub-rows-account` · `-event` · `-vendor`): each rail loads only its own rows and the
 * page lists they read — the event rail sits in the Maker's first load, which has a ceiling
 * (`scripts/check-maker-js-budget.mjs`). This file holds only what all three share.
 */
export const RAIL_SUB_ICON_NAMES = [
  'Inbox',
  'UsersRound',
  'UserCheck',
  'Users',
  'Heart',
  'Handshake',
  'Camera',
  'CalendarCheck',
  'AtSign',
  'Images',
  'Store',
  'Send',
  'CircleCheck',
  'LayoutGrid',
  'QrCode',
  'CalendarClock',
  'Wallet',
  'Search',
  'MessageSquare',
  'FileSignature',
  'Globe',
  'Palette',
  'Type',
  'CalendarDays',
  'User',
  'Megaphone',
  'Wrench',
  'BarChart2',
  'ShoppingCart',
] as const;
export type RailSubIcon = (typeof RAIL_SUB_ICON_NAMES)[number];

export type RailSubRow = {
  key: string;
  label: string;
  href: string;
  /** A name from `RAIL_SUB_ICON_NAMES` — drawn by the rail's own small map (`rail-sub-icons.ts`). */
  icon: RailSubIcon;
  /** A count beside the word (People › Requests). Null = could not be read: the row stays, with no number. */
  count?: number | null;
};

/** At most this many rows under one tab — the owner's "no long dump of every page". */
export const RAIL_SUB_MAX = 6;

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
