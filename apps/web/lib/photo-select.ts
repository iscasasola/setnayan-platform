/**
 * lib/photo-select.ts — ✋ LONG-PRESS MULTI-SELECT, THE PURE HALF (owner 3 Dec 2026, "Approve all" on
 * `prototypes/long_press_select_2026-12-03/`; DECISION_LOG "OWNER APPROVED — LONG-PRESS MULTI-SELECT DRAWING").
 *
 * Hold a photo about half a second and it is ticked and select mode starts, the way Apple Photos does. In select mode a
 * tap ticks or unticks, a sideways drag picks the whole run in reading order (dragging back unpicks it), and on a
 * desktop shift + click picks everything between two photos. The hook that drives the pointer is
 * `app/_components/memories/use-photo-select.ts`; THIS file is the arithmetic it runs, so `photo-select.test.ts`
 * executes every rule without a browser.
 *
 * 🔢 NO LIMIT (owner answer 6): there is no most-you-can-pick number, so none is written here.
 */

import { formatCount } from './format-number';

/** The hold — the owner's "about 0.5 s". A WAIT, not a speed: nothing animates at this length but the hold ring. */
export const PHOTO_HOLD_MS = 500;
/** A finger that moves this far before the hold fills is a scroll, and the hold is dropped (the drawing's "about 10 px"). */
export const HOLD_SLOP_PX = 10;

/** The ids between two picked photos, both ends included, in the order the grid draws them. Unknown ends → none. */
export function rangeIds(order: readonly string[], fromId: string, toId: string): string[] {
  const a = order.indexOf(fromId);
  const b = order.indexOf(toId);
  if (a < 0 || b < 0) return [];
  const [lo, hi] = a <= b ? [a, b] : [b, a];
  return order.slice(lo, hi + 1);
}

/**
 * A DRAG RUN — the picks as they were when the finger landed (`base`), with the run laid over them: a run that began
 * on an unpicked photo picks every photo it crosses, one that began on a picked photo unpicks them. Dragging back
 * shortens the run, and the photos it no longer covers return to what they were in `base`.
 */
export function withRun(base: ReadonlySet<string>, run: readonly string[], adding: boolean): Set<string> {
  const next = new Set(base);
  for (const id of run) {
    if (adding) next.add(id);
    else next.delete(id);
  }
  return next;
}

/** Tick or untick one photo. */
export function toggled(picked: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(picked);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** The picked ids in the order the grid draws them — a photo no longer drawn (deleted under the hand) drops out. */
export function pickedInOrder(order: readonly string[], picked: ReadonlySet<string>): string[] {
  return order.filter((id) => picked.has(id));
}

/** Under each action: how many of the picked photos it will really change — "all 8", "6 of 8". */
export function countWords(can: number, total: number): string {
  return can === total ? `all ${formatCount(total)}` : `${formatCount(can)} of ${formatCount(total)}`;
}

/** "1 Event Hub file, 1 from Lumière Studio" — each reason's count with its words, largest first, in one list. */
export type SkipReason = { key: string; words: (n: number) => string };

export function reasonList(reasons: ReadonlyMap<string, { reason: SkipReason; n: number }>): string {
  return [...reasons.values()]
    .sort((x, y) => y.n - x.n)
    .map(({ reason, n }) => reason.words(n))
    .join(', ');
}

/** Count the picked photos one action leaves alone, by reason. */
export function tallyReasons<T>(items: readonly T[], reasonOf: (item: T) => SkipReason | null): Map<string, { reason: SkipReason; n: number }> {
  const out = new Map<string, { reason: SkipReason; n: number }>();
  for (const it of items) {
    const r = reasonOf(it);
    if (!r) continue;
    const had = out.get(r.key);
    out.set(r.key, { reason: r, n: (had?.n ?? 0) + 1 });
  }
  return out;
}

/** One bar button's plan: the photos it acts on out of all the picked ones. */
export type BulkAction<K extends string, T> = { key: K; label: string; can: T[]; total: number };

/**
 * THE ONE LINE ABOVE THE BAR — why the rest are left alone (owner: "each action counts the photos it can act on, and
 * one line says why the others were skipped"). Null when every drawn action takes every picked photo.
 *   · every photo some button skips is one only Save takes → "2 can only be saved: 1 Event Hub file, 1 from Lumière Studio."
 *   · otherwise → "3 are left alone by some buttons: 2 hidden, 1 Event Hub file."
 * `reasonOf` names why a photo is left alone; the words are the screen's (`lib/memories-select.ts`, the Library's).
 */
export function whyLine<T>(
  items: readonly T[],
  actions: readonly BulkAction<string, T>[],
  idOf: (item: T) => string,
  reasonOf: (item: T) => SkipReason,
  saveKey = 'save',
): string | null {
  const sets = actions.map((a) => ({ key: a.key, ids: new Set(a.can.map(idOf)) }));
  const skipped = items.filter((it) => sets.some((s) => !s.ids.has(idOf(it))));
  if (skipped.length === 0) return null;
  const save = sets.find((s) => s.key === saveKey) ?? null;
  const others = sets.filter((s) => s.key !== saveKey);
  const onlySave =
    save !== null && others.length > 0 && skipped.every((it) => save.ids.has(idOf(it)) && others.every((s) => !s.ids.has(idOf(it))));
  const list = reasonList(tallyReasons(skipped, reasonOf));
  const n = skipped.length;
  // One button only (the Library wall's Save): the reasons themselves are the line. So too when no button saves and
  // every button leaves the SAME photos alone (the Portfolio's Move to group · Delete): "1 is in the Santos – Dela Cruz
  // wedding’s files." — the owner's one plain line.
  if (sets.length === 1) return `${list}.`;
  if (save === null && skipped.every((it) => sets.every((s) => !s.ids.has(idOf(it))))) return `${list}.`;
  return onlySave ? `${formatCount(n)} can only be saved: ${list}.` : `${formatCount(n)} ${n === 1 ? 'is' : 'are'} left alone by some buttons: ${list}.`;
}
