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
 *      Quick on Settle (`PageEnter`) — the house "a skeleton finishes Quick 200" — instead of popping.
 *
 * Reduced motion: no entrance runs, so every wait resolves at once and nothing fades.
 * 🔒 app/_components/nav/a-page-arrives-in-one-piece.test.ts
 */

import { useEffect, useState } from 'react';
import { EASE_SETTLE, QUICK_MS } from '@/lib/motion-table';

/** Which entrance the arriving page plays. `slide` — a View Transition is already moving it, so it plays none. */
export type Entrance = 'rise' | 'push-fwd' | 'push-back' | 'slide';

/* ── 1 · THE NEXT PAGE'S ENTRANCE, NOTED AT THE TAP, TAKEN BY THE PAGE THAT ARRIVES ───────────────────────────────── */

/** A mark nobody took (the tap did not navigate) is dropped after this long — a WAIT, not a speed. */
export const PUSH_STALE_MS = 4000;

let nextPush: { dir: 'fwd' | 'back'; at: number } | null = null;

/** The push listener's note: the next page to arrive comes from the right (`fwd`) or the left (`back`). */
export function notePush(dir: 'fwd' | 'back' | null): void {
  nextPush = dir ? { dir, at: Date.now() } : null;
}

/**
 * Read by the arriving page's wrapper on its FIRST render — the one moment it is decided. A slide in flight wins (the
 * slide is the entrance); otherwise a fresh push note; otherwise the plain rise. It does not consume the note, so a
 * render React throws away cannot steal it from the one it keeps; `PageEnter` clears it once mounted (`clearPush`).
 */
export function takeEntrance(): Entrance {
  if (typeof document === 'undefined') return 'rise';
  if (document.documentElement.dataset.snNavDir) return 'slide';
  if (nextPush && Date.now() - nextPush.at < PUSH_STALE_MS) return nextPush.dir === 'fwd' ? 'push-fwd' : 'push-back';
  return 'rise';
}

export function clearPush(): void {
  nextPush = null;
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
