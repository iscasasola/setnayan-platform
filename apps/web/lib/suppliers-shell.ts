/**
 * suppliers-shell.ts — the pure rules behind the couple's ONE-SCREEN Suppliers
 * page (owner 2026-10-07; corpus `SUPPLIERS_HANDOFF_2026-10-07_fable.md` PR1;
 * prototype `prototypes/suppliers_page_2026-10-07_fable.html`).
 *
 * The screen has the Maker's shape: one switch — Find · My list (3 Dec 2026; Builds retired into My list's Sets) —
 * over ONE body that swaps. Everything here can be decided without a
 * DOM, so it is unit-tested (`suppliers-shell.test.ts`) and the shell
 * (`services-takeover.tsx`), the page and the tests cannot disagree.
 *
 * NO NEW STATE AND NO NEW READ. A mode is a VIEW of the four sections the page
 * already ships, keyed by the tab keys the `BB_TAB_EVENT` bus already carries
 * (`lib/budget-build.ts`); the counts are derived from the plan model and the
 * team rows the page already built.
 */
import { dateOptionsFactWords } from './event-date-options';
import type { BudgetBuildTab } from './budget-build';
import { LOCKED_VENDOR_STATUSES } from './shortlist-taxonomy';
import { teamMoney } from './your-team';
import { ringBuildCount } from './explore-in-plan';

/* ── THE MODES: FIND · MY LIST (owner 3 Dec 2026, drawing `suppliers_simplest_2026-12-02`) ─────────────────── */

/**
 * 🛒 FIND · MY LIST — the shopping app (owner 3 Dec 2026, "Approve it"; DECISION_LOG 2026-12-03 "OWNER APPROVED"):
 * the couple sees Find first (browse = the shop) and My list (the cart). One switch, two words. It retires the
 * 1 Dec face (Book was the face) — the booked suppliers are the Booked row at the end of My list.
 *
 * There is no third body: the Build tab left with the Sets PR (drawing S11 · S12). Its saved builds are My list's
 * sets (Sets ▾ on the set strip), and every old Build address lands on My list.
 */
export const SUPPLIERS_MODES = ['find', 'list'] as const;
export type SuppliersMode = (typeof SUPPLIERS_MODES)[number];

/** The two views on the switch, in order (drawing S1: `Find | My list`). */
export const SUPPLIERS_SWITCH: readonly SuppliersMode[] = ['find', 'list'];

/** The words. "My list", never "Shortlist" or "cart"; "Find", never "Shop" (the drawing's note). */
export const SUPPLIERS_MODE_LABEL: Record<SuppliersMode, string> = {
  find: 'Find',
  list: 'My list',
};

/**
 * Each mode's own bus key — what a press on its segment dispatches over `goToBuildTab`, and what `?tab=` mirrors.
 * The KEYS stay the shipped ones so every old address keeps landing: `shortlist` is Find, `budget` (the booked
 * suppliers and their payments) is My list, where the Booked row now lives; `build` and `compare` open My list too.
 */
export const SUPPLIERS_MODE_TAB: Record<SuppliersMode, BudgetBuildTab> = {
  find: 'shortlist',
  list: 'budget',
};

/**
 * The body the page opens on. A `?tab=` always wins, and an address that asks Find for something is Find. While the hosts may
 * still add who worked their event (the 30 days after it), the page opens on My list, where that group stands.
 */
export function suppliersOpeningTab(a: { named: BudgetBuildTab | null; asksFind: boolean; addsOpen: boolean }): BudgetBuildTab {
  return a.named ?? (a.addsOpen && !a.asksFind ? SUPPLIERS_MODE_TAB.list : SUPPLIERS_MODE_TAB.find);
}

/** Which body holds a section — every bus key and every `?tab=` resolves here. */
export function suppliersModeOfTab(tab: BudgetBuildTab): SuppliersMode {
  // The Build tab is gone (drawing S11/S12, 3 Dec 2026): its saved builds are My list's sets, so its old
  // addresses land there — `?tab=compare` also opens Compare sets (`setsOpenOfTab`).
  if (tab === 'budget' || tab === 'build' || tab === 'compare') return 'list';
  return 'find';
}

