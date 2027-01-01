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
 * 🧭 A JUMP TO A PART OF THE PAGE IS AN ENTRY NEXT KNOWS (1 Jan 2027: a photo picked under two sheets was gone after
 * "Looks good"). Next writes its mark (`__NA`) and its tree on each entry it makes, and copies both onto each one we push,
 * from the entry we stand on. A jump (`location.hash`, a plain `#` link) is the browser's own entry and has no state at
 * all, so:
 *   · a layer's entry pushed over it had no mark either, and a step back onto it (the layer above closing) made Next load
 *     the whole page again, with everything typed or picked on it (`onPopState`, app-router.js);
 *   · a Back from another page onto the jump itself moved the address and left the other page on the screen.
 * So a jump's entry is given the mark and the tree of the page it is on, both together and never one without the other:
 * the ones last seen on an entry of Next's at this same address. None seen: it is left as the browser made it.
 */
const TREE = '__PRIVATE_NEXTJS_INTERNALS_TREE';
export type NextEntry = { page: string; state: Record<string, unknown> };

/** What to remember of the entry we stand on: Next's mark and tree, or nothing when it has not both (pure). `page` is
 *  the path AND the search: another `?tab=` is another tree. */
export function nextEntryOf(state: unknown, page: string): NextEntry | null {
  const st = state as Record<string, unknown> | null;
  return st?.__NA && st[TREE] ? { page, state: { __NA: st.__NA, [TREE]: st[TREE] } } : null;
}

/** The state to write on a jump's empty entry, or null to leave the entry alone (pure). */
export function jumpTakes(state: unknown, page: string, seen: NextEntry | null): Record<string, unknown> | null {
  return state == null && seen?.page === page ? seen.state : null;
}

