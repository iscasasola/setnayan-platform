'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ChevronLeft, Maximize2, Minus, Plus, Search, Undo2, UserPlus, Users, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Sheet } from '@/app/_components/sheet';
import { SIDE_TINT_FILL } from '@/lib/side-colors';
import { formatCount } from '@/lib/format-number';
import type { SeatDropTarget } from '@/lib/seat-list-drop';
import {
  GRID_CELL_H,
  GRID_CELL_W,
  GRID_UNSEAT,
  GRID_WIDE_PX,
  GRID_ZOOM_MAX,
  GRID_ZOOM_MIN,
  GRID_ZOOM_READABLE,
  gridCellKey,
  gridDrop,
  gridFindGuests,
  gridFitZoom,
  gridFullWords,
  gridMovingWords,
  gridGuestNamed,
  gridNewGuestName,
  gridOnListWords,
  gridPickerOptions,
  gridPinch,
  gridTap,
  parseGridCellKey,
  type GridCellNow,
  type GridPickGuest,
  type SeatGridRoom,
} from '@/lib/seat-plan-engine/seat-grid';
import { GRIP_STYLE, useNameDrag } from './seat-open-table';

/**
 * 🟫 THE ROOM GRID — every seat a name cell around its table (owner, 15 Dec 2026, on their own spreadsheet seat plan:
 * *"this seatplan maker that i just sent you feels a lot easier. we just need to keep that interface with the graphics
 * that we made to make them function properly"*; then *"i also love the toolbars that show and popups on how this was
 * done"*).
 *
 * The whole room read at once: each table a block in its side's colour with its name, each seat a cell where the chair
 * is — a ring around a round table, a column down each side of a serpentine — an open seat an empty cell, a place with
 * no seat a hatched one. The model is `lib/seat-plan-engine/seat-grid.ts`: a cell's seat number is the ONE chair order.
 *
 *   · tap an open cell → who sits here (guests with no seat yet, searched), or add a new guest;
 *   · tap a name → THE BAR (owner: *"this one"*): dark, at the foot — "Moving Chloeie Gonzales (Table 11, seat 5). Tap an
 *     open seat, or a taken seat to swap." · Open Card · Unseat · Cancel. The next cell tapped is theirs; after a move or
 *     a swap the same bar says what happened, with Undo;
 *   · drag a name onto another cell → move, or swap — the open table's own drag (`useNameDrag`, seat-open-table.tsx):
 *     a mouse presses and moves, a finger holds first so the room still pans;
 *   · the toolbar: Undo · Find a guest · − Fit ＋ · N not seated · Tips (the three how-to notes, shown once per device);
 *   · two fingers pinch the room bigger or smaller; one finger pans it (the scroller's own scroll). A second finger puts
 *     a held name down before it lifts, and a name already lifted is never pinched.
 *
 * PRESENTATIONAL. It writes nothing: every change is handed to the editor (`onDrop` → `planSeatAct` → `dropSeat`), which
 * owns the lock, the +1 rule, the refusals and the waiting list. 🔒 lib/the-room-grid-is-the-seat-maker.test.ts
 */

export type RoomGridGuest = GridPickGuest & { short?: string | null };
export type RoomGridTone = 'bride' | 'groom' | 'vip' | 'sweetheart' | 'plain';
/** `max` = the most chairs the table's shape takes (a round: 12); `more` = one more chair can be added now. */
export type RoomGridTable = { key: string; label: string; tone: RoomGridTone; seated: number; seats: number; max?: number; more?: boolean };

/** The block's colour by what the table is: the couple's two sides (the house side colours), VIP, the sweetheart table. */
const PLATE: Record<RoomGridTone, string> = {
  bride: SIDE_TINT_FILL.bride,
  groom: SIDE_TINT_FILL.groom,
  vip: 'bg-terracotta/20 text-ink',
  sweetheart: 'bg-terracotta-700 text-cream',
  plain: 'bg-ink/[0.07] text-ink',
};
export const ROOM_GRID_LEGEND: ReadonlyArray<{ tone: RoomGridTone; label: string }> = [
  { tone: 'bride', label: 'Bride’s side' },
  { tone: 'groom', label: 'Groom’s side' },
  { tone: 'vip', label: 'VIP' },
  { tone: 'sweetheart', label: 'Sweetheart' },
];

/** The how-to notes, shown one at a time the first time the grid is opened on this device; "Tips" shows them again. */
export const ROOM_GRID_COACH: ReadonlyArray<{ title: string; body: string }> = [
  { title: 'Tap an empty cell', body: 'Pick who sits there from the guests with no seat yet, or add a new guest.' },
  { title: 'Tap a name', body: 'Then tap an open seat to move them, or a taken seat to swap. Unseat and their card are on the bar.' },
  { title: 'Drag a name', body: 'Drop it on another cell to move there, or on another name to swap. On a phone, hold the name first.' },
];
export const ROOM_GRID_COACH_KEY = 'setnayan.seat-grid.coach.v1';

