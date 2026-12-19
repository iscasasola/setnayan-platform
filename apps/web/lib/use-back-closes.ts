'use client';

import { useCallback, useEffect, useRef } from 'react';

/**
 * ← THE PHONE'S BACK CLOSES THE LAYER, NOT THE PAGE.
 *
 * Owner 2026-10-24, on a gift QR that opened as a bare picture: *"when i opened the QR Code, there is no way to go
 * back."* A picture opened IN PLACE over the Event Hub must be dismissed the way a phone dismisses things — Back
 * (Android's button, iOS's edge swipe, the browser's ←, the app shell's hardware back, which `native-bridge.tsx`
 * turns into `history.back()`).
 *
 * This is the shape `theme-preview-overlay.tsx` already shipped (owner 2026-09-28, "no way of getting back"), lifted
 * so every viewer shares ONE copy instead of a hand-rolled one each:
 *
 *   · opening pushes ONE history entry of our own, with the same address — Next's router copies its own state into it
 *     (its `pushState` patch), so stepping back restores the page without a reload and without moving the Hub's tab
 *     (`?tab=` is untouched);
 *   · `popstate` (Back) closes the layer;
 *   · every OTHER way out (✕, Escape, a tap outside, swipe-down) calls the returned `close`, which steps back through
 *     the entry we pushed — so Back never has to be pressed twice, and never lands on a dead entry later.
 *
 * Mount = open: call it from a component that exists only while the layer is up, or pass `open`.
 */
const MARK = 'snLayer';

/** Who holds the entry on top — a layer's id, `true` (an entry marked before ids), or nothing. */
/** The layer id marked on a history state (pure — `the-layer-back-is-owned.test.ts`). */
export function layerHolder(state: unknown): unknown {
  return (state as Record<string, unknown> | null)?.[MARK];
}

/**
 * What a layer does to the history when it opens (pure): push its own entry when none is marked; take over an entry
 * another layer marked (the screen it replaced); nothing when the entry is already its own (React's dev double-effect).
 */
export function layerOpens(
  state: unknown,
  id: string,
  over = false,
): { push: Record<string, unknown> } | { replace: Record<string, unknown> } | null {
  const st = (state ?? {}) as Record<string, unknown>;
  const held = st[MARK];
  if (!held) return { push: { ...st, [MARK]: id } };
  // ✋ A layer opened OVER another (select mode inside a risen screen) stacks its own entry: taking the screen's over
  // would let one Back close both.
  if (held !== id) return over ? { push: { ...st, [MARK]: id } } : { replace: { ...st, [MARK]: id } };
  return null;
}

/**
 * 🪜 OPENED OVER A LAYER THAT IS STILL UP STACKS (QA 15 Dec 2026, PR #9106). The take-over above is for a SWAP — the
 * layer that held the entry is closing in the same breath (its clean-up has run) and this one stands in its place. A
 * layer whose holder is still OPEN was opened over it (a confirm over a sheet, a sheet over a pop-up, a card over a
 * risen screen): it stacks its own entry, whether or not its caller said `over`, so Back closes only the top one.
 * Pure: the entry's holder against the layers open now.
 */
export function layerStacks(state: unknown, open: ReadonlySet<unknown>, over = false): boolean {
  return over || open.has(layerHolder(state));
}


/**
 * Whether a `popstate` closes this layer (pure): not when the entry it landed on is still this layer's own — then the
 * Back closed a layer stacked over it (`over`), and this one stays up.
 */
export function layerPopCloses(state: unknown, id: string): boolean {
  return layerHolder(state) !== id;
}

/** Whether a layer's clean-up may step back through the entry on top: only while that layer still holds it (pure). */
export function layerMayStepBack(state: unknown, id: string): boolean {
  return layerHolder(state) === id;
}

/**
 * A URL rewrite made WHILE a layer is up (a page risen over the chat switches to another) must not wipe that layer's
 * mark off the entry — or the layer could no longer tell the entry is its own. The state to write: the mark alone
 * (Next's router adds its own keys to a state it is handed), or null when no layer holds the entry (pure).
 */
export function keepLayerMark(state: unknown): Record<string, unknown> | null {
  const held = layerHolder(state);
  return held ? { [MARK]: held } : null;
}

/**
 * 🔗 A PRESS ON A LINK THAT LEAVES THIS PAGE (live fault 30 Nov 2026, build 1f7be94: Home's event card menu →
 * "Open Dashboard" closed the sheet and went nowhere). A sheet whose row is a link closes on the same press that
 * navigates. Its clean-up used to step back through the layer's entry one tick later — and the slides
 * (`bar-set-slide.tsx`, `nav-slide-controller.tsx`) start `router.push` a frame later still, inside the View Transition.
 * The Back landed first, its popstate RESTORE cancelled the push, the address never moved, and the slide's 1.2 s valve
 * called `skipTransition()` ("AbortError: Transition was skipped"). A plain `<Link>` and a whole-page `<a>` race it too.
 *
 * So the press is noted here (window, capture phase, whatever a slide then prevents — it still navigates), and a
 * layer closing within `LEAVING_MS` of it does NOT step back: it takes its mark off the entry instead and lets the
 * navigation push the next page. The price is one same-address entry under the new page; a navigation that never
 * happens is the fault this fixes. Pure: `pressLeavesPage`, `layerCloseStep` (`a-link-in-a-layer-still-navigates.test.ts`).
 */
