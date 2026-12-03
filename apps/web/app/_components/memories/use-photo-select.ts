'use client';

/**
 * use-photo-select.ts — ✋ THE ONE SELECT MACHINE for the event Memories grid, the Library wall and the supplier
 * Portfolio (owner 3 Dec 2026, "Approve all" on `prototypes/long_press_select_2026-12-03/`). One hook, never a fork:
 * each screen hands it the ids in the order its grid draws them and spreads `tile(id, open)` on each tile button.
 *
 *   · HOLD about 0.5 s on a photo (`PHOTO_HOLD_MS`): it is ticked and select mode starts. A short tap still opens the
 *     photo, exactly as before. Our own timer on `pointerdown` — never the system long-press.
 *   · A FINGER THAT MOVES about 10 px before the hold fills is a scroll: the hold is dropped. So is a second finger
 *     (pinch zoom stays the grid's), a lift, or the browser's `pointercancel`.
 *   · IN SELECT MODE a tap ticks or unticks; a SIDEWAYS drag picks the run in reading order, dragging back unpicks it,
 *     and holding the finger near the top or bottom edge scrolls while the run grows. The grid keeps
 *     `touch-action: pan-y`, so an up-or-down drag still scrolls.
 *   · DESKTOP: `start()` is the Select button; a click toggles one, shift + click picks everything between.
 *   · LEAVING: Cancel, the back gesture (`useBackCloses`, one history entry of our own) or Esc drops the ticks; an
 *     action that finished calls `done()`.
 *
 * 🔒 RULE R1 (27 Nov): every tile wears `-webkit-touch-callout: none`, and a touch `contextmenu` (Android Chrome's
 * "Download image" after a hold) is cancelled — a desktop right-click is left alone. Nothing here turns selection or
 * the callout back on. `app/_components/memories/the-hold-never-brings-back-the-callout.test.ts`.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { useBackCloses } from '@/lib/use-back-closes';
import { HOLD_SLOP_PX, PHOTO_HOLD_MS, pickedInOrder, rangeIds, toggled, withRun } from '@/lib/photo-select';

/** How near the top or bottom of the screen a run's finger scrolls the grid (the bottom clears the bar and the nav). */
const EDGE_TOP_PX = 96;
const EDGE_BOTTOM_PX = 160;
const EDGE_STEP_PX = 12;

export type SelectTileProps = {
  onPointerDown: (e: PointerEvent<HTMLElement>) => void;
  onPointerMove: (e: PointerEvent<HTMLElement>) => void;
  onPointerUp: (e: PointerEvent<HTMLElement>) => void;
  onPointerCancel: (e: PointerEvent<HTMLElement>) => void;
  onClick: (e: MouseEvent<HTMLElement>) => void;
  onContextMenu: (e: MouseEvent<HTMLElement>) => void;
  'data-select-id': string;
  'data-picked'?: '';
  'data-holding'?: '';
  'aria-pressed'?: boolean;
  style: CSSProperties;
};

export type PhotoSelect = {
  /** Select mode is on (a hold, or the Select button). */
  on: boolean;
  /** The picked ids in the grid's order. */
  picked: string[];
  has: (id: string) => boolean;
  /** The tile a finger is holding right now (its ring fills). */
  holding: string | null;
  /** The Select button / the ⚙ menu's Select: select mode with nothing picked yet. */
  start: () => void;
  /** Cancel · Esc · Back: leave and drop the ticks. */
  cancel: () => void;
  /** An action finished: leave select mode by itself (no separate Done). */
  done: () => void;
  /** Spread on a tile's button. `open` = what a plain tap does outside select mode (null: nothing to open). */
  tile: (id: string, open: (() => void) | null) => SelectTileProps;
};

type Run = { anchor: string; adding: boolean; base: Set<string>; active: boolean };