/** What Sets ▾ opens on arrival: `?tab=compare` (the old "Compare builds" door) opens Compare sets. */
export function setsOpenOfTab(tab: string | null | undefined): 'compare' | null {
  return tab === 'compare' ? 'compare' : null;
}

/** A tab that IS its mode opens the body at its top; any other is scrolled to. */
export function isModeTab(tab: BudgetBuildTab): boolean {
  return SUPPLIERS_MODE_TAB[suppliersModeOfTab(tab)] === tab;
}

/* ── BUILD N/M AND THE BUILD'S MONEY ─────────────────────────────────────── */

/** The slice of the plan model's child this needs (`AccordionChild`). */
export type TallyChild = {
  picks: ReadonlyArray<{ vendor_id: string; raw_status?: string | null; rolled_cost_php: number | null }>;
  buildPickVendorIds: readonly string[];
  coveredBy?: unknown;
};

export type BuildTally = {
  /** Categories that hold a booked supplier or a build pick. */
  filled: number;
  /** Categories on the event that hold anybody at all (or are covered). */
  total: number;
  /** Booked + still-to-book, in whole pesos — only the prices that EXIST. */
  knownPhp: number;
  /** Booked suppliers and build picks with no recorded price. */
  unpriced: number;
};

const LOCKED = new Set<string>(LOCKED_VENDOR_STATUSES);
const isLocked = (p: { raw_status?: string | null }) => Boolean(p.raw_status && LOCKED.has(p.raw_status));

/**
 * The set strip's "N of M categories" and the set's total, from the plan model —
 * booked = a pick in a locked status; in the set = a `buildPickVendorIds` (★)
 * entry that is not booked yet.
 *
 * 🔑 ONE SUM. The money goes through `teamMoney` — the function behind the
 * Build body's own tiles — so the peek and the tiles cannot disagree, and a
 * supplier with no recorded price is COUNTED (`unpriced`), never added as ₱0.
 */
export function buildTally(
  children: ReadonlyArray<TallyChild>,
  lockedCentavos: number,
  /**
   * 🛒 THE SET STRIP'S PRICE (drawing `suppliers_simplest_2026-12-02` S7): a ★ not booked yet counts at their QUOTE if
   * one is in, else their card's "from" price — the page's own reads (`quoteOf` · `starting_price_php`). A supplier in
   * neither keeps the price on their row (`rolled_cost_php`, e.g. one the couple typed). Absent → the rolled cost.
   */
  candidatePhpOf?: Readonly<Record<string, number>>,
): BuildTally {
  let filled = 0;
  let total = 0;
  let lockedUnpriced = 0;
  const candidateCostsPhp: Array<number | null> = [];
  for (const c of children) {
    const onEvent = c.picks.length > 0 || c.coveredBy != null;
    if (onEvent) total += 1;
    const locked = c.picks.filter(isLocked);
    lockedUnpriced += locked.filter((p) => p.rolled_cost_php == null).length;
    const toBook = c.buildPickVendorIds
      .map((vid) => c.picks.find((p) => p.vendor_id === vid))
      .filter((p): p is TallyChild['picks'][number] => p != null && !isLocked(p));
    for (const p of toBook) candidateCostsPhp.push(candidatePhpOf?.[p.vendor_id] ?? p.rolled_cost_php);
    if (locked.length > 0 || toBook.length > 0) filled += 1;
  }
  const money = teamMoney({ lockedCentavos, lockedUnpricedCount: lockedUnpriced, candidateCostsPhp, budgetPhp: null });
  return {
    filled,
    total,
    knownPhp: money.lockedPhp + money.inBuildPhp,
    unpriced: money.lockedUnpriced + money.inBuildUnpriced,
  };
}

