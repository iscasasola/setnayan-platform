/** The rail's one level more for My Home — the rule and its guard are in `lib/rail-sub-rows.ts`. */
import { homeSegHref } from '@/lib/home-segments';
import { PEOPLE_VIEW_LABEL, availablePeopleViews, defaultPeopleView, peopleViewHref, type PeopleView } from '@/lib/people-views';
import { LENSES, KEPT } from '@/app/dashboard/(account)/library/_data/library-views';
import type { RailSubIcon } from '@/lib/rail-sub-rows';
import { RAIL_SUB_MAX, type RailSubRow } from '@/lib/rail-sub-rows';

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

const PEOPLE_VIEW_ICON: Readonly<Record<PeopleView, RailSubIcon>> = {
  requests: 'Inbox',
  connected: 'UsersRound',
  following: 'UserCheck',
  followers: 'Users',
  alaga: 'Heart',
  samahan: 'Handshake',
};
const LENS_ICON: Readonly<Record<string, RailSubIcon>> = {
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
