'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import { ArrowLeftRight, Box, Footprints, MapPin, Smartphone, Utensils, X } from 'lucide-react';
import { dragBandOf, dragEdgeStep, dragScrollBy, dragScrollerOf } from '@/lib/drag-edge-scroll';
import { dropGhost, ghostAt, liftGhost } from '@/lib/lift';
import { TAP_SLOP_MOUSE, TAP_SLOP_TOUCH } from '@/lib/march-drag';
import { SEAT_HOLD_MS } from '@/lib/seat-list-drop';
import { movedFirstName } from '@/lib/seat-move-assess';

/**
 * 🪑 THE OPEN TABLE (seat plan part 2b, owner approved 10 Dec 2026 — spec PR #8979, renders `phone-table-open`,
 * `phone-table-open-2`, `desktop-light`). The ONE table opened from the picker (phone) or held by the bar (desktop):
 *
 *   · its chairs, 1–10 down two columns — a face in the group colour, the name, a +1 tag, a meal mark; an empty chair is
 *     a dashed circle, "Empty";
 *   · two pictures side by side: the Guests' map (the room from above with this table lit and the way in from the door —
 *     drawn from what the plan already holds, no read) and See it in 3D (the room from this table: `room`, the ONE live
 *     3D preview, or a still picture while it is closed);
 *   · "Guests find their table on your Event Hub" and the guest's own card, in the words of `/[slug]/find-seat`
 *     ("Find your seat · For Carlo", "At your table", "Walk to your seat").
 *
 * It never mounts a canvas of its own (🔒 lib/one-open-table-one-3d.test.ts): the room is the seat plan's one room,
 * lent to `roomSlot` while this table is the open one.
 */

export type OpenChair = {
  n: number;
  guest: { id: string; name: string; initials: string; photo: string | null; color: string; plusOne: boolean; diet: boolean } | null;
};

/** The room from above, in percent of the room (centres), plus its shape. */
export type OpenTableMap = {
  aspect: number;
  tables: ReadonlyArray<{ id: string; x: number; y: number; round: boolean }>;
  /** The open table's own pieces (a joined table has several). */
  lit: ReadonlyArray<string>;
  stage: { x: number; y: number; w: number; h: number } | null;
  dance: { x: number; y: number; w: number; h: number } | null;
  door: { x: number; y: number } | null;
  /** 🪑 The open table's chairs in walking order (chair n = `chairs[n - 1]`, the ONE chair order), each where it stands
   *  in percent of the room and the piece it is on — so a chair picked in the list is marked on this picture. */
  chairs?: ReadonlyArray<{ tableId: string; x: number; y: number }>;
};

/** The picture's box (the 3D picture beside it has the same one). */
const W = 300;
const H = 156;

/** The room drawn as large as fits the box, centred: percent → the picture's units. */
function fitRoom(aspect: number) {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1.6;
  const rw = Math.min(W - 6, (H - 6) * a);
  const rh = rw / a;
  const ox = (W - rw) / 2;
  const oy = (H - rh) / 2;
  return { rw, rh, ox, oy, px: (x: number) => ox + (x / 100) * rw, py: (y: number) => oy + (y / 100) * rh };
}

/** The way in, door → table, round the dance floor (an aisle beside it), never through it. */
export function wayInPath(map: OpenTableMap, to: { x: number; y: number }): string {
  if (!map.door) return '';
  const { px, py } = fitRoom(map.aspect);
  const d = map.door;
  const pts: [number, number][] = [[px(d.x), py(d.y)]];
  const stepIn = d.y > 50 ? d.y - 4 : d.y + 4;
  pts.push([px(d.x), py(stepIn)]);
  let aisle = d.x;
  if (map.dance) {
    const left = map.dance.x - map.dance.w / 2 - 3;
    const right = map.dance.x + map.dance.w / 2 + 3;
    if (d.x > left && d.x < right) aisle = to.x < map.dance.x ? left : right;
  }
  if (aisle !== d.x) pts.push([px(aisle), py(stepIn)]);
  pts.push([px(aisle), py(to.y)]);
  pts.push([px(to.x), py(to.y)]);
  return 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');
}