export function usePhotoSelect(order: readonly string[], { enabled = true }: { enabled?: boolean } = {}): PhotoSelect {
  const [on, setOn] = useState(false);
  const [pickedSet, setPicked] = useState<Set<string>>(() => new Set());
  const [holding, setHolding] = useState<string | null>(null);

  const orderRef = useRef(order);
  orderRef.current = order;
  const pickedRef = useRef(pickedSet);
  pickedRef.current = pickedSet;
  const onRef = useRef(on);
  onRef.current = on;

  const timer = useRef<number | null>(null);
  const startAt = useRef<{ x: number; y: number; id: string } | null>(null);
  const pointers = useRef(new Set<number>());
  const lastType = useRef<string>('mouse');
  const swallowClick = useRef(false);
  const run = useRef<Run | null>(null);
  const anchor = useRef<string | null>(null);
  const edge = useRef<{ raf: number; y: number } | null>(null);

  const leave = useCallback(() => {
    setOn(false);
    setPicked(new Set());
    setHolding(null);
    run.current = null;
    anchor.current = null;
  }, []);
  // ← The back gesture leaves select mode, like a sheet (one history entry of our own).
  // `over`: select mode inside a risen screen (the Portfolio's albums) stacks its own entry, so leaving it keeps the screen.
  const closeViaBack = useBackCloses(on, leave, { over: true });

  const clearHold = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setHolding(null);
  }, []);

  const stopEdge = () => {
    if (edge.current) cancelAnimationFrame(edge.current.raf);
    edge.current = null;
  };

  // Esc leaves; a photo deleted under the hand drops out of the picks.
  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeViaBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [on, closeViaBack]);
  useEffect(() => {
    const live = new Set(order);
    setPicked((p) => {
      const kept = [...p].filter((id) => live.has(id));
      return kept.length === p.size ? p : new Set(kept);
    });
  }, [order]);
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    stopEdge();
  }, []);

  /** The run follows the finger: the tile under it is the run's far end. */
  const extendTo = useCallback((x: number, y: number) => {
    const r = run.current;
    if (!r) return;
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-select-id]');
    const id = el?.dataset.selectId;
    if (!id) return;
    setPicked(withRun(r.base, rangeIds(orderRef.current, r.anchor, id), r.adding));
  }, []);

  /** Near the top or bottom edge the grid scrolls on its own while the run grows. */
  const edgeScroll = useCallback(
    (x: number, y: number) => {
      const dir = y < EDGE_TOP_PX ? -1 : y > window.innerHeight - EDGE_BOTTOM_PX ? 1 : 0;
      if (dir === 0) return stopEdge();
      if (edge.current) {
        edge.current.y = y;
        return;
      }
      const tick = () => {
        if (!edge.current || !run.current?.active) return stopEdge();
        window.scrollBy(0, dir * EDGE_STEP_PX);
        extendTo(x, edge.current.y);
        edge.current.raf = requestAnimationFrame(tick);
      };
      edge.current = { raf: requestAnimationFrame(tick), y };
    },
    [extendTo],
  );

  const tile = useCallback(
    (id: string, open: (() => void) | null): SelectTileProps => {
      const picked = pickedRef.current.has(id);
      return {
        'data-select-id': id,
        ...(onRef.current && picked ? { 'data-picked': '' as const } : {}),
        ...(holding === id ? { 'data-holding': '' as const } : {}),
        ...(onRef.current ? { 'aria-pressed': picked } : {}),
        // R1: our hold must never bring the phone's own menu back.
        style: { WebkitTouchCallout: 'none' },
        onPointerDown: (e) => {
          pointers.current.add(e.pointerId);
          lastType.current = e.pointerType;
          if (!enabled) return;
          // A second finger is a pinch — the hold and any run are dropped.
          if (pointers.current.size > 1) {
            clearHold();
            run.current = null;
            stopEdge();
            return;
          }
          if (e.pointerType === 'mouse') return;
          startAt.current = { x: e.clientX, y: e.clientY, id };
          if (!onRef.current) {
            setHolding(id);
            timer.current = window.setTimeout(() => {
              timer.current = null;
              setHolding(null);
              setOn(true);
              setPicked(new Set([id]));
              anchor.current = id;
              swallowClick.current = true;
              // The same finger may go on sideways to pick a run.
              run.current = { anchor: id, adding: true, base: new Set([id]), active: false };
            }, PHOTO_HOLD_MS);
          } else {
            run.current = { anchor: id, adding: !pickedRef.current.has(id), base: new Set(pickedRef.current), active: false };
          }
        },
        onPointerMove: (e) => {
          const s = startAt.current;
          if (!s) return;
          const dx = e.clientX - s.x;
          const dy = e.clientY - s.y;
          // Moving before the hold fills is a scroll.
          if (timer.current !== null && Math.hypot(dx, dy) > HOLD_SLOP_PX) clearHold();
          const r = run.current;
          if (!r || !onRef.current) return;
          if (!r.active) {
            if (Math.abs(dx) <= HOLD_SLOP_PX || Math.abs(dx) < Math.abs(dy)) return;
            r.active = true;
            swallowClick.current = true;
          }
          extendTo(e.clientX, e.clientY);
          edgeScroll(e.clientX, e.clientY);
        },
        onPointerUp: (e) => {
          pointers.current.delete(e.pointerId);
          clearHold();
          if (run.current?.active) anchor.current = run.current.anchor;
          run.current = null;
          startAt.current = null;
          stopEdge();
        },
        onPointerCancel: (e) => {
          pointers.current.delete(e.pointerId);
          clearHold();
          run.current = null;
          startAt.current = null;
          stopEdge();
        },
        onClick: (e) => {
          if (swallowClick.current) {
            swallowClick.current = false;
            e.preventDefault();
            return;
          }
          if (!onRef.current) {
            open?.();
            return;
          }
          e.preventDefault();
          const from = anchor.current;
          // From the latest picks, never a stale copy — two quick taps between renders both count.
          if (e.shiftKey && from) {
            setPicked((p) => withRun(p, rangeIds(orderRef.current, from, id), true));
          } else {
            setPicked((p) => toggled(p, id));
          }
          anchor.current = id;
        },
        onContextMenu: (e) => {
          // Android Chrome raises "Download image" after a hold through `contextmenu`; a desktop right-click stays.
          if (lastType.current !== 'mouse') e.preventDefault();
        },
      };
    },
    // `holding` and the picks re-draw the tiles; everything else is read through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [holding, pickedSet, on, enabled, clearHold, extendTo, edgeScroll],
  );

  const picked = useMemo(() => pickedInOrder(order, pickedSet), [order, pickedSet]);
  return {
    on,
    picked,
    has: (id) => pickedSet.has(id),
    holding,
    start: () => {
      setOn(true);
      setPicked(new Set());
    },
    cancel: closeViaBack,
    done: closeViaBack,
    tile,
  };
}