const LEAVING_MS = 600;
let leavingAt = Number.NEGATIVE_INFINITY;
let pressWatched = false;

/** Whether a plain press on this anchor leaves the page it is on (pure). */
export function pressLeavesPage(
  a: { href: string; target?: string | null; download?: boolean },
  here: { href: string },
  press: { button: number; meta?: boolean; ctrl?: boolean; shift?: boolean; alt?: boolean },
): boolean {
  if (press.button !== 0 || press.meta || press.ctrl || press.shift || press.alt) return false;
  if (a.download || (a.target && a.target !== '_self')) return false;
  let to: URL;
  let from: URL;
  try {
    from = new URL(here.href);
    to = new URL(a.href, from);
  } catch {
    return false;
  }
  if (to.protocol !== 'http:' && to.protocol !== 'https:') return false;
  // Only the hash moving is not leaving: the layer's own Back is still the right way out.
  return !(to.origin === from.origin && to.pathname === from.pathname && to.search === from.search);
}

/** What a layer closing does to the history (pure): step back through its own entry, take its mark off, or nothing. */
export function layerCloseStep(state: unknown, id: string, leaving: boolean): 'back' | 'strip' | null {
  if (!layerMayStepBack(state, id)) return null;
  return leaving ? 'strip' : 'back';
}

function watchPresses() {
  if (pressWatched || typeof window === 'undefined') return;
  pressWatched = true;
  window.addEventListener(
    'click',
    (e) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a) return;
      const leaves = pressLeavesPage(
        { href: a.href, target: a.target, download: a.hasAttribute('download') },
        { href: location.href },
        { button: e.button, meta: e.metaKey, ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey },
      );
      if (leaves) leavingAt = performance.now();
    },
    true,
  );
}

/**
 * 🔗 THE SAME, FOR A NAVIGATION MADE IN CODE (QA 15 Dec 2026): a pop-up row that closes the pop-up and then calls
 * `router.push` / `router.replace` (the admin palette, a gift's "Redeem") has no link press to note. Call this just
 * before closing: the layer then drops its mark instead of stepping back, and the navigation is not undone by a Back.
 */
export function markLeaving(): void {
  if (typeof performance !== 'undefined') leavingAt = performance.now();
}

const leaving = () => typeof performance !== 'undefined' && performance.now() - leavingAt < LEAVING_MS;

/**
 * 📜 A STEP BACK WE MAKE OURSELVES KEEPS THE PAGE WHERE IT IS (QA 15 Dec 2026). The browser restores the scroll it saved
 * on the entry below — where the page stood when the layer OPENED — just after the `popstate`. Under a locked pop-up that
 * is the same place; under one that leaves the page live (a tour that scrolled its steps into view, a menu, a peek) it
 * would jump the page back. So the scroll at the moment of the step is put back once the browser has restored its own.
 */
/**
 * 🔒 …BUT NOT WHILE THE PAGE IS LOCKED (found 16 Dec 2026 on the merge of this change: a Sheet closed with ✕ on a
 * scrolled page jumped to the top). A locked pop-up pins the body (`position: fixed; top: -scrollY`, lib/overlay-lock.ts),
 * so `window.scrollY` reads 0 for as long as it is up — a ✕ steps back BEFORE the lock lifts, the 0 was taken for the
 * page's place, and it was "put back" after the unlock had already restored the real one. Under a lock the lock owns the
 * place and restores it itself; this only acts for a layer that leaves the page live, at both ends of the step.
 * Pure: where to scroll once the step has landed, or null to leave the page be.
 */
export function scrollToKeep(
  atStep: { x: number; y: number; locked: boolean },
  landed: { x: number; y: number; locked: boolean },
): { left: number; top: number } | null {
  if (atStep.locked || landed.locked) return null;
  if (Math.abs(landed.x - atStep.x) <= 1 && Math.abs(landed.y - atStep.y) <= 1) return null;
  return { left: atStep.x, top: atStep.y };
}

const pageLocked = () => document.documentElement.dataset.overlayLocked !== undefined;

function keepScrollThroughStep() {
  const atStep = { x: window.scrollX, y: window.scrollY, locked: pageLocked() };
  if (atStep.locked) return;
  const onPop = () => {
    window.removeEventListener('popstate', onPop);
    window.requestAnimationFrame(() => {
      const to = scrollToKeep(atStep, { x: window.scrollX, y: window.scrollY, locked: pageLocked() });
      if (to) window.scrollTo({ ...to, behavior: 'instant' as ScrollBehavior });
    });
  };
  window.addEventListener('popstate', onPop);
}