/**
 * 🪑 Where chair n is marked on the picture (owner, 15 Dec 2026: *"we can select a seat and it will show which seat is
 * that"*). The tables here are signs (a round is a ring of radius `r`, a long piece a bar), not drawn to scale, so the
 * chair's true spot is pushed out of its piece's sign along the same line — it always reads as that side of that table.
 */
export function openMapSeatAt(map: OpenTableMap, n: number | null | undefined): { x: number; y: number; dx: number; dy: number } | null {
  if (!n || !map.chairs) return null;
  const c = map.chairs[n - 1];
  if (!c) return null;
  const { rw, px, py } = fitRoom(map.aspect);
  const r = Math.max(4, Math.min(9, rw / 26));
  let x = px(c.x);
  let y = py(c.y);
  let dx = 0;
  let dy = -1;
  const piece = map.tables.find((t) => t.id === c.tableId);
  if (piece) {
    const cx = px(piece.x);
    const cy = py(piece.y);
    const a = (piece.round ? r : r * 1.8) + 6;
    const b = (piece.round ? r : r * 0.6) + 6;
    const k = Math.hypot((x - cx) / a, (y - cy) / b);
    if (k === 0) y = cy - b;
    else if (k < 1) {
      x = cx + (x - cx) / k;
      y = cy + (y - cy) / k;
    }
    const d = Math.hypot(x - cx, y - cy) || 1;
    dx = (x - cx) / d;
    dy = (y - cy) / d;
  }
  // `dx, dy`: outward from the table — the number stands off the chair that way, so the lit table stays seen.
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  return { x: clamp(x, 4, W - 4), y: clamp(y, 4, H - 4), dx, dy };
}