/**
 * 🧮 WHAT THE SHELL RE-COUNTS AT A PRESS (batch-3 walk, 2026-10-13). "Add to build" answers in place — no page
 * render — so "Build N/M" and the cart peek's "This build · N of M · ₱…" were the page's first numbers until the
 * couple left Find. The page hands the shell the SAME inputs it counted with (the plan model's children, the money
 * already booked, and — the one-screen shape — the ring's tiles), and the shell counts again with each pick's state
 * NOW (the bench's in-place answer, `builtNowIn`). Nothing changed → the page's own numbers, exactly.
 */
export type LiveTallyBase = {
  children: ReadonlyArray<TallyChild & { groupId: string }>;
  lockedCentavos: number;
  /** The one-screen shape counts Build N/M over the ring (the rows Find shows) — null: the plan model's count. */
  ring: { tiles: ReadonlyArray<{ tile: string; lockedCount: number; vendorIds: readonly string[] }>; inPlan: readonly string[] } | null;
  /** Every pick drawn in the build when the page was made (each category's). */
  drawnIn: readonly string[];
  /** 🛒 The picks already asked to book and not answered — they left the cart for Book (`cartCount`). */
  askedVendorIds?: readonly string[];
  /** The set strip's price for a ★ not booked yet — quote, else "from" (`buildTally`'s third argument). */
  candidatePhpOf?: Readonly<Record<string, number>>;
};

export function liveBuildTally(base: LiveTallyBase, builtNow: (vendorId: string, groupId: string, drawn: boolean) => boolean): BuildTally {
  const groupOf = new Map<string, string>();
  const children = base.children.map((c) => {
    const drawn = new Set(c.buildPickVendorIds);
    for (const p of c.picks) groupOf.set(p.vendor_id, c.groupId);
    return { ...c, buildPickVendorIds: c.picks.map((p) => p.vendor_id).filter((v) => builtNow(v, c.groupId, drawn.has(v))) };
  });
  const money = buildTally(children, base.lockedCentavos, base.candidatePhpOf);
  if (!base.ring) return money;
  const drawnIn = new Set(base.drawnIn);
  const isIn = (v: string) => {
    const g = groupOf.get(v);
    return g ? builtNow(v, g, drawnIn.has(v)) : drawnIn.has(v);
  };
  const tiles = base.ring.tiles.map((t) => ({
    tile: t.tile,
    planned: false,
    vendorCount: t.vendorIds.length,
    lockedCount: t.lockedCount,
    buildCount: t.vendorIds.filter(isIn).length,
  }));
  return { ...money, ...ringBuildCount(tiles, new Set(base.ring.inPlan)) };
}

/**
 * 👆 44-PX PRESS AREAS THAT LOOK THE SAME (batch-3 walk, 2026-10-13): the Sort and "＋ Add to your event" menus are
 * 40 px tall, Expand all and the ＋ circle 40 px wide. Each keeps its face; an invisible `::after` reaches past it on
 * the short side, so a finger's press area is ≥ 44 px — the way every pill selector's choice already reaches over its
 * track (`pill-selector.tsx`, `after:-inset-y-[3px]`). 3 px, not 2: these faces wear a 1-px border, and an absolute
 * inset counts from INSIDE the border (measured in Chromium and WebKit: 2 px gave 42).
 */
export const SUP_REACH_Y = "relative after:absolute after:inset-x-0 after:-inset-y-[3px] after:content-['']";
export const SUP_REACH_X = "relative after:absolute after:inset-y-0 after:-inset-x-[3px] after:content-['']";

/** Is there a peso figure to print? None recorded → no figure, never "₱0". */
export function tallyHasMoney(t: Pick<BuildTally, 'knownPhp'>): boolean {
  return t.knownPhp > 0;
}

/* ── THE CART AND ORDERS BADGES (owner 2026-11-17, Q10/Q13) ──────────────── */