let seenEntry: NextEntry | null = null;
function knowThisEntry() {
  const page = window.location.pathname + window.location.search;
  const own = nextEntryOf(window.history.state, page);
  if (own) seenEntry = own;
  const takes = jumpTakes(window.history.state, page, seenEntry);
  // The browser's own call: the state only. No address, no scroll, no focus, and the router draws nothing.
  if (takes) History.prototype.replaceState.call(window.history, takes, '');
}
// Read where a layer's owner is drawn, and at each press (a jump follows one); `hashchange` comes right after the jump.
if (typeof window !== 'undefined') {
  window.addEventListener('click', knowThisEntry, true);
  window.addEventListener('hashchange', knowThisEntry);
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
 * Back closed a layer stacked over it (`over`), and this one stays up. Nor when it landed on a layer that is open ABOVE
 * this one (walk 30 Dec 2026: a page risen over the chat → a sheet → a question; answering the question landed on the
 * sheet's entry, the risen page took that for its own Back and closed under both, and what was answered was not sent).
 * `open` = the layers up now, lowest first.
 */
export function layerPopCloses(state: unknown, id: string, open: readonly string[] = []): boolean {
  const held = layerHolder(state);
  if (held === id) return false;
  const mine = open.indexOf(id);
  return mine < 0 || typeof held !== 'string' || open.indexOf(held) < mine;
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
 * 🔖 THE ROUTER'S OWN REWRITE KEEPS THE LAYER'S MARK (walk, 24 Dec 2026). A save that refreshes the page makes Next
 * rewrite the entry on top with ITS state alone (`__NA`). The mark went with it, so the ✕ (or Done, or Save) that closed
 * the layer no longer knew the entry as its own and left it behind: after a save in an Event Hub editor the couple's Back
 * did nothing, once for each. The state to write (pure): the router's, with the mark put back.
 */
export function keepMark(current: unknown, next: unknown): unknown {
  const held = layerHolder(current);
  const st = next as Record<string, unknown> | null;
  if (!held || !st || !st.__NA || layerHolder(st)) return next;
  return { ...st, [MARK]: held };
}

/**
 * Puts `keep` under every rewrite of the entry that stays on its address; the returned call takes it off again. A
 * rewrite to another address is a move, and leaves both the mark and the guard's key (`use-back-asks.ts`) behind.
 */
export function keepThroughRewrites(keep: (current: unknown, next: unknown) => unknown): () => void {
  const before = window.history.replaceState;
  let on = true;
  const kept: typeof before = function (this: History, data, unused, url) {
    const stays = url == null || new URL(url, window.location.href).href === window.location.href;
    return before.call(window.history, on && stays ? keep(window.history.state, data) : data, unused, url);
  };
  window.history.replaceState = kept;
  return () => {
    on = false;
    // Someone wrapped it after us: theirs stays, ours only passes through.
    if (window.history.replaceState === kept) window.history.replaceState = before;
  };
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

/**
 * ⏳ A LAYER THAT OPENS WHILE ANOTHER'S STEP BACK IS STILL ON ITS WAY WAITS FOR IT TO LAND (walk, 24 Dec 2026). The Maker's
 * Pages list closes and picks the scene a moment later: `history.back()` was already asked for, its `popstate` had not
 * come, and the scene's toolbar took over the entry that was about to go. The pop then closed the toolbar too: the page
 * moved to the scene and nothing was selected, on most taps. The browser gives no promise for a step back, so this is
 * ours: the next `popstate` lands it, or `STEP_LANDS_MS` if none comes.
 */
const STEP_LANDS_MS = 600;
let stepAsked = false;
const afterStep = new Set<() => void>();
export function stepBack() {
  stepAsked = true;
  let timer = 0;
  const landed = () => {
    window.clearTimeout(timer);
    window.removeEventListener('popstate', onPop);
    stepAsked = false;
    const waiting = [...afterStep];
    afterStep.clear();
    waiting.forEach((open) => open());
  };
  /* One tick on, so every layer listening to this same pop has heard it first. */
  const onPop = () => window.setTimeout(landed, 0);
  timer = window.setTimeout(landed, STEP_LANDS_MS);
  window.addEventListener('popstate', onPop, { once: true });
  window.history.back();
}
/** Run now, or once the step back on its way has landed. Returns the call that takes it back. */
export function onceStepLands(open: () => void): () => void {
  if (!stepAsked) {
    open();
    return () => undefined;
  }
  afterStep.add(open);
  return () => void afterStep.delete(open);
}

/**
 * 🚪 LEAVE ONCE THE LAYER THAT ASKED IS GONE (walk, 24 Dec 2026: ✕ in the Event Hub → "Save your 5 changes?" → Save closed
 * the question and stayed in the Maker). A question that closes and then moves the page raced its own step back: the
 * Back landed after the router's push and undid it. Call `go` from the press; it runs after the layer's clean-up (one
 * tick) has asked for its step and that step has landed.
 */
export function goOnceLayerCloses(go: () => void): void {
  window.setTimeout(() => onceStepLands(go), 30);
}

/** Step back through the layer's entry — unless a link press is taking the page elsewhere; then only drop the mark. */
function closeStep(id: string): boolean {
  const st = window.history.state as Record<string, unknown> | null;
  const step = layerCloseStep(st, id, leaving());
  if (step === 'back') {
    keepScrollThroughStep();
    stepBack();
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

/** True when the entry took the mark now: the page is a step just made, not one stepped back to. */
export function markEntryForOpenLayer(): boolean {
  if (typeof window === 'undefined') return false;
  const next = entryMarkFor(window.history.state, openLayers);
  if (next) window.history.replaceState(next, '');
  return next !== null;
}

let letMarksGo: (() => void) | null = null;
const layerUp = (id: string) => {
  if (!openLayers.includes(id)) openLayers.push(id);
  letMarksGo ??= keepThroughRewrites(keepMark);
};
const layerDown = (id: string) => {
  const i = openLayers.indexOf(id);
  if (i >= 0) openLayers.splice(i, 1);
  if (openLayers.length > 0) return;
  letMarksGo?.();
  letMarksGo = null;
};

export function useBackCloses(open: boolean, onClose: () => void, { over: overAsked = false }: { over?: boolean } = {}): () => void {
  /* 🪪 RW-146 (re-walk 14 Nov 2026): each layer marks the entry with ITS OWN id. A screen that is swapped for another
     (a Maker's loading screen → the loaded one) hands the entry over: the new layer finds it marked and claims it, so
     the old layer's deferred clean-up sees it is no longer the holder and does NOT step back — which used to close the
     new layer about a second after it opened. Only the current holder ever steps back through the entry. */
  const id = useRef(`layer-${++nextLayer}`);
  const pushed = useRef(false);
  /** When this layer last asked for its own step back; null once it is open anew. */
  const askedAt = useRef<number | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    if (!open) return;
    watchPresses();
    const mine = id.current;
    const takeEntry = () => {
      knowThisEntry();
      const st = window.history.state as Record<string, unknown> | null;
      /* React's dev double-effect must not stack two entries for one opening. */
      // An entry another layer marked (the screen this one replaced) is taken over, so that layer's clean-up leaves it be.
      // Over a layer still up → stack; over one already closing (a swap) → take its entry over.
      const over = layerStacks(st, new Set(openLayers), overAsked);
      const step = layerOpens(st, id.current, over);
      if (step && 'push' in step) window.history.pushState(step.push, '');
      else if (step) window.history.replaceState(step.replace, '');
      askedAt.current = null;
      pushed.current = true;
      layerUp(mine);
    };
    const letWaitGo = onceStepLands(takeEntry);
    const onPop = () => {
      if (!pushed.current) return;
      if (!layerPopCloses(window.history.state, id.current, openLayers)) return;
      pushed.current = false;
      layerDown(mine);
      closeRef.current();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      letWaitGo();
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
    knowThisEntry();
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
    /* A second press before the step back has landed asks for nothing: it would step back once more and close the layer
       under this one too (a double tap on a question's answer took the sheet with it). */
    if (askedAt.current !== null && performance.now() - askedAt.current < STEP_LANDS_MS) return;
    askedAt.current = performance.now();
    if (pushed.current) {
      /* Back through our own entry — `popstate` above then closes the layer. A link press leaving the page only drops
         the mark (no popstate follows), so the layer is closed here instead. */
      if (closeStep(id.current)) return;
      pushed.current = false;
    }
    closeRef.current();
  }, []);
}
