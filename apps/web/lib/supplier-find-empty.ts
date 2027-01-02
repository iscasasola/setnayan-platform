/**
 * supplier-find-empty.ts — what a supplier list says when it is empty. Read by server pages (Find's category
 * page, Discover's supplier view) and by Find's grid: it writes dates the way the Suppliers page's date line does
 * (`suppliersDateFact`).
 *
 * Carried over from the unmerged `rd/suppliers-find-fits-the-event` (2026-10-11), cut to the two date shapes this
 * tree's hide knows (`fitDateScope`: a day, a span, the candidate dates, a window, or a whole month).
 */
import { suppliersDateFact } from '@/lib/suppliers-shell';
import { findNoneListedWords } from '@/lib/explore-info-copy';
import type { UnbookableScope } from '@/lib/bench-bookable-days';

/* ─── WHY A LIST IS EMPTY ───────────────────────────────────────────────────
 * A supplier who cannot be booked on the event's date is not shown (owner 2026-10-10; again 2026-11-13: "If a
 * supplier is unavailable for that day, then we do not need to show them. we only show what fits."). An empty list
 * therefore has THREE causes, and the page used to have two sentences: with every supplier in a category full on
 * the date it said "No supplier lists this yet. Check back soon." — untrue, and worded exactly like a category
 * nobody has joined.
 *
 * HOW IT IS KNOWN, with no extra query: the search returns `hiddenForDate`, the number of rows its own hide removed,
 * and `hiddenForDateScope`, the date(s) it judged them on. Nothing found AND somebody hidden is the "nobody is free"
 * case; nothing found and nobody hidden is the empty category.
 */
/** With no category name in hand. Never "Check back soon" (owner R3, 27 Nov: no guidance copy); with a name, the one
 *  line every Find surface says (`findNoneListedWords`). */
export const FIND_NONE_LISTED = 'No supplier on Setnayan lists this yet.';
export const FIND_NO_FILTER_MATCH = 'No supplier matches this filter. Try fewer.';

export type FindEmptyState = 'nobody_free' | 'no_filter_match' | 'none_listed';

/**
 * PURE. Which sentence an empty list earns — or null when there are rows.
 *   found          what the search returned (after its hide)
 *   shown          what is on screen (after the couple's Filter)
 *   hiddenForDate  what the hide removed (0 when it removed nobody)
 *   filtering      the couple has a Filter picked
 * "Nobody is free" wins over the filter: when the search found nobody, the Filter is not why the list is empty.
 */
export function findEmptyState(a: {
  found: number;
  shown: number;
  hiddenForDate: number;
  filtering: boolean;
}): FindEmptyState | null {
  if (a.shown > 0) return null;
  if (a.found === 0 && a.hiddenForDate > 0) return 'nobody_free';
  if (a.filtering) return 'no_filter_match';
  return 'none_listed';
}

/**
 * "Nobody is free on Sat, Dec 12, 2026." — THE APPROVED WORDS (`prototypes/suppliers_page_2026-10-07_fable.html`,
 * the unfolded category: `Nobody is free ${dateKnown==='day' ? 'on '+shortDate(date)+' — try another day in Help me
 * choose' : 'in '+monthOf(date)}.`), with the date written the way the page's own date line writes it
 * (`suppliersDateFact`).
 *
 *   one day              Nobody is free on Sat, Dec 12, 2026.
 *   a month              Nobody is free in December 2026.
 *
 * 🧵 SEAM — "Help me choose". The prototype's day sentence goes on: "— try another day in Help me choose." That names
 * a control which is not on these screens, and a sentence may not point at a control that is not there. When it is,
 * the day form gains that half HERE.
 */
export function findNobodyFreeWords(scope: UnbookableScope | null | undefined): string {
  const first = scope?.days[0];
  if (!scope || !first) return FIND_NOBODY_FREE_BARE;
  return `Nobody is free ${whenWords(scope, first)}.`;
}

/**
 * The date part of both sentences, by the shape the hide judged (`fitDateScope`, owner 2026-11-13):
 *   day     on Sat, Dec 12, 2026
 *   month   in December 2026
 *   span    from Sat, Dec 12, 2026 to Sun, Dec 13, 2026      (the main span — a multi-day event)
 *   range   between Tue, Dec 1, 2026 and Wed, Dec 30, 2026   (the date window, before a venue is booked)
 *   dates   on any of your dates                             (the candidates, before a venue is booked)
 */
function whenWords(scope: UnbookableScope, first: string): string {
  const last = scope.days[scope.days.length - 1] ?? first;
  if (scope.kind === 'month') return `in ${suppliersDateFact(first, 'month').text}`;
  if (scope.kind === 'dates') return scope.days.length > 1 ? 'on any of your dates' : `on ${suppliersDateFact(first, 'day').text}`;
  if ((scope.kind === 'span' || scope.kind === 'range') && last !== first) {
    const a = suppliersDateFact(first, 'day').text;
    const b = suppliersDateFact(last, 'day').text;
    return scope.kind === 'span' ? `from ${a} to ${b}` : `between ${a} and ${b}`;
  }
  return `on ${suppliersDateFact(first, 'day').text}`;
}

/** The hide removed somebody but the date it judged on did not arrive — it cannot happen while both come from one
 *  function; if it ever does, the page still must not say "nobody lists this". The prototype's three words. */
const FIND_NOBODY_FREE_BARE = 'Nobody is free.';

/** The sentence for an empty list. `label` = the category's name, for the one none-listed line. */
export function findEmptyWords(state: FindEmptyState, scope?: UnbookableScope | null, label?: string): string {
  if (state === 'nobody_free') return findNobodyFreeWords(scope);
  if (state === 'no_filter_match') return FIND_NO_FILTER_MATCH;
  return label ? findNoneListedWords(label) : FIND_NONE_LISTED;
}

/** Find's grid with no card (drawing E1, `prototypes/suppliers_simplest_2026-12-02/`): a search that matched nobody,
 *  or nobody free on the date in this category. One line, no button. */
export function findGridEmptyWords(query: string): string {
  const q = query.trim();
  return q ? `Nobody called “${q}” yet.` : 'Nobody free on your date here yet.';
}

/** Nobody is listed here at all, for any date (walk 2 Jan 2027: "Nobody free on your date" said shops exist and are
 *  full). The button under it is the way on. */
export const FIND_NOBODY_LISTED = 'No suppliers here yet.';
export const FIND_NOBODY_LISTED_NEXT = 'Add the ones you already have.';

/** The typed word is a category, and no supplier is called that. */
export function findWordIsCategoryWords(label: string): string {
  return `${label} is a category. Pick it above, or add your own.`;
}

/* ─── WHEN THE DATE COULD NOT BE CHECKED ─────────────────────────────────────
 * Discover hides suppliers full on the couple's date. When the capacity read fails it hides nobody — and must SAY
 * so, or the unfiltered list reads exactly like a filtered one (audit of #7556, 2026-11-13). Shown above the list,
 * whether or not the list has rows.
 *
 *   one day              Couldn't check who's free on Sat, Dec 12, 2026. Some of these suppliers may already be booked.
 *   a month              Couldn't check who's free in December 2026. Some of these suppliers may already be booked.
 */
export const DATE_UNCHECKED_TAIL = 'Some of these suppliers may already be booked.';

export function dateUncheckedWords(scope: UnbookableScope | null | undefined): string {
  const first = scope?.days[0];
  if (!scope || !first) return `Couldn't check who's free on your date. ${DATE_UNCHECKED_TAIL}`;
  return `Couldn't check who's free ${whenWords(scope, first)}. ${DATE_UNCHECKED_TAIL}`;
}
