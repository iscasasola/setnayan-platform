/**
 * SETS — the drawing's words for the shipped saved builds (owner-approved
 * `prototypes/suppliers_simplest_2026-12-02/` S11 "Your sets" + S12 "Compare
 * sets", 3 Dec 2026). A set is one ★ per category (`event_build_picks`); a
 * saved set is a `budget_builds` row. Nothing here reads or writes: it turns
 * the one `BuildView` the page already builds into what the two screens draw,
 * so the sheet, the compare screen and the tests read one answer.
 *
 * There is no stored "open set": the set that is open is the saved one whose
 * suppliers are exactly the current ★ (`twinOf`). When none is, the current ★
 * show as their own row, "Not saved yet", so the open state is never a guess.
 */

import type { SetBudget } from './my-list';
import { formatPhp } from './php';
import { formatCount } from './format-number';
import { lowestTotalIds, twinOf, type BuildCard, type BuildView } from './suppliers-build';

export const SETS_WORDS = {
  title: 'Your sets',
  line: 'One ★ per category',
  open: 'Open',
  openNow: 'Open now',
  unsaved: 'Not saved yet',
  cheaper: 'cheaper',
  saveNew: 'Save as new set',
  saveNewLine: 'Keep these ★ and start another',
  compare: 'Compare sets',
  compareLine: 'Two sets, side by side',
  noPrices: 'No prices yet',
  noStar: 'No ★ yet',
  estimate: 'estimate',
  sameBooked: 'The same',
  noneBooked: 'None yet',
  noBudget: 'No budget set',
  unread: 'Couldn’t read',
  unreadBuilds: 'Couldn’t read your saved sets',
  keep: 'Keep',
  use: 'Use',
} as const;

/** "N of M categories" for one card — a category counts once someone is in it. */
export function setFilledOf(card: Pick<BuildCard, 'rows'>): { filled: number; total: number } {
  return { filled: card.rows.filter((r) => r.full != null).length, total: card.rows.length };
}

/** The money half of a set's line. A set with no price at all says so — never ₱0. */
export function setMoneyWords(card: Pick<BuildCard, 'totalPhp' | 'unpriced' | 'rows'>): string {
  const priced = card.rows.some((r) => r.costPhp != null);
  if (!priced && card.totalPhp === 0) return SETS_WORDS.noPrices;
  return formatPhp(card.totalPhp);
}

/** "5 of 5 categories · ₱180,000" — the S11 row's second line. */
export function setLineOf(card: Pick<BuildCard, 'rows' | 'totalPhp' | 'unpriced'>): string {
  const { filled, total } = setFilledOf(card);
  return `${formatCount(filled)} of ${formatCount(total)} categories · ${setMoneyWords(card)}`;
}

export type SetRow = {
  /** 'current' for the unsaved ★, else the `budget_builds` id. */
  id: string;
  name: string;
  line: string;
  /** The set My list shows now. */
  open: boolean;
  saved: boolean;
  /** Lowest total of the sets on the sheet (ties all marked; none when totals have different holes). */
  cheaper: boolean;
  card: BuildCard;
};

export type SetsList = {
  rows: SetRow[];
  /** The open set's id ('current' when the ★ match no saved set). */
  openId: string;
  /** False when the saved sets could not be read — the sheet says so, never "none". */
  measured: boolean;
};

/** What S11 draws, in order: the open set first, then the rest in their saved order. */
export function setsListOf(view: Pick<BuildView, 'cards' | 'buildsMeasured'>): SetsList {
  const current = view.cards.find((c) => c.id === 'current') ?? null;
  const saved = view.cards.filter((c) => c.id !== 'current');
  const twin = current ? twinOf(current.picks, saved) : null;
  const cards: BuildCard[] = twin ? saved : current && current.picks.length > 0 ? [current, ...saved] : saved;
  const openId = twin ? twin.id : 'current';
  const cheapest = new Set(cards.length > 1 ? lowestTotalIds(cards) : []);
  // Every set the same price is no news: only mark "cheaper" when it singles some out.
  const marks = cheapest.size > 0 && cheapest.size < cards.length ? cheapest : new Set<string>();
  const rows = cards.map((c) => ({
    id: c.id,
    name: c.id === 'current' ? SETS_WORDS.unsaved : c.name,
    line: setLineOf(c),
    open: c.id === openId,
    saved: c.id !== 'current',
    cheaper: marks.has(c.id),
    card: c,
  }));
  rows.sort((a, b) => Number(b.open) - Number(a.open));
  return { rows, openId, measured: view.buildsMeasured };
}

/** The row's title as drawn: "Set B · cheaper". */
export function setTitleOf(row: Pick<SetRow, 'name' | 'cheaper'>): string {
  return row.cheaper ? `${row.name} · ${SETS_WORDS.cheaper}` : row.name;
}

/* ── S12 · COMPARE SETS ─────────────────────────────────────────────────── */

