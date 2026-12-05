/**
 * lib/suppliers-face.ts — THE SUPPLIERS FACE: booked and still needed, in ONE list by date (owner 1 Dec 2026,
 * DECISION_LOG "SIMPLER EVENT DASHBOARD DRAWING APPROVED"; brief `EVENT_DASHBOARD_SIMPLER_BRIEF_2026-12-01.md` § 3.3;
 * drawing `prototypes/event_dashboard_simpler_2026-12-01/` frames S1 · S2 · S3).
 *
 *   Booked · 12                      By date      each booked supplier, one line: its next step
 *   Still needed · n                              each category nobody is booked for, with its book-by date
 *   [🔍]  [Find suppliers]  [⇅]                   the thumb row — Show & sort is S3
 *
 * Pure and client-safe: the page hands in what it already read, this decides the order, the filter and the words.
 *
 * 📅 THE BOOK-BY DATE IS NEVER INVENTED (brief § 3.3 ⚠, Rule 0 · 9). It is the date of the Planning Stage task that
 * books that kind of supplier ("Book your caterer", `bookingTaskKeyForGroup`) — the host's own date when they moved
 * it, else the plan's — read through the one list (`fetchPreparationAgenda`). No task, or a task with no date →
 * "No date yet". The task read refused → "Couldn't read the date", never a blank and never "No date yet".
 */
import type { BookedRow } from './booked-rows';
import { bookingTaskKeyForGroup } from './planning-twins';
import { BOOK_STATUS_PAY } from './your-team-rows';

// ── STILL NEEDED ────────────────────────────────────────────────────────────

export type BookBy = { kind: 'date'; iso: string } | { kind: 'none' } | { kind: 'unread' };

export type StillNeededRow = {
  /** The Find row this category is (`?open=<tile>`). */
  tile: string;
  label: string;
  bookBy: BookBy;
};

/** One Planning Stage task, as the one list hands it (`PreparationItem` with `source: 'task'`). */
export type PlanTaskDate = { templateKey?: string | null; dateIso?: string | null };

/** The slice of a Build line this needs (`BuildLine`, lib/suppliers-build.ts). */
export type StillNeededLine = { tile: string; label: string; booked: unknown | null };

/**
 * The categories on the event with nobody booked — the SAME lines Build draws over the same ring Find lists, so the
 * face never counts a category the other two do not show — each with its book-by date. Dated rows first, soonest
 * first; then the undated, in the lines' own order.
 *
 * `tasks` null = the Planning Stage task read was refused.
 */
export function stillNeededOf(args: {
  lines: readonly StillNeededLine[];
  tasks: readonly PlanTaskDate[] | null;
  /** The plan group a Find row opens on (`planGroupForTile`, lib/shortlist-taxonomy.ts). */
  groupOfTile: (tile: string) => string | null;
}): StillNeededRow[] {
  const dateByKey = new Map<string, string | null>();
  for (const t of args.tasks ?? []) {
    if (!t.templateKey || dateByKey.has(t.templateKey)) continue;
    dateByKey.set(t.templateKey, typeof t.dateIso === 'string' && /^\d{4}-\d{2}-\d{2}/.test(t.dateIso) ? t.dateIso.slice(0, 10) : null);
  }
  const rows = args.lines
    .filter((l) => l.booked == null)
    .map((l): StillNeededRow => {
      const key = bookingTaskKeyForGroup(args.groupOfTile(l.tile));
      // No task books this kind of supplier: there is no date to find — honestly "No date yet".
      if (!key) return { tile: l.tile, label: l.label, bookBy: { kind: 'none' } };
      if (args.tasks === null) return { tile: l.tile, label: l.label, bookBy: { kind: 'unread' } };
      const iso = dateByKey.get(key) ?? null;
      return { tile: l.tile, label: l.label, bookBy: iso ? { kind: 'date', iso } : { kind: 'none' } };
    });
  const dated = rows.filter((r) => r.bookBy.kind === 'date');
  const rest = rows.filter((r) => r.bookBy.kind !== 'date');
  dated.sort((a, b) => (a.bookBy as { iso: string }).iso.localeCompare((b.bookBy as { iso: string }).iso));
  return [...dated, ...rest];
}

/** "Jun 12" — with the year when it is not this one ("Jun 12, 2027"). Read at noon, so no zone moves the day. */
export function bookByDay(iso: string, now: Date = new Date()): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const sameYear = d.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) }).format(d);
}

export const BOOK_BY_NONE = 'No date yet';
export const BOOK_BY_UNREAD = 'Couldn’t read the date';

/** The row's second line: "Book by Jun 12" · "No date yet" · "Couldn't read the date". */
export function bookByWords(b: BookBy, now: Date = new Date()): string {
  if (b.kind === 'date') return `Book by ${bookByDay(b.iso, now)}`;
  return b.kind === 'unread' ? BOOK_BY_UNREAD : BOOK_BY_NONE;
}

