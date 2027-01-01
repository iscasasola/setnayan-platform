'use client';

import { useEffect, useRef } from 'react';
import { keepLayerMark, keepThroughRewrites, knownToNext, layerHolder } from '@/lib/use-back-closes';

/**
 * ← BACK ASKS BEFORE IT LEAVES A MAKER WITH CHANGES WAITING (owner, 10 Dec 2026, drawing PR #8962 frame 6: "Android
 * back and a browser's back raise the same sheet" as ✕). The ✕ asks through `components/leave-ask.tsx`; a phone's Back
 * cannot be held, so while changes wait the page keeps ONE quiet entry of its own on top of itself (the same address,
 * Next's state copied, as `useBackCloses` does). Back pops that entry and the Maker asks instead of leaving.
 *
 * It lives UNDER every layer: the guard's entry carries its own key (`snLeaveAsk`), not the layer mark, so a sheet or a
 * risen editor that opens later PUSHES its entry on top (and copies the key). Closing that layer lands back on an entry
 * with the key: nothing is asked. Only a Back that goes below the guard asks. The guard waits `BACK_ASKS_ARM_MS` before
 * it sets its entry, and never sets it while a layer holds the top entry: a layer's own clean-up may still be stepping
 * back. It is set again once that layer has closed.
 *
 * Done turning the count to 0 takes the entry off again (only while it is still on top and no layer holds it).
 * Pure parts: `backAsksOnPop`, `backAsksMayArm` (🔒 `app/dashboard/[eventId]/launch/_components/the-maker-is-done-and-close.test.ts`).
 */
export const BACK_ASKS_KEY = 'snLeaveAsk';
/** How long the guard waits before it sets its entry: past a layer's one-tick clean-up and its popstate. */
export const BACK_ASKS_ARM_MS = 320;

type HistoryState = Record<string, unknown> | null;

/** What a Back means to the guard (pure): it landed on the guard's own entry or a layer above it ('stay'), or below it ('ask'). */
export function backAsksOnPop(state: unknown, id: string): 'stay' | 'ask' {
  return (state as HistoryState)?.[BACK_ASKS_KEY] === id ? 'stay' : 'ask';
}

/** Whether the guard may set its entry now (pure): not when it is already there, nor while a layer holds the top entry. */
export function backAsksMayArm(state: unknown, id: string): boolean {
  const st = state as HistoryState;
  return st?.[BACK_ASKS_KEY] !== id && !layerHolder(st);
}

/**
 * 🔖 THE ROUTER'S OWN REWRITE KEEPS THE GUARD'S KEY (walk, 24 Dec 2026). A save that refreshes the page makes Next
 * rewrite the entry on top with ITS state alone (`__NA`), and the key was lost with it. Every sheet opened after that
 * copied an entry without the key, so CLOSING one read as leaving: "Save your 5 changes?", with Discard beside it, over
 * a couple who had only added a scene or a photo. The state to write (pure): the router's, with the key put back.
 */
export function keepAskKey(current: unknown, next: unknown): unknown {
  const had = (current as HistoryState)?.[BACK_ASKS_KEY];
  const st = next as HistoryState;
  if (!had || !st || !st.__NA || st[BACK_ASKS_KEY]) return next;
  return { ...st, [BACK_ASKS_KEY]: had };
}

/**
 * The same for a rewrite the page makes ITSELF while it stays put (`?item=` following the editor's tabs): the keys Back
 * reads, without the router's own (it adds those to a state it is handed). Null when the entry carries neither.
 */
export function keepBackKeys(state: unknown): Record<string, unknown> | null {
  const ask = (state as HistoryState)?.[BACK_ASKS_KEY];
  const mark = keepLayerMark(state);
  return ask || mark ? { ...(mark ?? {}), ...(ask ? { [BACK_ASKS_KEY]: ask } : {}) } : null;
}

let nextGuard = 0;

export function useBackAsks(armed: boolean, onBack: () => void): void {
  const id = useRef(`leave-ask-${++nextGuard}`);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const armedRef = useRef(armed);
  armedRef.current = armed;
  const guarded = useRef(false);

  useEffect(() => {
    if (!armed) return;
    /* The guard's own id never changes for this hook; read once, so the deferred cleanup sees the same one. */
    const mine = id.current;
    let timer = 0;
    const letGo = keepThroughRewrites(keepAskKey);
    const arm = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const st = window.history.state as HistoryState;
        if (st?.[BACK_ASKS_KEY] === mine) {
          guarded.current = true;
          return;
        }
        if (!backAsksMayArm(st, mine)) return;
        window.history.pushState({ ...knownToNext(st), [BACK_ASKS_KEY]: mine }, '');
        guarded.current = true;
      }, BACK_ASKS_ARM_MS);
    };
    const onPop = () => {
      if (backAsksOnPop(window.history.state, mine) === 'stay') {
        guarded.current = true;
        return;
      }
      /* A layer closed onto the page before the guard was set: set it now. */
      if (!guarded.current) {
        arm();
        return;
      }
      guarded.current = false;
      onBackRef.current();
    };
    arm();
    window.addEventListener('popstate', onPop);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('popstate', onPop);
      letGo();
      /* Nothing waits any more (Done): take the entry off, so the next Back leaves as it should. Deferred one tick
         (React's dev double-effect); only while the entry is still the top one and no layer stands on it. */
      window.setTimeout(() => {
        if (armedRef.current || !guarded.current) return;
        const st = window.history.state as HistoryState;
        if (st?.[BACK_ASKS_KEY] !== mine || layerHolder(st)) return;
        guarded.current = false;
        window.history.back();
      }, 0);
    };
  }, [armed]);
}