export type CompareCell = {
  /** Who is in this category in this set; null = nobody yet. */
  who: string | null;
  /** "Booked · ₱…", "₱…", "No price yet", or null when nobody is here. */
  money: string | null;
  booked: boolean;
};

export type CompareBudget =
  | { kind: 'left'; words: string }
  | { kind: 'over'; words: string }
  | { kind: 'unpriced'; words: string }
  | { kind: 'none'; words: string }
  | { kind: 'unread'; words: string }
  | { kind: 'hidden'; words: string };

export type SetsCompare = {
  /** Booked suppliers, each side; `same` = both sets hold the same ones. */
  booked: { a: string; b: string; same: boolean };
  rows: Array<{ label: string; a: CompareCell; b: CompareCell; same: boolean }>;
  total: { a: string; b: string; estimate: { a: boolean; b: boolean } };
  budget: { a: CompareBudget; b: CompareBudget };
};

function cellOf(r: BuildCard['rows'][number] | undefined, fromIds?: ReadonlySet<string>): CompareCell {
  if (!r || r.full == null) return { who: null, money: null, booked: false };
  // A ★ with no quote yet is priced at their card's "from" (the page's set rule) — said so, as drawn (S12).
  const from = !r.booked && r.vendorId != null && fromIds?.has(r.vendorId) === true;
  const price = r.costPhp == null ? 'No price yet' : `${from ? 'from ' : ''}${formatPhp(r.costPhp)}`;
  return { who: r.full, money: r.booked ? `Booked · ${price}` : price, booked: r.booked };
}

function bookedNames(card: BuildCard): string[] {
  return card.rows.filter((r) => r.booked && r.full != null).map((r) => r.full!);
}

/** A total with a missing price is an estimate; so is one built from unbooked picks. */
function isEstimate(card: BuildCard): boolean {
  return card.unpriced > 0 || card.rows.some((r) => r.full != null && !r.booked);
}

export function compareBudgetOf(
  card: Pick<BuildCard, 'totalPhp' | 'unpriced' | 'rows'>,
  budgetPhp: SetBudget,
): CompareBudget {
  if (budgetPhp === 'unread') return { kind: 'unread', words: SETS_WORDS.unread };
  if (budgetPhp === 'hidden') return { kind: 'hidden', words: '—' };
  if (budgetPhp == null) return { kind: 'none', words: SETS_WORDS.noBudget };
  const priced = card.rows.some((r) => r.costPhp != null);
  if (!priced) return { kind: 'unpriced', words: SETS_WORDS.noPrices };
  const left = budgetPhp - card.totalPhp;
  return left >= 0
    ? { kind: 'left', words: `${formatPhp(left)} left` }
    : { kind: 'over', words: `Over by ${formatPhp(-left)}` };
}

/** Two sets, side by side, as S12 draws them. `budgetPhp` is the event's ONE target (read, never typed). */
export function compareSetsOf(
  a: BuildCard,
  b: BuildCard,
  budgetPhp: SetBudget,
  /** The suppliers priced at their card's "from" (no quote yet) — the page's `setFromIds`. */
  fromIds?: ReadonlySet<string>,
): SetsCompare {
  const an = bookedNames(a);
  const bn = bookedNames(b);
  const same = an.length > 0 && an.join('|') === bn.join('|');
  const n = Math.max(a.rows.length, b.rows.length);
  const rows: SetsCompare['rows'] = [];
  for (let i = 0; i < n; i++) {
    const ra = a.rows[i];
    const rb = b.rows[i];
    // A category booked in both is in the Booked row already.
    if (ra?.booked && rb?.booked && ra.full === rb.full) continue;
    const ca = cellOf(ra, fromIds);
    const cb = cellOf(rb, fromIds);
    // Two blanks are not "the same supplier" — nobody was chosen in either.
    rows.push({ label: ra?.label ?? rb?.label ?? '', a: ca, b: cb, same: ca.who != null && ca.who === cb.who });
  }
  return {
    booked: {
      a: an.length ? an.join(', ') : SETS_WORDS.noneBooked,
      b: same ? SETS_WORDS.sameBooked : bn.length ? bn.join(', ') : SETS_WORDS.noneBooked,
      same,
    },
    rows,
    total: {
      a: setMoneyWords(a),
      b: setMoneyWords(b),
      estimate: { a: isEstimate(a), b: isEstimate(b) },
    },
    budget: { a: compareBudgetOf(a, budgetPhp), b: compareBudgetOf(b, budgetPhp) },
  };
}

/** Which set S12 sets beside the open one: the first other one, or null when there is no other. */
export function compareOtherOf(list: Pick<SetsList, 'rows' | 'openId'>, wanted?: string | null): string | null {
  const others = list.rows.filter((r) => r.id !== list.openId);
  return (others.find((r) => r.id === wanted) ?? others[0])?.id ?? null;
}
