/**
 * page-arrival.ts — A PAGE ARRIVES IN ONE PIECE (owner, 9 Dec 2026: *"when we transfer to a different page, there seems
 * to be an inconsistent transition where some elements load on screen when the transition to that hasn't finished
 * yet."*).
 *
 * A page change has ONE entrance, and it belongs to the page that is arriving:
 *   · a tab press — the View Transition slide (`NavSlideController`, `BarSetSlide`, Picture leads);
 *   · any other link — the shell template's own rise or push (`PageEnter`, `.sn-page-enter`).
 *
 * THE RULE, three parts, one per thing that used to escape:
 *   1. The entrance is decided ONCE, by the page that arrives, when it mounts (`takeEntrance`). Nothing on <html> may
 *      re-time a page that is already on screen: the old `html[data-sn-push]` mark re-started the LEAVING page's
 *      entrance at the tap and then, cleared on a timer, a second entrance on the page that had just landed; and
 *      `html:active-view-transition` turned the template's rise off for the slide and back ON when it ended, so every
 *      tab press faded the page in a second time after it had slid.
 *   2. A layer the page draws into <body> (a thumb row, a pay bar, a tour, a gift) is outside the element that moves,
 *      so it cannot ride the entrance. It WAITS for it (`whenPageArrived` / `afterPageArrives` / `usePageArrived`)
 *      and then makes its own entrance — never on the first frame while the page is still at opacity 0.
 *   3. Content that streams in after the page mounted (a `loading.tsx` skeleton giving way to the page) fades in at
 *      Quick on Settle (`PageEnter`) — the house "a skeleton finishes Quick 200" — instead of popping. But ONLY then
 *      (`streamedSwap`, 10 Dec 2026): a swap while the page is still arriving rides that one entrance, and a swap
 *      from the page's own kept copy (`data-page-copy`) is the same page, updated in place. Fading those in from 0
 *      was a second and third arrival — and an opacity-0 frame held across the long task that draws a big page
 *      (the Guest list) painted a blank page for a second before the late fade.
 *
 * Reduced motion: no entrance runs, so every wait resolves at once and nothing fades.
 * 🔒 app/_components/nav/a-page-arrives-in-one-piece.test.ts
 */

import { useEffect, useState } from 'react';
import { EASE_SETTLE, QUICK_MS } from '@/lib/motion-table';

/** Which entrance the arriving page plays. `slide` — a View Transition is already moving it, so it plays none. */
export type Entrance = 'rise' | 'push-fwd' | 'push-back' | 'slide' | 'tab-fwd' | 'tab-back';

/* ── 1 · THE NEXT PAGE'S ENTRANCE, NOTED AT THE TAP, TAKEN BY THE PAGE THAT ARRIVES ───────────────────────────────── */

/** A mark nobody took (the tap did not navigate) is dropped after this long — a WAIT, not a speed. */
export const PUSH_STALE_MS = 4000;

let nextPush: { dir: 'fwd' | 'back'; at: number } | null = null;

/** The push listener's note: the next page to arrive comes from the right (`fwd`) or the left (`back`). */
export function notePush(dir: 'fwd' | 'back' | null): void {
  nextPush = dir ? { dir, at: Date.now() } : null;
}

/**
 * ↔ A TAB WHOSE PAGE LANDED AFTER THE SHAPE BUDGET (10 Dec 2026): the slide was let go so the old page never froze;
 * the page that lands comes in from the tab's side instead. A route can take a phone network seconds, so this note
 * lives longer than a push's. 🔒 app/_components/nav/a-tap-answers-at-once.test.ts
 */
export const TAB_STALE_MS = 30_000;

/**
 * ⏱ THE SHAPE BUDGET (owner 10 Dec 2026, on his phone: *"pressing a button is not realtime. there is like a 1 second
 * delay"* · *"facebook's buttons responds instantaneously"*). The longest any tab's slide may hold the old frame still:
 * about a frame on a slow phone, for the new page's SHAPE (its prefetched `loading.tsx`, its kept copy, a cached page)
 * to be on screen. The slides used to hold for the ROUTE (600 ms for a tab, 1.2 s for a bar-set change), and on a
 * phone network the route almost never came that fast, so nothing moved for about a second. Past the budget the slide
 * is let go (the old page stays live, never frozen) and the page comes in from the tab's side when it lands
 * (`noteTabArrival`). A WAIT, not a speed. Held by `NavSlideController` and `BarSetSlide`.
 */