/** Step back through the layer's entry — unless a link press is taking the page elsewhere; then only drop the mark. */
function closeStep(id: string): boolean {
  const st = window.history.state as Record<string, unknown> | null;
  const step = layerCloseStep(st, id, leaving());
  if (step === 'back') {
    keepScrollThroughStep();
    window.history.back();
  }
  else if (step === 'strip') {
    const { [MARK]: _mark, ...rest } = st ?? {};
    window.history.replaceState(rest, '');
  }
  return step === 'back';
}

let nextLayer = 0;

/**
 * 🔖 A PAGE THAT STEPS TO ANOTHER ADDRESS INSIDE AN OPEN LAYER (the Toolkit's shelf → a widget's page, in the Toolkit's
 * one full screen — owner 15 Dec 2026, *"like settings with a full screen interface"*). The router's push writes a new
 * entry WITHOUT the layer's mark, so a Back onto it would read as "left the layer" and close the whole screen instead
 * of stepping one page back. The page that arrived calls this once it is drawn: the entry on top takes the mark of the
 * layer that is open (the last one opened and still up), if it has none. No layer open, or already marked: nothing.
 * Pure half: `entryMarkFor`. 🔒 lib/a-step-inside-a-layer-keeps-it-open.test.ts
 */
const openLayers: string[] = [];

/** The state to write so the entry on top belongs to the open layer, or null to leave it alone (pure). */
export function entryMarkFor(state: unknown, open: readonly string[]): Record<string, unknown> | null {
  const top = open[open.length - 1];
  if (!top || layerHolder(state)) return null;
  return { ...((state ?? {}) as Record<string, unknown>), [MARK]: top };
}

export function markEntryForOpenLayer(): void {
  if (typeof window === 'undefined') return;
  const next = entryMarkFor(window.history.state, openLayers);
  if (next) window.history.replaceState(next, '');
}

const layerUp = (id: string) => {
  if (!openLayers.includes(id)) openLayers.push(id);
};
const layerDown = (id: string) => {
  const i = openLayers.indexOf(id);
  if (i >= 0) openLayers.splice(i, 1);
};

export function useBackCloses(open: boolean, onClose: () => void, { over: overAsked = false }: { over?: boolean } = {}): () => void {
  /* 🪪 RW-146 (re-walk 14 Nov 2026): each layer marks the entry with ITS OWN id. A screen that is swapped for another
     (a Maker's loading screen → the loaded one) hands the entry over: the new layer finds it marked and claims it, so
     the old layer's deferred clean-up sees it is no longer the holder and does NOT step back — which used to close the
     new layer about a second after it opened. Only the current holder ever steps back through the entry. */
  const id = useRef(`layer-${++nextLayer}`);
  const pushed = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    if (!open) return;
    watchPresses();
    const st = window.history.state as Record<string, unknown> | null;
    /* React's dev double-effect must not stack two entries for one opening. */
    // An entry another layer marked (the screen this one replaced) is taken over, so that layer's clean-up leaves it be.
    // Over a layer still up → stack; over one already closing (a swap) → take its entry over.
    const over = layerStacks(st, new Set(openLayers), overAsked);
    const step = layerOpens(st, id.current, over);
    if (step && 'push' in step) window.history.pushState(step.push, '');
    else if (step) window.history.replaceState(step.replace, '');
    pushed.current = true;
    const mine = id.current;
    layerUp(mine);
    const onPop = () => {
      if (!pushed.current) return;
      if (!layerPopCloses(window.history.state, id.current)) return;
      pushed.current = false;
      layerDown(mine);
      closeRef.current();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      layerDown(mine);
      /* 🧹 CLOSED BY ITS OWNER, NOT BY BACK — a sheet whose `open` prop went false (a Save, a Cancel the caller wired
         itself). Take our entry off so the next Back leaves the page as it should. Deferred one tick (React's dev
         double-effect), and only while our entry is still the top one. */
      window.setTimeout(() => {
        if (openRef.current || !pushed.current) return;
        pushed.current = false;
        closeStep(id.current);
      }, 0);
    };
  }, [open, overAsked]);

  /* 🧹 UNMOUNTED WITHOUT BEING CLOSED — the photo it showed went away under it ("Not me" took the tag off and the list
     redrew), so nobody stepped back through our entry. Take it off now, or the guest's next Back would do nothing.
     Deferred one tick so React's dev double-effect (unmount → mount at once) is not mistaken for a real unmount. */
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      window.setTimeout(() => {
        if (alive.current || !pushed.current) return;
        pushed.current = false;
        closeStep(id.current);
      }, 0);
    };
  }, []);

  return useCallback(() => {
    if (pushed.current) {
      /* Back through our own entry — `popstate` above then closes the layer. A link press leaving the page only drops
         the mark (no popstate follows), so the layer is closed here instead. */
      if (closeStep(id.current)) return;
      pushed.current = false;
    }
    closeRef.current();
  }, []);
}