export function OpenTableMapPicture({ map, label, seat = null }: { map: OpenTableMap; label: string; seat?: number | null }) {
  const { rw, rh, ox, oy, px, py } = fitRoom(map.aspect);
  const sx = (w: number) => (w / 100) * rw;
  const sy = (h: number) => (h / 100) * rh;
  const at = map.tables.find((t) => map.lit.includes(t.id)) ?? null;
  const r = Math.max(4, Math.min(9, rw / 26));
  const mark = openMapSeatAt(map, seat);
  const svg = (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`The room from above, ${label} lit${mark ? `, seat ${seat} marked` : ''}, the way in from the door`}
      className="block aspect-[300/156] h-auto w-full rounded-lg bg-page"
    >
      <rect x={ox} y={oy} width={rw} height={rh} rx={6} fill="none" stroke="currentColor" strokeWidth={1} className="text-ink/30" />
      {map.stage ? (
        <rect x={px(map.stage.x - map.stage.w / 2)} y={py(map.stage.y - map.stage.h / 2)} width={sx(map.stage.w)} height={sy(map.stage.h)} rx={2} fill="currentColor" className="text-ink/10" />
      ) : null}
      {map.dance ? (
        <rect
          x={px(map.dance.x - map.dance.w / 2)}
          y={py(map.dance.y - map.dance.h / 2)}
          width={sx(map.dance.w)}
          height={sy(map.dance.h)}
          rx={2}
          fill="none"
          stroke="currentColor"
          strokeDasharray="3 3"
          className="text-ink/25"
        />
      ) : null}
      {map.tables.map((t) => {
        const on = map.lit.includes(t.id);
        const cls = on ? 'text-terracotta' : 'text-ink/50';
        return t.round ? (
          <circle key={t.id} cx={px(t.x)} cy={py(t.y)} r={r} fill={on ? 'currentColor' : 'none'} fillOpacity={on ? 0.12 : undefined} stroke="currentColor" strokeWidth={on ? 2 : 1} className={cls} />
        ) : (
          <rect key={t.id} x={px(t.x) - r * 1.8} y={py(t.y) - r * 0.6} width={r * 3.6} height={r * 1.2} rx={2} fill={on ? 'currentColor' : 'none'} fillOpacity={on ? 0.12 : undefined} stroke="currentColor" strokeWidth={on ? 2 : 1} className={cls} />
        );
      })}
      {at && map.door ? (
        <>
          <path d={wayInPath(map, at)} fill="none" stroke="currentColor" strokeWidth={1.5} strokeDasharray="2 3" className="text-terracotta" data-seat-open-way="" />
          <circle cx={px(map.door.x)} cy={py(map.door.y)} r={2.6} fill="currentColor" className="text-ink" />
        </>
      ) : null}
    </svg>
  );
  if (!mark) return svg;
  /* The chair and its number in page type, over the picture (it is a phone's half width: an SVG mark would be 2 px). The
     number stands off the chair, outward, so the lit table stays seen. */
  const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(2)}%`;
  return (
    <div className="relative">
      {svg}
      <span
        aria-hidden
        data-seat-open-map-chair={seat}
        className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-terracotta ring-[1.5px] ring-cream"
        style={{ left: pct(mark.x, W), top: pct(mark.y, H) }}
      />
      <span
        aria-hidden
        data-seat-open-map-seat={seat}
        className="pointer-events-none absolute grid h-4 min-w-4 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-terracotta-700 px-1 text-sn-2xs font-bold tabular-nums leading-none text-cream"
        style={{ left: `calc(${pct(mark.x, W)} + ${(mark.dx * 14).toFixed(1)}px)`, top: `calc(${pct(mark.y, H)} + ${(mark.dy * 14).toFixed(1)}px)` }}
      >
        {seat}
      </span>
    </div>
  );
}

/* ═══ ✋ DRAG A NAME ONTO A SEAT (owner, 15 Dec 2026: *"we should also be able to drag names to move to a seat or swap a
   seat"*) — the Seats › List drag's own grammar (`seat-list.tsx`): a mouse presses a name and moves; a finger HOLDS it
   still (`SEAT_HOLD_MS`) — moving first is the sheet's scroll, untouched — then drags. The copy under the finger wears
   THE ONE LIFT (`lib/lift.ts`); near the list's top or bottom the sheet scrolls by itself (`lib/drag-edge-scroll.ts`);
   the row under it is lit with what letting go does ("Move here" / "Swap"). Let go on a row → `onDrop(guest, n)`: the
   editor's own move or swap (`dropSeat`, one waiting change). ═══ */
type RowPending = { id: string; el: HTMLElement; x: number; y: number; touch: boolean; pid: number; timer: ReturnType<typeof setTimeout> | null };
type RowDrag = { id: string; ghost: HTMLElement; ox: number; oy: number; w: number; x: number; y: number; scroller: HTMLElement };

/** The copy's corner for a finger at (x, y), kept on the screen. */
const ghostCorner = (d: RowDrag) => ghostAt(Math.max(4, Math.min(window.innerWidth - d.w - 4, d.x - d.ox)), d.y - d.oy);

/* 🟫 The room grid (`seat-room-grid.tsx`, owner 15 Dec 2026) holds names the same way: `opts.onDropKey` hears the
   `data-seat-open-drop` of where a name was let go as it is written (a cell's chair, not a row's number), and
   `opts.sideways` also scrolls the list left and right near its side edges (the room is wider than a phone). */
type NameDragOpts = { sideways?: boolean; onDropKey?: ((guestId: string, key: string) => void) | null };

function useSheetRowDrag(onDropN: ((guestId: string, n: number) => void) | null, opts: NameDragOpts = {}) {
  const onDrop: ((guestId: string, key: string) => void) | null =
    opts.onDropKey ??
    (onDropN
      ? (guestId, key) => {
          const n = Number(key);
          if (Number.isInteger(n) && n > 0) onDropN(guestId, n);
        }
      : null);
  const sideways = opts.sideways === true;
  const listRef = useRef<HTMLOListElement>(null);
  const pending = useRef<RowPending | null>(null);
  const drag = useRef<RowDrag | null>(null);
  const over = useRef<HTMLElement | null>(null);
  const raf = useRef(0);
  const swallow = useRef(false);
  const [lifted, setLifted] = useState<string | null>(null);
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;

  const mark = (el: HTMLElement | null) => {
    if (over.current === el) return;
    over.current?.removeAttribute('data-seat-open-over');
    over.current = el;
    el?.setAttribute('data-seat-open-over', '');
  };
  const hit = (d: RowDrag) => {
    const el = document.elementFromPoint(d.x, d.y) as HTMLElement | null;
    const row = el?.closest<HTMLElement>('[data-seat-open-drop]') ?? null;
    // Its own row is no target; a row of another list never is.
    mark(row && row.dataset.seatOpenChair !== d.id && listRef.current?.contains(row) ? row : null);
  };
  const loop = () => {
    const d = drag.current;
    if (!d) return;
    const v = dragEdgeStep(d.y, dragBandOf(d.scroller));
    if (v) {
      dragScrollBy(d.scroller, v);
      hit(d);
    }
    if (sideways) {
      const r = d.scroller.getBoundingClientRect();
      const h = dragEdgeStep(d.x, { top: Math.max(0, r.left), bottom: Math.min(window.innerWidth, r.right) });
      if (h) {
        d.scroller.scrollLeft += h;
        hit(d);
      }
    }
    raf.current = requestAnimationFrame(loop);
  };
  const stop = () => {
    const p = pending.current;
    if (p?.timer) clearTimeout(p.timer);
    pending.current = null;
    cancelAnimationFrame(raf.current);
    window.removeEventListener('pointermove', moveL);
    window.removeEventListener('pointerup', upL);
    window.removeEventListener('pointercancel', cancelL);
  };
  const lift = (x: number, y: number) => {
    const p = pending.current;
    if (!p || drag.current) return;
    const row = p.el.closest<HTMLElement>('[data-seat-open-drop]') ?? p.el;
    const r = row.getBoundingClientRect();
    const ghost = row.cloneNode(true) as HTMLElement;
    ghost.setAttribute('aria-hidden', 'true');
    ghost.removeAttribute('data-seat-open-drop');
    ghost.removeAttribute('data-seat-open-chair');
    ghost.dataset.seatOpenGhost = '';
    /* The copy rides just ABOVE the finger and no wider than a name, so the row under it — lit, saying "Move here" or
       "Swap" — stays in sight. */
    const w = Math.min(r.width, 260);
    Object.assign(ghost.style, {
      position: 'fixed',
      left: '0',
      top: '0',
      width: `${w}px`,
      overflow: 'hidden',
      margin: '0',
      zIndex: '9999',
      pointerEvents: 'none',
      background: 'rgb(var(--color-cream))',
      borderRadius: 'var(--m-r-md)',
      transform: ghostAt(r.left, r.top),
      willChange: 'transform',
    });
    liftGhost(ghost);
    document.body.appendChild(ghost);
    drag.current = { id: p.id, ghost, ox: Math.min(x - r.left, w - 24), oy: Math.round(r.height * 1.5) + 8, w, x, y, scroller: dragScrollerOf(row) };
    ghost.style.transform = ghostCorner(drag.current);
    setLifted(p.id);
    try {
      navigator.vibrate?.(10);
    } catch {
      /* no haptics here */
    }
    raf.current = requestAnimationFrame(loop);
  };
  const end = (drop: boolean) => {
    const d = drag.current;
    stop();
    drag.current = null;
    const row = over.current;
    mark(null);
    if (!d) return;
    void dropGhost(d.ghost);
    setLifted(null);
    // The click a lift ends with is not a tap on the name under it.
    swallow.current = true;
    setTimeout(() => (swallow.current = false), 0);
    const key = drop && row ? row.dataset.seatOpenDrop : undefined;
    if (key) onDropRef.current?.(d.id, key);
  };
  const onMove = (e: PointerEvent) => {
    const p = pending.current;
    if (!p || e.pointerId !== p.pid) return;
    if (!drag.current) {
      const moved = Math.hypot(e.clientX - p.x, e.clientY - p.y);
      if (p.touch) {
        // Moving before the hold ends is the sheet's scroll — let it be one.
        if (moved > TAP_SLOP_TOUCH) stop();
        return;
      }
      if (moved > TAP_SLOP_MOUSE) lift(e.clientX, e.clientY);
      if (!drag.current) return;
    }
    e.preventDefault();
    const d = drag.current;
    d.x = e.clientX;
    d.y = e.clientY;
    d.ghost.style.transform = ghostCorner(d);
    hit(d);
  };
  const handlers = useRef({ onMove, end });
  handlers.current = { onMove, end };
  const moveL = useCallback((e: PointerEvent) => handlers.current.onMove(e), []);
  const upL = useCallback(() => handlers.current.end(true), []);
  const cancelL = useCallback(() => handlers.current.end(false), []);

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (!onDropRef.current || e.button !== 0 || drag.current || pending.current) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-seat-open-grip]');
    if (!el) return;
    const touch = e.pointerType !== 'mouse';
    pending.current = { id: el.dataset.seatOpenGrip!, el, x: e.clientX, y: e.clientY, touch, pid: e.pointerId, timer: null };
    if (touch) pending.current.timer = setTimeout(() => lift(e.clientX, e.clientY), SEAT_HOLD_MS);
    window.addEventListener('pointermove', moveL, { passive: false });
    window.addEventListener('pointerup', upL);
    window.addEventListener('pointercancel', cancelL);
  };
  /* 📱 While a name is lifted the sheet must not scroll under the finger (its edges scroll it instead). On the list from
     the start — a browser decides at touchstart whether anything may block its scroll. */
  useEffect(() => {
    const box = listRef.current;
    const block = (e: TouchEvent) => {
      if (drag.current) e.preventDefault();
    };
    box?.addEventListener('touchmove', block, { passive: false });
    return () => {
      box?.removeEventListener('touchmove', block);
      cancelAnimationFrame(raf.current);
      if (pending.current?.timer) clearTimeout(pending.current.timer);
      pending.current = null;
      drag.current?.ghost.remove();
      drag.current = null;
      window.removeEventListener('pointermove', moveL);
      window.removeEventListener('pointerup', upL);
      window.removeEventListener('pointercancel', cancelL);
    };
  }, [moveL, upL, cancelL]);
  /** A tap that is not the end of a drag. */
  const tap = (fn: () => void) => () => {
    if (swallow.current) return;
    fn();
  };
  /** Put a held name down before it lifts (a second finger landed: that is a pinch). A name already lifted stays. */
  const cancel = () => {
    if (!drag.current) stop();
  };
  return { listRef, onPointerDown, lifted, tap, cancel };
}

/** ✋ The same drag for another list of names (the room grid): its drops are told by key. */
export function useNameDrag(onDropKey: ((guestId: string, key: string) => void) | null, opts: { sideways?: boolean } = {}) {
  const d = useSheetRowDrag(null, { ...opts, onDropKey });
  return { ...d, listRef: d.listRef as unknown as RefObject<HTMLDivElement | null> };
}

/** A name a finger may hold: no text selection, no iOS callout (as the Seats › List row). */
export const GRIP_STYLE = { WebkitTouchCallout: 'none', userSelect: 'none', WebkitUserSelect: 'none' } as CSSProperties;
/** The row a held name would land on, lit (set straight on the DOM by the drag — no re-render). */
const OVER =
  'data-[seat-open-over]:bg-terracotta/10 data-[seat-open-over]:outline data-[seat-open-over]:outline-2 data-[seat-open-over]:outline-terracotta';

export function SeatOpenTable({
  label,
  chairs,
  map,
  roomSlot,
  roomStill,
  onSee3d,
  hub,
  showHub = true,
  onMap,
  mapOn = false,
  side = false,
  head = null,
  onUnseat = null,
  onMove = null,
  seatChair = null,
  selected = null,
  onRow = null,
  movingId = null,
  onDrop = null,
}: {
  label: string;
  chairs: readonly OpenChair[];
  map: OpenTableMap;
  /** Where the seat plan's ONE room is lent while this table is open (a ref callback) — null = the still picture. */
  roomSlot?: ((el: HTMLDivElement | null) => void) | null;
  /** What shows in the 3D picture until (or instead of) the room. */
  roomStill: ReactNode;
  onSee3d: () => void;
  /** The guest's Find your seat card — the first guest at the table (null = no one seated yet). */
  hub: { first: string; others: readonly string[] } | null;
  showHub?: boolean;
  /** Desktop: the map picture is a switch that shows the card (as drawn). */
  onMap?: () => void;
  mapOn?: boolean;
  /** Desktop (drawing `desktop-light`): the chairs on the left, the pictures and the card on the right, under `head`. */
  side?: boolean;
  head?: ReactNode;
  /** Desktop: ✕ on a seated name takes them off (null = view only). */
  onUnseat?: ((guestId: string) => void) | null;
  /** 🪑 Guests › Plan (14 Dec 2026): ⇄ on a seated name picks them up to move — the next chair or table is theirs. */
  onMove?: ((guestId: string) => void) | null;
  /** 📐 F frame 7: an empty chair's "＋ Seat a guest" — the picker the seat plan hands in for chair `n` (null = "Empty"). */
  seatChair?: ((n: number) => ReactNode) | null;
  /** 🪑 (owner 15 Dec 2026) The chair picked in the list — its row lit, and marked on the Guests' map (and the plan). */
  selected?: number | null;
  /** A row's tap (its number or its name — never its ⇄ / ✕ / ＋): picks the chair, or, with someone moving, puts them
   *  there (a swap on a seated row). Null = the rows are not pressable. */
  onRow?: ((n: number) => void) | null;
  /** The guest picked up with ⇄ while this sheet stays open: their row says "Moving"; every other row is where they go. */
  movingId?: string | null;
  /** ✋ A seated name dragged onto row n: move there, or swap with whoever sits there. Null = no drag. */
  onDrop?: ((guestId: string, n: number) => void) | null;
}) {
  /* 🪑 With ⇄ and ✕ on every name (Guests › Plan) two columns left a name one letter wide on a phone: one column then. */
  const half = onMove ? chairs.length : Math.ceil(chairs.length / 2);
  const rowDrag = useSheetRowDrag(onDrop);
  const mover = movingId ? chairs.find((c) => c.guest?.id === movingId)?.guest ?? null : null;
  const firstOf = movedFirstName;
  /** What a row's tap does, in words (its button's name). */
  const rowWords = (c: OpenChair): string => {
    if (mover && c.guest?.id === mover.id) return `${c.guest.name}, seat ${c.n}, moving. Tap to stop moving`;
    if (mover) return c.guest ? `Swap ${mover.name} with ${c.guest.name}, seat ${c.n}` : `Move ${mover.name} to seat ${c.n}`;
    return `Seat ${c.n}${c.guest ? `, ${c.guest.name}` : ', empty'}. Show it on the map`;
  };
  const mapFace = (
    <>
      <OpenTableMapPicture map={map} label={label} seat={selected} />
      <span className="flex min-h-9 items-center gap-1.5 px-1 text-sn-md font-medium text-ink">
        <MapPin aria-hidden className="h-3.5 w-3.5" strokeWidth={1.9} />
        Guests’ map
      </span>
    </>
  );
  const seats = (
      <ol
        ref={rowDrag.listRef}
        className={`grid min-w-0 grid-flow-col ${onMove ? 'grid-cols-1' : 'grid-cols-2'} gap-x-2`}
        style={{ gridTemplateRows: `repeat(${Math.max(1, half)}, auto)` }}
        aria-label={`Who sits at ${label}`}
        onPointerDown={onDrop ? rowDrag.onPointerDown : undefined}
      >
        {chairs.map((c) => {
          const on = selected === c.n;
          const isMover = !!mover && c.guest?.id === mover.id;
          const face = c.guest ? (
            <>
              {c.guest.photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- avatar hosts vary (R2 / Google), as `ChairAvatar`
                <img src={c.guest.photo} alt="" width={26} height={26} className="h-[26px] w-[26px] shrink-0 rounded-full object-cover" style={{ boxShadow: `0 0 0 2px ${c.guest.color}` }} />
              ) : (
                <span aria-hidden className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full text-sn-2xs font-bold text-cream" style={{ backgroundColor: c.guest.color }}>
                  {c.guest.initials}
                </span>
              )}
              <span className="min-w-0 truncate text-ink">{c.guest.name}</span>
              {c.guest.plusOne ? <span className="shrink-0 rounded-full px-1.5 text-sn-xs font-semibold text-ink/70 ring-1 ring-inset ring-ink/20">+1</span> : null}
              {c.guest.diet ? <Utensils aria-label="Has a meal note" className="h-3.5 w-3.5 shrink-0 text-ink/60" strokeWidth={1.9} /> : null}
              {isMover ? <span className="shrink-0 rounded-full bg-terracotta-700 px-1.5 text-sn-xs font-semibold text-cream">Moving</span> : null}
            </>
          ) : (
            <span aria-hidden className="h-[26px] w-[26px] shrink-0 rounded-full border border-dashed border-ink/30" />
          );
          const num = <span className={`w-5 shrink-0 text-right text-sn-sm tabular-nums ${on ? 'font-bold text-terracotta-700' : 'text-ink/60'}`}>{c.n}</span>;
          /* 🪑 The row's own press — its number, face and name — picks the chair (or takes the one moving); a seated name is
             also what a drag holds (`data-seat-open-grip`). */
          const lead = onRow ? (
            <button
              type="button"
              onClick={rowDrag.tap(() => onRow(c.n))}
              aria-pressed={mover ? undefined : on}
              aria-label={rowWords(c)}
              className={`flex min-h-11 min-w-0 items-center gap-1.5 text-left ${c.guest ? 'flex-1' : 'shrink-0'} ${onDrop && c.guest ? 'cursor-grab active:cursor-grabbing' : ''}`}
              style={onDrop && c.guest ? GRIP_STYLE : undefined}
              data-seat-open-pick={c.n}
              data-seat-open-grip={onDrop && c.guest ? c.guest.id : undefined}
            >
              {num}
              {face}
            </button>
          ) : (
            <>
              {num}
              {face}
            </>
          );
          /* What letting go here does, shown while a held name is over the row (and, with someone moving, on every row). */
          const here = c.guest ? 'Swap' : 'Move here';
          return (
            <li
              key={c.n}
              className={`group flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg pr-1.5 text-sn-base ${on ? 'bg-terracotta/10 ring-[1.5px] ring-inset ring-terracotta' : ''} ${onDrop ? OVER : ''}`}
              data-seat-open-chair={c.guest ? c.guest.id : 'empty'}
              data-seat-open-drop={onDrop ? c.n : undefined}
              data-seat-open-selected={on ? '' : undefined}
              style={rowDrag.lifted && rowDrag.lifted === c.guest?.id ? { opacity: 0.3 } : undefined}
            >
              {lead}
              {c.guest ? (
                <>
                  {mover && !isMover && onRow ? (
                    /* The word is a press too (the row's own button already names it for a screen reader). */
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-hidden
                      onClick={() => onRow(c.n)}
                      className="ml-auto grid min-h-11 shrink-0 place-items-center px-1 text-sn-sm font-semibold text-terracotta-700"
                      data-seat-open-swap={c.n}
                    >
                      {here}
                    </button>
                  ) : (
                    <>
                      <span aria-hidden className="ml-auto hidden shrink-0 text-sn-sm font-semibold text-terracotta-700 group-data-[seat-open-over]:inline">
                        {here}
                      </span>
                      {onMove ? (
                        <button
                          type="button"
                          onClick={() => onMove(c.guest!.id)}
                          aria-label={`Move ${c.guest.name}`}
                          aria-pressed={isMover}
                          title={`Move ${c.guest.name}`}
                          className={`ml-auto grid h-11 w-9 shrink-0 place-items-center group-data-[seat-open-over]:ml-0 ${isMover ? 'text-terracotta' : 'text-ink/60 hover:text-ink'}`}
                          data-seat-open-move={c.guest.id}
                        >
                          <ArrowLeftRight aria-hidden className="h-4 w-4" strokeWidth={2} />
                        </button>
                      ) : null}
                      {onUnseat && !isMover ? (
                        <button
                          type="button"
                          onClick={() => onUnseat(c.guest!.id)}
                          aria-label={`Take ${c.guest.name} off ${label}`}
                          title={`Take ${c.guest.name} off ${label}`}
                          className={`${onMove ? '' : 'ml-auto '}grid h-11 w-9 shrink-0 place-items-center text-ink/60 hover:text-ink`}
                          data-seat-open-unseat={c.guest.id}
                        >
                          <X aria-hidden className="h-4 w-4" strokeWidth={2} />
                        </button>
                      ) : null}
                    </>
                  )}
                </>
              ) : mover && onRow ? (
                <button
                  type="button"
                  onClick={() => onRow(c.n)}
                  aria-label={`Move ${mover.name} to seat ${c.n}`}
                  className="inline-flex min-h-11 items-center whitespace-nowrap font-medium text-terracotta-700"
                  data-seat-open-here={c.n}
                >
                  Move {firstOf(mover.name)} here
                </button>
              ) : (
                <>
                  <span className="contents group-data-[seat-open-over]:hidden">{seatChair ? seatChair(c.n) : <span className="text-ink/60">Empty</span>}</span>
                  <span aria-hidden className="hidden font-semibold text-terracotta-700 group-data-[seat-open-over]:inline">
                    {here}
                  </span>
                </>
              )}
            </li>
          );
        })}
      </ol>
  );
  const pictures = (
      <div className="grid min-w-0 grid-cols-2 gap-2">
        {onMap ? (
          <button
            type="button"
            onClick={onMap}
            aria-pressed={mapOn}
            className={`flex min-w-0 flex-col rounded-[var(--sn-frame-radius)] bg-frame shadow-sn-frame px-1.5 pt-1.5 text-left ${mapOn ? 'ring-[1.5px] ring-inset ring-ink' : ''}`}
            data-seat-open-map=""
          >
            {mapFace}
          </button>
        ) : (
          <div className="flex min-w-0 flex-col rounded-[var(--sn-frame-radius)] bg-frame shadow-sn-frame px-1.5 pt-1.5" data-seat-open-map="">
            {mapFace}
          </div>
        )}
        <div className="flex min-w-0 flex-col rounded-[var(--sn-frame-radius)] bg-frame shadow-sn-frame px-1.5 pt-1.5" data-seat-open-3d="">
          <div className="relative aspect-[300/156] w-full overflow-hidden rounded-lg bg-page">
            <div className="absolute inset-0">{roomStill}</div>
            {roomSlot ? <div ref={roomSlot} className="absolute inset-0" data-seat-open-room="" /> : null}
          </div>
          <button type="button" onClick={onSee3d} className="flex min-h-9 items-center gap-1.5 px-1 text-left text-sn-md font-medium text-ink" data-seat-open-see3d="">
            <Box aria-hidden className="h-3.5 w-3.5" strokeWidth={1.9} />
            See it in 3D
          </button>
        </div>
      </div>
  );
  const card = showHub ? (
        <div className="flex min-w-0 flex-col gap-2" data-seat-open-hub="">
          <p className="flex items-center gap-1.5 text-sn-md text-ink/70">
            <Smartphone aria-hidden className="h-3.5 w-3.5" strokeWidth={1.9} />
            Guests find their table on your Event Hub
          </p>
          <div className="sn-frame flex min-w-0 flex-col gap-0.5">
            {hub ? (
              <>
                <span className="text-sn-sm text-ink/60">Find your seat · For {hub.first}</span>
                <b className="mb-1.5 text-sn-3xl font-semibold leading-tight text-ink">{label}</b>
                <span className="text-sn-sm text-ink/60">At your table</span>
                <span className="text-sn-base text-ink">{hub.others.length ? hub.others.join(' · ') : '—'}</span>
                <span className="mt-2 inline-flex items-center gap-1.5 text-sn-md font-semibold text-ink/70">
                  <Footprints aria-hidden className="h-3.5 w-3.5" strokeWidth={1.9} />
                  Walk to your seat
                </span>
              </>
            ) : (
              <span className="text-sn-base text-ink">Your table will show here once you’re seated.</span>
            )}
          </div>
        </div>
      ) : null;
  if (side) {
    return (
      <div className="sn-frame flex min-w-0 flex-col gap-3" data-seat-open-table={label} data-seat-open-side="">
        {head}
        <div className="grid min-w-0 grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-4">
          {seats}
          <div className="flex min-w-0 flex-col gap-3">
            {pictures}
            {card}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-3 bg-page px-3 pb-3 pt-1" data-seat-open-table={label}>
      {seats}
      {pictures}
      {card}
    </div>
  );
}