export const SHAPE_BUDGET_MS = 100;
let nextTab: { dir: 'fwd' | 'back'; at: number } | null = null;
export function noteTabArrival(dir: 'fwd' | 'back' | null): void {
  nextTab = dir ? { dir, at: Date.now() } : null;
}

/**
 * Read by the arriving page's wrapper on its FIRST render — the one moment it is decided. A slide in flight wins (the
 * slide is the entrance); otherwise a fresh push note; otherwise the plain rise. It does not consume the note, so a
 * render React throws away cannot steal it from the one it keeps; `PageEnter` clears it once mounted (`clearPush`).
 */
export function takeEntrance(): Entrance {
  if (typeof document === 'undefined') return 'rise';
  if (document.documentElement.dataset.snNavDir) return 'slide';
  if (nextTab && Date.now() - nextTab.at < TAB_STALE_MS) return nextTab.dir === 'fwd' ? 'tab-fwd' : 'tab-back';
  if (nextPush && Date.now() - nextPush.at < PUSH_STALE_MS) return nextPush.dir === 'fwd' ? 'push-fwd' : 'push-back';
  return 'rise';
}

export function clearPush(): void {
  nextPush = null;
  nextTab = null;
}

/* ── 2 · LAYERS DRAWN INTO <body> WAIT FOR THE ENTRANCE ───────────────────────────────────────────────────────────── */

const slides = new Set<Promise<unknown>>();

/** A View Transition that moves the page: the arrival lasts until it has finished. */
export function holdArrival(finished: Promise<unknown>): void {
  const p = finished.catch(() => undefined);
  slides.add(p);
  void p.finally(() => slides.delete(p));
}

/**
 * Resolves once the arriving page's entrance has finished: every running slide, and every running `.sn-page-enter`
 * animation (read off the element itself, so the push, the rise and any later name all count). Nothing running → at
 * once. A cancelled entrance (a second tap) counts as finished. Server → at once.
 */
export function whenPageArrived(): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  const waits: Promise<unknown>[] = [...slides];
  for (const el of Array.from(document.querySelectorAll('.sn-page-enter'))) {
    for (const a of el.getAnimations()) if (a.playState !== 'finished') waits.push(a.finished);
  }
  if (!waits.length) return Promise.resolve();
  return Promise.allSettled(waits).then(() => undefined);
}

/**
 * The one way a <body> layer starts its own entrance: after the page has arrived, and then two frames, so the layer's
 * resting "off" state has been painted and its CSS transition runs (the two-frame wait the thumb rows always had).
 * Returns a cancel for the effect's cleanup.
 */
export function afterPageArrives(show: () => void): () => void {
  let live = true;
  let f1 = 0;
  let f2 = 0;
  void whenPageArrived().then(() => {
    if (!live) return;
    f1 = requestAnimationFrame(() => {
      f2 = requestAnimationFrame(() => live && show());
    });
  });
  return () => {
    live = false;
    cancelAnimationFrame(f1);
    cancelAnimationFrame(f2);
  };
}

/**
 * The one small arrival: opacity 0 → 1 at Quick on Settle — a layer with no entrance of its own once the page has
 * arrived, or content streaming into a page that already has. Opacity only and `backwards`: nothing is held after it,
 * so no `position: fixed` child is ever unpinned. Reduced motion: nothing.
 */
export function fadeIn(el: Element): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: QUICK_MS, easing: EASE_SETTLE, fill: 'backwards' });
}

/* ── 2b · A PAGE THAT ANSWERS TO ITS QUERY LANDS WHEN ITS OWN PageEnter MOUNTS ──────────────────────────────────────── */
/*
 * A tab that keeps the path (the account home's `?seg=` sections) commits no new pathname, so the slide cannot wait
 * for one. Its arrival is the page's own entrance wrapper mounting: Home keys a `PageEnter` by section
 * (`HomeSegBody`), and every `PageEnter` reports its first effect here. 🔒 app/_components/nav/home-tabs-move-like-event-tabs.test.ts
 */