/** A cell's size at zoom 1 is the model's (`GRID_CELL_W` × `GRID_CELL_H`); the type steps down with the zoom so a name still fits its cell. */
const CELL_W = GRID_CELL_W;
const CELL_H = GRID_CELL_H;
const ZOOM_MIN = GRID_ZOOM_MIN;
const ZOOM_MAX = GRID_ZOOM_MAX;
/** The room's own margin (`m-3`), which a pinch does not grow. */
const ROOM_PAD = 12;
/**
 * 📐 THE PICKER'S BAND (owner walkthrough, 21 Dec 2026: the plan's 2D · 3D · Grid picker sat on the first table's seats
 * 1–2 on a phone). When the picker floats over the Grid (`lookPicker`), the room starts under it — the picker's 44 px
 * at the frame's 8 px inset, and a gap — so no seat opens hidden. The band does not grow with a pinch, like the margin.
 */
const PICKER_CLEAR = 48;
/** A tap this soon after a pinch is the fingers leaving, not a tap on the cell under them. */
const PINCH_TAP_MS = 350;
const typeOf = (z: number) => (z >= 0.95 ? 'text-sn-sm' : z >= GRID_ZOOM_READABLE ? 'text-sn-xs' : 'text-sn-2xs');

/** "Maria Clara Santos" in a small cell: "Maria S." */
function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return name;
  return `${parts[0]} ${parts[parts.length - 1]![0]}.`;
}

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function SeatRoomGrid({
  room,
  tables,
  guests,
  occupantOf,
  canUndo,
  onUndo,
  onDrop,
  onAddGuest = null,
  onAddChair = null,
  onClose,
  lookPicker = false,
  onOpenCard = null,
  pickedUp = null,
  onPickedUp,
  note = null,
  onNoteDone,
  status = null,
  coach = true,
  viewOnly = false,
}: {
  room: SeatGridRoom;
  tables: ReadonlyMap<string, RoomGridTable>;
  /** Everyone the plan seats (seated or not): the picker, Find and the Not seated list read it. */
  guests: ReadonlyArray<RoomGridGuest>;
  /** Who sits in a chair now (the plan as drawn: saved seats with the waiting changes over them). */
  occupantOf: (tableId: string, seat: number) => RoomGridGuest | null;
  canUndo: boolean;
  onUndo: () => void;
  /** The plan's one drop: a seat (a move, or a swap with whoever is there) or off the plan. */
  onDrop: (guestId: string, target: SeatDropTarget) => void;
  /** Add a guest by name and seat them in this chair (null = adding is not offered here). */
  onAddGuest?: ((name: string, cell: { tableId: string; seat: number }) => void) | null;
  /** One more chair at a full table (the plan's own chair counter; never past the shape's most). */
  onAddChair?: ((tableKey: string) => void) | null;
  /** Back to the 2D plan. */
  onClose: () => void;
  /** The plan's own 2D · 3D · Grid picker floats over the Grid (view): the toolbar then needs no "‹ 2D" of its own. */
  lookPicker?: boolean;
  /** Open Card: the guest's own card, the one the Guests list opens (null = not offered). */
  onOpenCard?: ((guestId: string) => void) | null;
  /** Someone the plan itself picked up (the guest card's Swap): the grid takes them over, and says so (`onPickedUp`). */
  pickedUp?: string | null;
  onPickedUp?: () => void;
  /** What the last change did ("Ana → Table 3 · seat 2"): said in the bar, with Undo. */
  note?: string | null;
  onNoteDone?: () => void;
  /** One quiet line at the toolbar's end (who holds the plan, "opening…"). */
  status?: string | null;
  /** The first-time how-to notes (off where the device's memory must not be touched, e.g. a print). */
  coach?: boolean;
  /** This account may look, never change: a name tapped says where they sit, and nothing offers to move, seat or add. */
  viewOnly?: boolean;
}) {
  const [zoom, setZoom] = useState(0.85);
  /** The room's top margin: the margin, and the picker's band when the picker floats over the Grid. */
  const padTop = ROOM_PAD + (lookPicker ? PICKER_CLEAR : 0);
  const padTopNow = useRef(padTop);
  padTopNow.current = padTop;
  const [moving, setMoving] = useState<string | null>(null);
  const [pick, setPick] = useState<GridCellNow | null>(null);
  const [pickQuery, setPickQuery] = useState('');
  const [finding, setFinding] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [found, setFound] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [coachAt, setCoachAt] = useState<number | null>(null);

  const guestById = useMemo(() => new Map(guests.map((g) => [g.guest_id, g])), [guests]);
  const notSeated = useMemo(() => gridPickerOptions(guests), [guests]);
  const movingGuest = moving ? guestById.get(moving) ?? null : null;
  /* 🪑 A full table tapped: it says so, and offers one more chair only up to the most its shape takes (a round: 12). */
  const [fullAt, setFullAt] = useState<string | null>(null);
  const sayFull = (key: string) => {
    setMoving(null);
    onNoteDone?.();
    setFullAt(key);
  };
  const fullTable = fullAt ? tables.get(fullAt) ?? null : null;
  const full = fullTable && fullTable.seated >= fullTable.seats ? { table: fullTable, words: gridFullWords(fullTable.label, fullTable.seats, fullTable.max ?? fullTable.seats) } : null;
  // Someone picked up who is gone from the list (removed elsewhere) is put down.
  useEffect(() => {
    if (moving && !guestById.has(moving)) setMoving(null);
  }, [moving, guestById]);

  const pickedUpDone = useRef(onPickedUp);
  pickedUpDone.current = onPickedUp;
  useEffect(() => {
    if (!pickedUp) return;
    setMoving(pickedUp);
    pickedUpDone.current?.();
  }, [pickedUp]);

  /* ── The how-to notes: once per device, one at a time; "Tips" starts them again. ── */
  useEffect(() => {
    if (!coach || viewOnly) return;
    try {
      if (localStorage.getItem(ROOM_GRID_COACH_KEY) !== 'done') setCoachAt(0);
    } catch {
      /* private mode: the notes simply are not shown on their own */
    }
  }, [coach, viewOnly]);
  const coachNext = (all: boolean) => {
    const next = coachAt === null || all ? null : coachAt + 1 < ROOM_GRID_COACH.length ? coachAt + 1 : null;
    setCoachAt(next);
    if (next === null) {
      try {
        localStorage.setItem(ROOM_GRID_COACH_KEY, 'done');
      } catch {
        /* private mode */
      }
    }
  };

  /* ── Zoom: the cell's size. Fit shows the whole room; a phone opens readable and pans (the scroller's own scroll). ── */
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const fitZoom = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return 1;
    // A computer keeps names whole and scrolls the rest; a phone shows the whole room, to pinch into (`gridFitZoom`).
    return gridFitZoom({ w: el.clientWidth - 2 * ROOM_PAD, h: el.clientHeight - ROOM_PAD - padTop }, { cols: room.cols, rows: room.rows });
  }, [room.cols, room.rows, padTop]);
  const opened = useRef(false);
  useIsoLayoutEffect(() => {
    if (opened.current || !scrollerRef.current || room.cols === 0) return;
    opened.current = true;
    // A wide screen opens on Fit (names whole), never bigger than life; a phone opens readable.
    const wide = scrollerRef.current.clientWidth >= GRID_WIDE_PX;
    setZoom(wide ? Math.min(1, fitZoom()) : 0.85);
  }, [fitZoom, room.cols]);
  const cw = Math.round(CELL_W * zoom);
  const ch = Math.round(CELL_H * zoom);
  const small = zoom < GRID_ZOOM_READABLE;

  /* ── A cell as it is now, and what a tap on it does (`gridTap`). ── */
  const cellNow = (tableId: string, seat: number): GridCellNow => ({ tableId, seat, guestId: occupantOf(tableId, seat)?.guest_id ?? null });
  const drag = useNameDrag(
    (guestId, key) => {
      const at = parseGridCellKey(key);
      if (!at) return;
      const d = gridDrop(guestId, cellNow(at.tableId, at.seat));
      if (!d || viewOnly) return;
      setMoving(null);
      onDrop(d.guestId, d.target);
    },
    { sideways: true },
  );
  /* ── 🤏 Two fingers pinch the room; one finger pans it (the scroller's own scroll, `touch-action: pan-x pan-y`, so
     the page itself never zooms). A second finger puts a held name down before it lifts (`drag.cancel`); a name already
     lifted is the drag's, never a pinch. The point of the room under the fingers stays under them (`gridPinch`). ── */
  const zoomNow = useRef(zoom);
  zoomNow.current = zoom;
  const dragNow = useRef(drag);
  dragNow.current = drag;
  const pinchFrom = useRef<{ zoom: number; dist: number; x: number; y: number } | null>(null);
  const pinchScroll = useRef<{ left: number; top: number } | null>(null);
  const pinchedAt = useRef(0);
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const two = (e: TouchEvent) => {
      const a = e.touches[0]!;
      const b = e.touches[1]!;
      const r = el.getBoundingClientRect();
      return { dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2 - r.left, y: (a.clientY + b.clientY) / 2 - r.top };
    };
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 2 || dragNow.current.lifted) {
        pinchFrom.current = null;
        return;
      }
      dragNow.current.cancel();
      const t = two(e);
      pinchFrom.current = { zoom: zoomNow.current, dist: t.dist, x: el.scrollLeft + t.x, y: el.scrollTop + t.y };
    };
    const move = (e: TouchEvent) => {
      const from = pinchFrom.current;
      if (!from || e.touches.length !== 2) return;
      if (e.cancelable) e.preventDefault();
      const next = gridPinch(from, two(e), { x: ROOM_PAD, y: padTopNow.current });
      pinchedAt.current = Date.now();
      if (next.zoom === zoomNow.current) {
        el.scrollLeft = next.left;
        el.scrollTop = next.top;
        return;
      }
      // The scroll lands with the new size (the layout effect under), so the room never jumps between the two.
      pinchScroll.current = { left: next.left, top: next.top };
      zoomNow.current = next.zoom;
      setZoom(next.zoom);
    };
    const end = (e: TouchEvent) => {
      if (!pinchFrom.current || e.touches.length >= 2) return;
      pinchFrom.current = null;
      pinchedAt.current = Date.now();
    };
    /* 🖐 A Mac trackpad's pinch (owner, 17 Dec 2026: "it keeps retracting back to zoom out"). A trackpad pinch is
       not a touch: Chrome and the desktop app send it as a wheel with Ctrl held, Safari as a gesture. Unheard, the
       page itself zoomed and sprang back. Both are the grid's own zoom now, about the pointer, like two fingers. */
    const zoomAbout = (k: number, clientX: number, clientY: number) => {
      const r = el.getBoundingClientRect();
      const x = clientX - r.left;
      const y = clientY - r.top;
      const z = zoomNow.current;
      const next = gridPinch({ zoom: z, dist: 1, x: el.scrollLeft + x, y: el.scrollTop + y }, { dist: k, x, y }, { x: ROOM_PAD, y: padTopNow.current });
      if (next.zoom === z) return;
      pinchScroll.current = { left: next.left, top: next.top };
      zoomNow.current = next.zoom;
      setZoom(next.zoom);
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      if (dragNow.current.lifted || gestureOn) return; // a browser that sends both is zoomed once
      zoomAbout(Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
    };
    type Gesture = UIEvent & { scale: number; clientX: number; clientY: number };
    let gestureScale = 1;
    let gestureOn = false;
    const gestureEnd = () => {
      gestureOn = false;
    };
    const gestureStart = (e: Event) => {
      if (pinchFrom.current) return; // a phone's two fingers are the touch pinch's
      e.preventDefault();
      gestureScale = 1;
      gestureOn = true;
    };
    const gestureChange = (e: Event) => {
      if (pinchFrom.current) return;
      e.preventDefault();
      const g = e as Gesture;
      if (!(g.scale > 0) || dragNow.current.lifted) return;
      zoomAbout(g.scale / gestureScale, g.clientX, g.clientY);
      gestureScale = g.scale;
    };
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('gesturestart', gestureStart);
    el.addEventListener('gesturechange', gestureChange);
    el.addEventListener('gestureend', gestureEnd);
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('gesturestart', gestureStart);
      el.removeEventListener('gesturechange', gestureChange);
      el.removeEventListener('gestureend', gestureEnd);
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, []);
  useIsoLayoutEffect(() => {
    const to = pinchScroll.current;
    const el = scrollerRef.current;
    pinchScroll.current = null;
    if (!to || !el) return;
    el.scrollLeft = to.left;
    el.scrollTop = to.top;
  }, [zoom]);
  const tapCell = (cell: GridCellNow) => {
    if (Date.now() - pinchedAt.current < PINCH_TAP_MS) return;
    setFound(null);
    if (viewOnly) {
      onNoteDone?.();
      return setMoving(cell.guestId === moving ? null : cell.guestId);
    }
    const t = gridTap(moving, cell);
    if (t.kind === 'put-down') return setMoving(null);
    if (t.kind === 'drop') {
      setMoving(null);
      return onDrop(t.guestId, t.target);
    }
    if (t.kind === 'pick') {
      setPickQuery('');
      return setPick(t.cell);
    }
    // A name: picked up. The bar names them; the next cell tapped is theirs.
    onNoteDone?.();
    setMoving(t.guestId);
  };
  // Escape puts the picked-up guest down.
  useEffect(() => {
    if (!moving) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setMoving(null);
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [moving]);
  /* ↩ What the last change did stays in the bar for a while, with Undo, then leaves. */
  const noteDone = useRef(onNoteDone);
  noteDone.current = onNoteDone;
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => noteDone.current?.(), 8000);
    return () => clearTimeout(t);
  }, [note]);
  /** Where the picked-up guest sits now: their table's name and their seat number there. */
  const seatOfGuest = (g: RoomGridGuest | null): { table: string; n: number } | null => {
    if (!g?.seated_table_id) return null;
    for (const b of room.blocks) {
      for (const c of b.cells) {
        if (c.seat && c.seat.tableId === g.seated_table_id && occupantOf(c.seat.tableId, c.seat.seat)?.guest_id === g.guest_id) return { table: tables.get(b.key)?.label ?? 'Table', n: c.seat.n };
      }
    }
    return null;
  };

  /* ── Find a guest: a seated name is brought into view and lit; one with no seat is picked up, ready for a cell. ── */
  const findHits = useMemo(() => gridFindGuests(guests, findQuery), [guests, findQuery]);
  const goTo = (g: RoomGridGuest) => {
    setFinding(false);
    setFindQuery('');
    if (!g.seated_table_id) {
      setMoving(g.guest_id);
      return;
    }
    setFound(g.guest_id);
    requestAnimationFrame(() => {
      scrollerRef.current?.querySelector(`[data-room-grid-guest="${CSS.escape(g.guest_id)}"]`)?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
    });
  };

  const pickOptions = useMemo(() => gridPickerOptions(guests, pickQuery), [guests, pickQuery]);
  // 👥 Someone on the list already has the typed name: said, with where they are, and never added a second time.
  const onList = onAddGuest ? gridGuestNamed(guests, pickQuery) : null;
  const newName = onAddGuest ? gridNewGuestName(pickQuery, guests) : null;
  const pickTable = pick ? [...tables.values()].find((t) => room.blocks.some((b) => b.key === t.key && b.cells.some((c) => c.seat?.tableId === pick.tableId))) ?? null : null;
  const pickNumber = pick ? room.blocks.flatMap((b) => b.cells).find((c) => c.seat?.tableId === pick.tableId && c.seat.seat === pick.seat)?.seat?.n ?? null : null;
  const seatHere = (guestId: string) => {
    if (!pick) return;
    const target: SeatDropTarget = { kind: 'seat', tableId: pick.tableId, seat: pick.seat, occupantId: null };
    setPick(null);
    onDrop(guestId, target);
  };

  const toolFace = 'grid h-11 shrink-0 place-items-center rounded-full text-ink hover:bg-ink/[0.06] disabled:text-ink/30 disabled:hover:bg-transparent';
  const tool = `${toolFace} w-11`;
  /** A tool that is a word (2D · Tips), not an icon. */
  const toolWord = `${toolFace} text-sn-md font-semibold`;
  const movingAt = seatOfGuest(movingGuest);
  const barBtn = 'inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg border border-cream/40 px-4 text-sn-base font-medium text-cream hover:bg-cream/10'; // no-card-ok: a button of the dark bar (its outline is the button's own look)
  return (
    <div className="absolute inset-0 z-[44] flex min-h-0 flex-col bg-page" data-room-grid="" data-room-grid-moving={moving ?? undefined}>
      {/* ── The toolbar: one row, compact on a phone (icons; the words are their names). ── */}
      <div className="flex min-h-12 shrink-0 items-center overflow-x-auto border-b border-ink/10 bg-paper px-1 [scrollbar-width:none] sm:gap-0.5 sm:px-1.5" role="toolbar" aria-label="Seat grid tools" data-room-grid-tools="">
        {/* ‹ 2D is the way back, not the name of what is showing (owner, 17 Dec 2026: "it is showing GRID but the menu is
            showing 2D"). The chevron says "back to"; the room grid is what is open. */}
        {lookPicker ? null : (
          <button type="button" onClick={onClose} aria-label="Back to 2D" title="Back to 2D" className={`${toolWord} grid-flow-col gap-0.5 pl-1 pr-1.5 sm:pl-1.5 sm:pr-2.5`} data-room-grid-close="">
            <ChevronLeft aria-hidden className="h-5 w-5" strokeWidth={1.9} />
            2D
          </button>
        )}
        {lookPicker ? null : <span aria-hidden className="mx-0.5 hidden h-6 w-px shrink-0 bg-ink/10 sm:block" />}
        <button type="button" onClick={onUndo} disabled={!canUndo} aria-label="Undo the last seat change" title="Undo" className={tool} data-room-grid-undo="">
          <Undo2 aria-hidden className="h-5 w-5" strokeWidth={1.9} />
        </button>
        <button
          type="button"
          onClick={() => {
            setFinding((v) => !v);
            setFindQuery('');
          }}
          aria-label="Find a guest"
          aria-expanded={finding}
          title="Find a guest"
          className={tool}
          data-room-grid-find=""
        >
          <Search aria-hidden className="h-5 w-5" strokeWidth={1.9} />
        </button>
        <span aria-hidden className="mx-0.5 hidden h-6 w-px shrink-0 bg-ink/10 sm:block" />
        <button type="button" onClick={() => setZoom((z) => Math.max(ZOOM_MIN, +(z / 1.25).toFixed(3)))} disabled={zoom <= ZOOM_MIN} aria-label="Zoom out" title="Zoom out" className={tool} data-room-grid-zoom="out">
          <Minus aria-hidden className="h-5 w-5" strokeWidth={1.9} />
        </button>
        <button type="button" onClick={() => setZoom(fitZoom())} aria-label="Fit the room" title="Fit the room" className={tool} data-room-grid-zoom="fit">
          <Maximize2 aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.9} />
        </button>
        <button type="button" onClick={() => setZoom((z) => Math.min(ZOOM_MAX, +(z * 1.25).toFixed(3)))} disabled={zoom >= ZOOM_MAX} aria-label="Zoom in" title="Zoom in" className={tool} data-room-grid-zoom="in">
          <Plus aria-hidden className="h-5 w-5" strokeWidth={1.9} />
        </button>
        {status ? <span className="ml-1 hidden min-w-0 flex-1 truncate text-sn-sm text-ink/70 md:block">{status}</span> : null}
        <button
          type="button"
          onClick={() => setListOpen(true)}
          aria-haspopup="dialog"
          className="ml-auto inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-1.5 text-sn-md font-semibold text-ink hover:bg-ink/[0.06] sm:px-2.5"
          data-room-grid-unseated={notSeated.length}
        >
          <Users aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.9} />
          <span className="tabular-nums">{notSeated.length}</span>
          <span className="hidden sm:inline">not seated</span>
          <span className="sr-only sm:hidden">not seated</span>
        </button>
        {viewOnly ? null : (
          <button
            type="button"
            onClick={() => {
              setMoving(null);
              onNoteDone?.();
              setCoachAt(0);
            }}
            aria-label="Tips: how this works" title="How this works" className={`${toolWord} px-2`} data-room-grid-help="">
            Tips
          </button>
        )}
      </div>

      {/* ── Find a guest: its own row under the toolbar, so a phone keeps one line of tools. ── */}
      {finding ? (
        <div className="relative shrink-0 border-b border-ink/10 bg-paper px-2 py-1.5" data-room-grid-find-row="">
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/70" strokeWidth={2} />
            <input
              className="input-field min-h-11 w-full pl-9 text-sn-base"
              type="search"
              autoFocus
              value={findQuery}
              onChange={(e) => setFindQuery(e.target.value)}
              placeholder="Find a guest"
              aria-label="Find a guest"
              autoComplete="off"
              data-room-grid-find-input=""
            />
          </div>
          {findQuery.trim() ? (
            <ul className="mt-1 flex max-h-56 flex-col overflow-y-auto" aria-label="Guests found">
              {findHits.length === 0 ? <li className="px-2 py-2 text-sn-md text-ink/70">No name matches</li> : null}
              {findHits.map((g) => (
                <li key={g.guest_id}>
                  <button type="button" onClick={() => goTo(g)} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sn-base text-ink hover:bg-ink/[0.06]" data-room-grid-found={g.guest_id}>
                    <span className="min-w-0 flex-1 truncate">{g.name}</span>
                    <span className="shrink-0 text-sn-sm text-ink/70">{g.seated_table_id ? 'Show seat' : 'Not seated · pick up'}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* ── The room. It pans by its own scroll (one finger); two fingers pinch it; a held name is the drag. ── */}
      <div ref={scrollerRef} className="relative min-h-0 flex-1 overflow-auto overscroll-contain" style={{ touchAction: 'pan-x pan-y' }} data-room-grid-scroll="">
        {room.blocks.length === 0 ? (
          <p className="p-6 text-sn-base text-ink/70">No tables yet. Add tables on the 2D plan, then seat everyone here.</p>
        ) : (
          <div
            ref={drag.listRef}
            onPointerDown={viewOnly ? undefined : drag.onPointerDown}
            className={`relative m-3 grid w-max ${typeOf(zoom)}`}
            style={{ gridTemplateColumns: `repeat(${room.cols}, ${cw}px)`, gridTemplateRows: `repeat(${room.rows}, ${ch}px)`, marginTop: padTop }}
            role="group"
            aria-label="The room, every seat a name"
            data-room-grid-room=""
            data-room-grid-zoom={zoom}
          >
            {room.blocks.map((b) => {
              const t = tables.get(b.key);
              const tone = t?.tone ?? 'plain';
              return (
                <div key={b.key} className="contents" data-room-grid-table={b.key} data-room-grid-shape={b.shape}>
                  <div
                    {...(t && t.seats > 0 && t.seated >= t.seats
                      ? { role: 'button', tabIndex: 0, onClick: () => sayFull(b.key), onKeyDown: (e: { key: string }) => (e.key === 'Enter' ? sayFull(b.key) : undefined), 'data-room-grid-full': '' }
                      : null)}
                    className={`flex min-w-0 flex-col items-center justify-center gap-0.5 overflow-hidden border border-ink/25 px-1 text-center font-semibold ${PLATE[tone]}`}
                    style={{ gridColumn: `${b.col + b.plate.col + 1} / span ${b.plate.w}`, gridRow: `${b.row + b.plate.row + 1} / span ${b.plate.h}` }}
                    data-room-grid-plate={tone}
                  >
                    <span className={b.shape === 'bar' && b.plate.h > 2 ? '[writing-mode:vertical-rl] rotate-180 whitespace-nowrap' : 'line-clamp-2 break-words leading-tight'}>{t?.label ?? ''}</span>
                    {t && b.shape !== 'bar' && !small ? (
                      <span className="text-sn-2xs font-medium tabular-nums opacity-80">
                        {formatCount(t.seated)}/{formatCount(t.seats)}
                      </span>
                    ) : null}
                  </div>
                  {b.cells.map((c) => {
                    const at: CSSProperties = { gridColumn: b.col + c.col + 1, gridRow: b.row + c.row + 1 };
                    if (!c.seat) {
                      return (
                        <div
                          key={`x${c.col}-${c.row}`}
                          aria-hidden
                          className="border border-dashed border-ink/10 bg-ink/[0.03]"
                          style={at}
                          data-room-grid-spare=""
                        />
                      );
                    }
                    const { tableId, seat, n } = c.seat;
                    const g = occupantOf(tableId, seat);
                    const isMover = !!g && g.guest_id === moving;
                    const lit = !!g && g.guest_id === found;
                    const words = viewOnly
                      ? `${g ? g.name : 'Open'}, ${t?.label ?? 'table'} seat ${n}`
                      : movingGuest
                      ? isMover
                        ? `${g!.name}, seat ${n}, moving. Tap to put down`
                        : g
                          ? `Swap ${movingGuest.name} with ${g.name}, ${t?.label ?? 'table'} seat ${n}`
                          : `Move ${movingGuest.name} to ${t?.label ?? 'table'} seat ${n}`
                      : g
                        ? `${g.name}, ${t?.label ?? 'table'} seat ${n}. Tap to move, swap or unseat`
                        : `${t?.label ?? 'Table'} seat ${n}, open. Seat a guest`;
                    return (
                      <button
                        key={gridCellKey(tableId, seat)}
                        type="button"
                        onClick={drag.tap(() => tapCell({ tableId, seat, guestId: g?.guest_id ?? null }))}
                        aria-pressed={g ? isMover : undefined}
                        aria-label={words}
                        title={g ? g.name : undefined}
                        className={`group relative flex min-h-0 min-w-0 items-center justify-center overflow-hidden border border-ink/25 px-0.5 text-center leading-[1.15] outline-none focus-visible:z-[1] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-terracotta data-[seat-open-over]:z-[1] data-[seat-open-over]:bg-terracotta/15 data-[seat-open-over]:ring-2 data-[seat-open-over]:ring-inset data-[seat-open-over]:ring-terracotta ${
                          viewOnly ? 'bg-frame text-ink' : g ? 'cursor-grab bg-frame text-ink active:cursor-grabbing' : movingGuest ? 'bg-terracotta/[0.07]' : 'bg-frame hover:bg-terracotta/10'
                        } ${isMover ? 'ring-2 ring-inset ring-terracotta' : ''} ${lit ? 'z-[1] ring-[3px] ring-inset ring-terracotta' : ''}`}
                        style={{ ...at, ...(g ? GRIP_STYLE : null), ...(drag.lifted && drag.lifted === g?.guest_id ? { opacity: 0.3 } : null) }}
                        data-room-grid-cell={gridCellKey(tableId, seat)}
                        data-room-grid-seat={n}
                        data-room-grid-guest={g?.guest_id}
                        data-seat-open-drop={gridCellKey(tableId, seat)}
                        data-seat-open-chair={g ? g.guest_id : 'empty'}
                        data-seat-open-grip={g ? g.guest_id : undefined}
                      >
                        <span aria-hidden className={`pointer-events-none absolute left-0.5 top-0 text-sn-2xs tabular-nums leading-none text-ink/45 ${small ? 'hidden' : ''}`}>
                          {n}
                        </span>
                        {g ? (
                          <span className={small ? 'min-w-0 truncate' : 'line-clamp-2 min-w-0 break-words'}>{small ? g.short || shortName(g.name) : g.name}</span>
                        ) : viewOnly ? null : (
                          <Plus aria-hidden className={`h-3.5 w-3.5 text-ink/30 ${movingGuest ? '' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'}`} strokeWidth={2} />
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
        {/* Room to scroll the last row clear of the bar. */}
        <div aria-hidden className="h-60" />
      </div>

      {/* ── What the colours mean. ── */}
      <div className="flex min-h-8 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-ink/10 bg-paper px-3 py-1 text-sn-xs text-ink/70" data-room-grid-legend="">
        {ROOM_GRID_LEGEND.map((l) => (
          <span key={l.tone} className="inline-flex items-center gap-1">
            <i aria-hidden className={`h-3 w-3 border border-ink/25 ${PLATE[l.tone]}`} />
            {l.label}
          </span>
        ))}
      </div>

      {/* ── THE BAR (owner, 15 Dec 2026: "this one"): dark, at the foot, over the room. Someone picked up → who, where, and
          Open Card · Unseat · Cancel; after a change → what it did, with Undo. Full width on a phone, its buttons 44 px. ── */}
      {movingGuest || note || full ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[3] flex justify-center px-2 pb-[max(2.75rem,calc(env(safe-area-inset-bottom)+2.75rem))]" data-room-grid-bar-hold="">
          <div
            role="status"
            className="pointer-events-auto flex w-full max-w-3xl flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-ink px-4 py-3 text-cream shadow-lg" // no-card-ok: the owner's dark action bar (15 Dec 2026, "this one"): a floating bar over the room, not a frame
            data-room-grid-bar={movingGuest ? 'moving' : full ? 'full' : 'done'}
          >
            {movingGuest ? (
              <>
                <p className="min-w-[12rem] flex-1 text-sn-base leading-snug" data-room-grid-bar-words="">
                  {viewOnly ? `${movingGuest.name} · ${movingAt ? `${movingAt.table}, seat ${movingAt.n}` : 'not seated'}` : <>{gridMovingWords(movingGuest.name, movingAt)}</>}
                </p>
                <span className="flex shrink-0 flex-wrap items-center gap-2">
                  {onOpenCard ? (
                    <button type="button" onClick={() => onOpenCard(movingGuest.guest_id)} className={barBtn} data-room-grid-bar-card="">
                      Open Card
                    </button>
                  ) : null}
                  {movingGuest.seated_table_id && !viewOnly ? (
                    <button
                      type="button"
                      onClick={() => {
                        const id = movingGuest.guest_id;
                        setMoving(null);
                        onDrop(id, GRID_UNSEAT);
                      }}
                      className={barBtn}
                      data-room-grid-bar-unseat=""
                    >
                      Unseat
                    </button>
                  ) : null}
                  <button type="button" onClick={() => setMoving(null)} className={barBtn} data-room-grid-bar-cancel="">
                    {viewOnly ? 'Close' : 'Cancel'}
                  </button>
                </span>
              </>
            ) : full ? (
              <>
                <p className="min-w-[12rem] flex-1 text-sn-base leading-snug" data-room-grid-bar-words="">
                  {full.words.text}
                </p>
                <span className="flex shrink-0 flex-wrap items-center gap-2">
                  {full.words.more && full.table.more && onAddChair ? (
                    <button
                      type="button"
                      onClick={() => {
                        setFullAt(null);
                        onAddChair(full.table.key);
                      }}
                      className={barBtn}
                      data-room-grid-bar-chair=""
                    >
                      Add a chair
                    </button>
                  ) : null}
                  <button type="button" onClick={() => setFullAt(null)} aria-label="Close" className={`${barBtn} px-3`} data-room-grid-bar-close="">
                    <X aria-hidden className="h-4 w-4" strokeWidth={2} />
                  </button>
                </span>
              </>
            ) : (
              <>
                <p className="min-w-[12rem] flex-1 text-sn-base leading-snug" data-room-grid-bar-words="">
                  {note}
                </p>
                <span className="flex shrink-0 flex-wrap items-center gap-2">
                  {canUndo ? (
                    <button type="button" onClick={onUndo} className={barBtn} data-room-grid-bar-undo="">
                      Undo
                    </button>
                  ) : null}
                  <button type="button" onClick={() => onNoteDone?.()} aria-label="Close" className={`${barBtn} px-3`} data-room-grid-bar-close="">
                    <X aria-hidden className="h-4 w-4" strokeWidth={2} />
                  </button>
                </span>
              </>
            )}
          </div>
        </div>
      ) : null}

      {/* ── The how-to note: a small card over the room's foot, never over the toolbar. ── */}
      {coachAt !== null && !viewOnly && ROOM_GRID_COACH[coachAt] && !movingGuest && !note && !full ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-10 z-[2] flex justify-center px-3" data-room-grid-coach={coachAt}>
          <div
            role="note"
            className="pointer-events-auto flex w-full max-w-sm flex-col gap-2 rounded-xl bg-ink p-3.5 text-cream shadow-lg" // no-card-ok: a how-to note in the bar's own dark look, floating over the room
          >
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sn-xs font-medium opacity-70">
                  Tip {formatCount(coachAt + 1)} of {formatCount(ROOM_GRID_COACH.length)}
                </p>
                <p className="text-sn-base font-semibold">{ROOM_GRID_COACH[coachAt]!.title}</p>
                <p className="mt-0.5 text-sn-md opacity-90">{ROOM_GRID_COACH[coachAt]!.body}</p>
              </div>
              <button type="button" onClick={() => coachNext(true)} aria-label="Close the tips" className="-mr-1.5 -mt-1.5 grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-cream/10" data-room-grid-coach-close="">
                <X aria-hidden className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => coachNext(false)} className="inline-flex min-h-11 items-center rounded-lg border border-cream/40 px-4 text-sn-md font-semibold text-cream hover:bg-cream/10" data-room-grid-coach-next="">
                {coachAt + 1 < ROOM_GRID_COACH.length ? 'Next' : 'Got it'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ── An open seat: who sits here. ── */}
      <Sheet open={pick !== null} onClose={() => setPick(null)} labelledById="room-grid-pick-title" title={pickTable && pickNumber ? `${pickTable.label} · seat ${pickNumber}` : 'Seat a guest'}>
        <div className="flex min-w-0 flex-col gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1" data-room-grid-picker="">
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/70" strokeWidth={2} />
            <input
              className="input-field min-h-11 w-full pl-9 text-sn-base"
              type="search"
              value={pickQuery}
              onChange={(e) => setPickQuery(e.target.value)}
              placeholder={onAddGuest ? 'Find a name, or type a new one' : 'Find a name'}
              aria-label="Find a name"
              autoComplete="off"
              data-room-grid-picker-search=""
            />
          </div>
          <ul className="flex min-w-0 flex-col" aria-label="Guests with no seat yet">
            {pickOptions.map((g) => (
              <li key={g.guest_id}>
                <button type="button" onClick={() => seatHere(g.guest_id)} className="flex min-h-11 w-full items-center rounded-lg px-2 text-left text-sn-base text-ink hover:bg-ink/[0.06]" data-room-grid-pick={g.guest_id}>
                  <span className="min-w-0 flex-1 truncate">{g.name}</span>
                </button>
              </li>
            ))}
            {pickOptions.length === 0 && !onList ? (
              <li className="px-2 py-2 text-sn-md text-ink/70">{notSeated.length === 0 ? 'Everyone coming has a seat.' : 'No name matches.'}</li>
            ) : null}
          </ul>
          {newName && pick ? (
            <ActionButton
              tone="neutral"
              icon={UserPlus}
              label={`Add “${newName}” as a new guest`}
              onClick={() => {
                const cell = { tableId: pick.tableId, seat: pick.seat };
                setPick(null);
                onAddGuest?.(newName, cell);
              }}
              data-room-grid-add-guest=""
            />
          ) : onList ? (
            <p className="px-2 text-sn-md text-ink/70" data-room-grid-on-list="">
              {gridOnListWords(onList, seatOfGuest(onList)?.table ?? null)}
            </p>
          ) : onAddGuest ? (
            <p className="px-2 text-sn-sm text-ink/60">Not on the list yet? Type their name to add them here.</p>
          ) : null}
        </div>
      </Sheet>

      {/* ── Not seated: the list. A name tapped is picked up — the next open cell is theirs. ── */}
      <Sheet open={listOpen} onClose={() => setListOpen(false)} labelledById="room-grid-unseated-title" title={`${notSeated.length} not seated`}>
        <div className="flex min-w-0 flex-col gap-1 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1" data-room-grid-unseated-list="">
          {notSeated.length === 0 ? <p className="px-2 py-2 text-sn-base text-ink/70">Everyone coming has a seat.</p> : viewOnly ? null : <p className="px-2 text-sn-sm text-ink/60">Tap a name, then tap an empty cell.</p>}
          <ul className="flex min-w-0 flex-col">
            {notSeated.map((g) => (
              <li key={g.guest_id}>
                <button
                  type="button"
                  onClick={() => {
                    setListOpen(false);
                    setMoving(g.guest_id);
                  }}
                  className="flex min-h-11 w-full items-center rounded-lg px-2 text-left text-sn-base text-ink hover:bg-ink/[0.06]"
                  data-room-grid-unseated-pick={g.guest_id}
                >
                  <span className="min-w-0 flex-1 truncate">{g.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </Sheet>
    </div>
  );
}