// ── BOOKED, BY DATE ─────────────────────────────────────────────────────────

/** The next date this supplier is owed something — the dated payment their row already names. Null: no date. */
export function nextOwedDate(row: Pick<BookedRow, 'next'>): string | null {
  return row.next.kind === 'due' && row.next.dueDate ? row.next.dueDate.slice(0, 10) : null;
}

/** A row that asks the couple for something, with no date on it ("Needs a price", "Pay your first payment"). */
function asksWithoutDate(row: Pick<BookedRow, 'next'>): boolean {
  const n = row.next;
  return n.kind === 'set_price' || n.kind === 'due' || (n.kind === 'said' && n.needsYou);
}

/** 💳 Waiting on a payment from the couple — a dated or undated instalment due, or the first payment still owed. */
export function waitsForPayment(row: Pick<BookedRow, 'next' | 'pill'>): boolean {
  return row.next.kind === 'due' || row.pill.text === BOOK_STATUS_PAY;
}

/** 📍 On no chapter yet while the event has chapters — the same test the "· N need a chapter" count makes. */
export function needsChapter(row: Pick<BookedRow, 'where'>): boolean {
  return row.where?.kind === 'set' && row.where.needsOne === true;
}

export const FACE_SHOWS = ['all', 'booked', 'still', 'payment', 'chapter'] as const;
export type FaceShow = (typeof FACE_SHOWS)[number];
export const FACE_SHOW_LABEL: Record<FaceShow, string> = {
  all: 'All',
  booked: 'Booked',
  still: 'Still needed',
  payment: 'Waiting for payment',
  chapter: 'Needs a chapter',
};

export const FACE_SORTS = ['date', 'category', 'owed'] as const;
export type FaceSort = (typeof FACE_SORTS)[number];
export const FACE_SORT_LABEL: Record<FaceSort, string> = {
  date: 'By date',
  category: 'By category',
  owed: 'By amount owed',
};

/**
 * Booked, sorted (S1 "By date": the next date each supplier is owed something). By date: dated rows soonest first
 * (an overdue one is the soonest), then rows that ask something with no date, then the settled — each band in the
 * page's own order. By category: the category's name. By amount owed: the most first; unknown last, never as 0.
 */
export function sortBooked<T extends Pick<BookedRow, 'next' | 'service' | 'name' | 'money'>>(rows: readonly T[], sort: FaceSort): T[] {
  const indexed = rows.map((r, i) => ({ r, i }));
  const byIndex = (a: { i: number }, b: { i: number }) => a.i - b.i;
  if (sort === 'category') {
    return indexed
      .sort((a, b) => (a.r.service ?? '￿').localeCompare(b.r.service ?? '￿') || a.r.name.localeCompare(b.r.name) || byIndex(a, b))
      .map((x) => x.r);
  }
  if (sort === 'owed') {
    return indexed
      .sort((a, b) => {
        const ao = a.r.money?.owedPhp ?? null;
        const bo = b.r.money?.owedPhp ?? null;
        if (ao === null && bo === null) return byIndex(a, b);
        if (ao === null) return 1;
        if (bo === null) return -1;
        return bo - ao || byIndex(a, b);
      })
      .map((x) => x.r);
  }
  const band = (r: T) => (nextOwedDate(r) ? 0 : asksWithoutDate(r) ? 1 : 2);
  return indexed
    .sort((a, b) => {
      const d = band(a.r) - band(b.r);
      if (d !== 0) return d;
      if (band(a.r) === 0) return nextOwedDate(a.r)!.localeCompare(nextOwedDate(b.r)!) || byIndex(a, b);
      return byIndex(a, b);
    })
    .map((x) => x.r);
}

/** A typed search, matched on the supplier's name and its category — or a still-needed category's name. */
export function matchesSearch(words: string, ...fields: (string | null | undefined)[]): boolean {
  const q = words.trim().toLowerCase();
  if (!q) return true;
  return fields.some((f) => typeof f === 'string' && f.toLowerCase().includes(q));
}

/** What the face draws for a Show · Sort · search. Null for a group = that group is not shown at all. */
export function faceView<T extends BookedRow>(args: {
  booked: readonly T[];
  stillNeeded: readonly StillNeededRow[];
  show: FaceShow;
  sort: FaceSort;
  search: string;
}): { booked: T[] | null; stillNeeded: StillNeededRow[] | null } {
  const { show, search } = args;
  const keep = (r: T) =>
    matchesSearch(search, r.name, r.service) &&
    (show === 'payment' ? waitsForPayment(r) : show === 'chapter' ? needsChapter(r) : true);
  const booked = show === 'still' ? null : sortBooked(args.booked.filter(keep), args.sort);
  const stillNeeded =
    show === 'all' || show === 'still' ? args.stillNeeded.filter((s) => matchesSearch(search, s.label)) : null;
  return { booked, stillNeeded };
}