const mountWaiters = new Set<() => void>();

/** Called once by every `PageEnter`, after its first commit. */
export function notePageMounted(): void {
  const now = [...mountWaiters];
  mountWaiters.clear();
  for (const w of now) w();
}

/** Resolves at the next `PageEnter` mount. The caller bounds the wait (the slide's hold). */
export function whenNextPageMounts(): Promise<void> {
  return new Promise((resolve) => mountWaiters.add(resolve));
}

/* ── 3 · A SWAP INSIDE A PAGE THAT IS STILL ARRIVING, OR FROM ITS OWN COPY, IS NOT A SECOND ARRIVAL ──────────────── */

/**
 * 📋 The mark on a loading screen that already draws THE PAGE ITSELF — the host's kept copy (the Guest list's
 * `GuestsLastCopy`, the last-seen page `LastSeenView`). What replaces it is the same page, brought up to date: it is
 * swapped IN PLACE, never faded in again (owner 10 Dec 2026: *"the transition of today to guest has the same issue.
 * where there seems to show a text that does not follow the transition flow"* — measured on prod: the copy, then a
 * blank page, then the fresh page fading in a second time).
 */
export const PAGE_COPY_ATTR = 'data-page-copy';

/** True while the page's one entrance is still playing: a slide in flight, or the wrapper's own rise or push. */
export function isArriving(wrapper: Element): boolean {
  if (slides.size > 0) return true;
  return wrapper.getAnimations().some((a) => a.playState !== 'finished');
}

/**
 * What a swap that streams into an arrived (or arriving) page does — the ONE rule `PageEnter` follows:
 *   · `ride`     — the page is still arriving: the new content is inside the element that moves, so it rides that
 *                  one entrance. A fade of its own would be a second arrival inside the first;
 *   · `in-place` — it replaces the page's own copy: the same page, updated where it stands;
 *   · `fade`     — it replaces a skeleton on a page that has already arrived: a skeleton "finishes Quick 200".
 */
export type StreamedSwap = 'ride' | 'in-place' | 'fade';
export function streamedSwap({ arriving, fromCopy }: { arriving: boolean; fromCopy: boolean }): StreamedSwap {
  if (fromCopy) return 'in-place';
  if (arriving) return 'ride';
  return 'fade';
}

/** Whether a node a swap took out was (or held) the page's own copy. */
export function isPageCopy(n: Node): boolean {
  if (!(n instanceof Element)) return false;
  return n.hasAttribute(PAGE_COPY_ATTR) || n.querySelector(`[${PAGE_COPY_ATTR}]`) !== null;
}

type SwapRecord = { addedNodes: ArrayLike<Node>; removedNodes: ArrayLike<Node> };

/**
 * `PageEnter`'s one answer to a commit that swapped its children (a `loading.tsx` screen giving way to the next one,
 * or to the page). One commit is one batch: what it TOOK OUT decides how what it PUT IN arrives. Only a `fade` fades,
 * and only a new element is ever faded (`seen` keeps the ones already on screen). Returns the answer, for the guard.
 */
export function settleStreamedSwap(
  wrapper: Element,
  records: readonly SwapRecord[],
  seen: Set<Node>,
  fade: (el: Element) => void = fadeIn,
): StreamedSwap {
  const swap = streamedSwap({
    arriving: isArriving(wrapper),
    fromCopy: records.some((r) => Array.from(r.removedNodes).some(isPageCopy)),
  });
  for (const r of records) {
    for (const n of Array.from(r.addedNodes)) {
      if (!(n instanceof Element) || seen.has(n)) continue;
      seen.add(n);
      if (swap === 'fade') fade(n);
    }
  }
  return swap;
}

/**
 * `false` until the page this layer belongs to has arrived. `again` re-arms it: a layer that lives in a LAYOUT (it
 * outlives the page) passes the pathname, so it waits for each new page in turn.
 */
export function usePageArrived(again?: unknown): boolean {
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    setArrived(false);
    return afterPageArrives(() => setArrived(true));
  }, [again]);
  return arrived;
}