/**
 * 🛒 THE CART BADGE — what the couple picked and has not asked yet. Read from the SAME inputs as the tally
 * (`LiveTallyBase`), so a press that answers in place (Add to build) moves it at once: a pick in the build now
 * (`builtNow`), not booked (a locked status), and not already asked (`askedVendorIds`, the pending asks). Never typed.
 */
export function cartCount(
  base: Pick<LiveTallyBase, 'children' | 'askedVendorIds'>,
  builtNow: (vendorId: string, groupId: string, drawn: boolean) => boolean,
): number {
  const asked = new Set(base.askedVendorIds ?? []);
  const seen = new Set<string>();
  for (const c of base.children) {
    const drawn = new Set(c.buildPickVendorIds);
    for (const p of c.picks) {
      if (seen.has(p.vendor_id) || isLocked(p) || asked.has(p.vendor_id)) continue;
      if (builtNow(p.vendor_id, c.groupId, drawn.has(p.vendor_id))) seen.add(p.vendor_id);
    }
  }
  return seen.size;
}

/**
 * 📦 THE ORDERS BADGE — what waits on the couple in Book: a supplier who said yes and whose first payment is theirs
 * to make (the team row's Pay — due, or sent back). Counted from the rows Book draws, never typed.
 */
export function ordersWaitingCount(rows: ReadonlyArray<{ action: { kind: string } | null }>): number {
  return rows.filter((r) => r.action?.kind === 'pay').length;
}

/* ── FIND: WHICH CATEGORIES ARE OPEN ─────────────────────────────────────── */

/**
 * Is this category's row open? (Find's thumb row, owner 2026-10-07 evening.)
 *
 *   · searching        every row with a hit is open — the hits unfold by themselves;
 *   · "Expand all"     every row is open, EXCEPT the ones folded by a tap on
 *                      their own header since;
 *   · otherwise        the one row the couple opened.
 */
export function isCategoryOpen(s: {
  tile: string;
  searching: boolean;
  openTile: string | null;
  openAll: boolean;
  folded: ReadonlySet<string>;
}): boolean {
  if (s.searching) return true;
  if (s.openAll) return !s.folded.has(s.tile);
  return s.openTile === s.tile;
}

/**
 * THE THUMB ROW'S SCOPE — which category the box searches and ＋ adds in (owner 2026-10-07: *"apply this rule to the
 * suppliers as well but just the search and add depending on the category they are in"*; 2026-10-13: *"whatever
 * category is picked, that is where we add manually and search"*).
 *
 *   · one category open   → that category: "Search Reception or add your own", its cards and its More to compare
 *                           only, and ＋ adds there without asking;
 *   · "Expand all"        → no ONE category: everything, and ＋ asks which;
 *   · nothing open        → everything, and ＋ asks which.
 * It follows the rows as they open and close — never only once a header has pinned.
 */
export function thumbScopeTile(s: { openTile: string | null; openAll: boolean }): string | null {
  return s.openAll ? null : s.openTile;
}

/* ── FIND: A ROW'S STATE WORD, AND "COVERED N OF M" ──────────────────────── */

/** A category's coverage state, as `lib/coverage-strip.ts` derives it. */
type RowCoverage = 'empty' | 'exploring' | 'picked' | 'asked' | 'locked' | 'covered';

export type CategoryRowState = {
  kind: 'booked' | 'covered' | 'quote_in' | 'to_decide';
  /** The number the words follow ("2 quote in"), or null for a word alone. */
  n: number | null;
  words: string;
  tone: 'ok' | 'attention';
};

/**
 * The ONE state word on a category's row (the prototype's `catState`):
 *   Booked ✓       a supplier is booked here
 *   Covered ✓      the couple said they are done, or it comes with another booking
 *   N quote in     a quote is waiting on the couple
 *   N to decide    they have suppliers here and nothing is booked
 *   (nothing)      nobody here yet — never "0 to decide"
 * A booking outranks a "done" mark — booking a single-supplier category also
 * marks it done, and the row says the stronger, truer thing.
 */
export function categoryRowState(t: {
  lockedCount: number;
  covered: boolean;
  vendorCount: number;
  quoteInCount: number;
}): CategoryRowState | null {
  if (t.lockedCount > 0) return { kind: 'booked', n: null, words: 'Booked ✓', tone: 'ok' };
  if (t.covered) return { kind: 'covered', n: null, words: 'Covered ✓', tone: 'ok' };
  if (t.quoteInCount > 0) return { kind: 'quote_in', n: t.quoteInCount, words: 'quote in', tone: 'attention' };
  if (t.vendorCount > 0) return { kind: 'to_decide', n: t.vendorCount, words: 'to decide', tone: 'attention' };
  return null;
}

/** "Covered N of M" — N is every category that is booked or covered. */
export function ringCoveredCount(states: readonly RowCoverage[]): number {
  return states.filter((s) => s === 'locked' || s === 'covered').length;
}

/* ── THE DATE · PLACE LINE ───────────────────────────────────────────────── */

export type SuppliersFact = {
  text: string;
  /** Still vague or not set — drawn in the accent, as the prototype's `.set`. */
  open: boolean;
};

const DAY_FORMAT: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' };
const MONTH_FORMAT: Intl.DateTimeFormatOptions = { month: 'long', year: 'numeric' };

/**
 * The date as the line says it: a day ("Fri, Dec 18, 2026"), a month
 * ("December 2026"), a year ("2026"), or the ask when there is none.
 * Parsed by its parts — a DATE column must not drift a day across timezones.
 */
export function suppliersDateFact(
  iso: string | null | undefined,
  precision: string | null | undefined,
  more: {
    /** 📅 The main span's last day (owner 2026-11-13) — a day's line reads "Sat, Dec 19 – Sun, Dec 20, 2026". */
    endDate?: string | null;
    /** The options being considered while there is no date (`lib/event-date-options.ts`'s words). */
    options?: Parameters<typeof dateOptionsFactWords>[0] | null;
  } = {},
): SuppliersFact {
  const [y, m, d] = (iso ?? '').split('-').map(Number);
  if (!y || !m || !d) {
    const options = more.options ? dateOptionsFactWords(more.options) : null;
    return { text: options ?? 'Pick your date', open: true };
  }
  if (precision === 'year') return { text: String(y), open: true };
  if (precision === 'month') {
    return { text: new Date(y, m - 1, 1).toLocaleDateString('en-US', MONTH_FORMAT), open: true };
  }
  const [ey, em, ed] = (more.endDate ?? '').split('-').map(Number);
  if (ey && em && ed && (more.endDate ?? '') > (iso ?? '')) {
    const start = new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    return { text: `${start} – ${new Date(ey, em - 1, ed).toLocaleDateString('en-US', DAY_FORMAT)}`, open: false };
  }
  return { text: new Date(y, m - 1, d).toLocaleDateString('en-US', DAY_FORMAT), open: false };
}

/**
 * The place: the booked venue and its area ("Seda Vertis North, Metro
 * Manila"), the area alone while no venue is booked, or the ask.
 */
export function suppliersPlaceFact(venueName: string | null | undefined, area: string | null | undefined): SuppliersFact {
  const venue = venueName?.trim() || null;
  const where = area?.trim() || null;
  if (venue) return { text: where ? `${venue}, ${where}` : venue, open: false };
  if (where) return { text: where, open: true };
  return { text: 'Pick the place', open: true };
}

/**
 * The address that opens the bottom search's EMPTY STATE — Find, with the
 * categories up (owner 2026-10-21: the big "Find a supplier" button is gone;
 * the bottom search is the one door to Find). For a door that used to open the
 * Find page's browse (`/vendors/categories`); that page keeps working for
 * every other link. Read by `find-thumb-row.tsx`, which then drops the param.
 */
export const FIND_DOOR_PARAM = 'find';
export function findDoorHref(eventId: string): string {
  return `/dashboard/${eventId}/vendors?tab=shortlist&${FIND_DOOR_PARAM}=1`;
}
