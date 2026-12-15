'use client';

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { ArrowLeftRight, Armchair, Check, Search, UserMinus, Users, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { SwipeToDelete } from '@/app/_components/swipe-to-delete';
import gs from '@/app/dashboard/[eventId]/guests/_components/guests-screen.module.css';
import { useRowState } from '@/app/dashboard/[eventId]/guests/_components/use-row-state';
import { dragBandOf, dragEdgeStep, dragScrollBy, dragScrollerOf } from '@/lib/drag-edge-scroll';
import { TAP_SLOP_MOUSE, TAP_SLOP_TOUCH } from '@/lib/march-drag';
import {
  NAMES_ON_A_CARD,
  SEAT_HOLD_MS,
  cardUnits,
  nameChipWords,
  namesWithinCap,
  planSeatAll,
  readSeatDrop,
  SEAT_FILTER_BYS,
  seatAllButtonWords,
  seatDropAttrs,
  seatFilterChoices,
  seatFilterValue,
  seatNameMatches,
  seatTallyWords,
  type SeatAllPlan,
  type SeatCardLook,
  type SeatDropTarget,
  type SeatFilterBy,
} from '@/lib/seat-list-drop';
import { PillSelector } from '@/app/_components/pill-selector';
import { PickMenu } from '../../website/editor/_components/pick-menu';
import { formatCount } from '@/lib/format-number';
import { VipMark } from './vip-mark';
import { CardSuggestion, SeatCheckLine } from './seat-check';
import type { SeatCheckState, SeatSuggestion } from '@/lib/seat-check';
import { RiseScreen, WithRiseClose } from '@/app/_components/rise/rise-screen';
import { dropGhost, ghostAt, liftGhost } from '@/lib/lift';
import { SheetGroup } from '@/app/_components/sheet-groups';
import { SEAT_PICK_HINT } from '@/lib/seat-plan-details';

/**
 * 🪑 GUESTS › SEATS › LIST — EVERY TABLE AS A CARD (owner 20 Nov 2026, Guests redesign pick 5, drawing
 * `prototypes/guests_redesign_2026-11-20/` §4; it replaces the 1 Nov "Guests list grouped by table" headers).
 *
 *   · the counts in words — "34 seated · 0 to seat · 9 tables · 43 empty chairs";
 *   · a card per table: name · VIP · "7 of 10" · its faces · dotted empty chairs ("+N empty" past ten). "To seat" is the
 *     first card while anyone coming has no seat;
 *   · a tap RISES the table full screen: its people (rows drawn with the Guest list's own stylesheet,
 *     `guests-screen.module.css`, imported, never copied) · one "N empty seats · Add a guest" row whose list stays open
 *     so names are tapped one after another (round two, pick 5) · "This table" (the editor's Shape ▾ · Seats − N + ·
 *     VIP) with Rename and Done at the bottom.
 *
 * MOVING SOMEONE — two ways, one answer (`lib/seat-list-drop.ts › planSeatDrop`):
 *   · press and hold a guest (a mouse: press and move), drag, let go on a seat or a card — the list scrolls by itself
 *     near its top or bottom edge (THE shared edge scroll, `lib/drag-edge-scroll.ts`);
 *   · "tap · move": Move (or Seat) picks them up and the table closes; the card tapped next is where they go (its next
 *     free seat).
 * Presentational: every write is the seat plan's own (the editor hands in its handlers), so nothing new saves.
 */

export type SeatListGuest = {
  id: string;
  name: string;
  initials: string;
  photo: string | null;
  side: 'bride' | 'groom' | 'both';
  /** Who placed the seat, spoken with it ("placed by you", lib/seat-why.ts); absent = not recorded. */
  placed?: string | null;
  /** Who brings this guest (`guests.plus_one_of_guest_id`) — on a card they draw joined to them as ONE unit. */
  plusOneOf?: string | null;
  /** The short name a Names chip wears ("Maria C.", "Tita Odette" — `seatShortName`). */
  short?: string | null;
  /** The short name of the guest who brings them — a +1 sitting apart from them reads "Ramon's +1" on a Names chip. */
  bringer?: string | null;
  /** A principal sponsor under "+1s · nearest": moves (and is drawn) apart from their +1. */
  movesAlone?: boolean;
  /** A principal sponsor's +1 under "+1s · nearest" — their card says "Their +1s · nearest the Principal Sponsors". */
  nearestPlusOne?: boolean;
  /** Their seat is locked (#17) — a hand move answers "Locked · Unlock to move". */
  locked?: boolean;
  /** 🪑 People step: their group on the guest list (its label) — the table sheet's Group filter. */
  group?: string | null;
  /** 🪑 People step: their role on the guest list, in the couple's words — the table sheet's Role filter. */
  role?: string | null;
};

/** One chair: its piece and index there (`seat`, what a write names), and its number on the whole table (`n`, from 1, in
 *  walking order — the plan's ONE chair order, `unitChairs`): what every word here says. */
export type SeatListSeat = { tableId: string; seat: number; n: number; guest: SeatListGuest | null };
export type SeatListUnit = {
  key: string;
  label: string;
  seated: number;
  capacity: number;
  seats: SeatListSeat[];
  vip?: boolean;
  /** 🪑 The kind's one line under the name (seat plan § 4.7 · E): "Kept free for surprise guests" on a Spare table. */
  kindLine?: string | null;
};

const HOLD_MS = SEAT_HOLD_MS;
/** Where a held guest would land — lit while the finger is over it (set straight on the DOM, no re-render). */
const OVER =
  'data-[seat-drop-over]:rounded-xl data-[seat-drop-over]:bg-terracotta/10 data-[seat-drop-over]:outline data-[seat-drop-over]:outline-2 data-[seat-drop-over]:outline-terracotta';
const UNSEATED = 'unseated';

type Pending = { id: string; el: HTMLElement; x: number; y: number; touch: boolean; pid: number; timer: ReturnType<typeof setTimeout> | null };
type Drag = { id: string; ghost: HTMLElement; ox: number; oy: number; x: number; y: number; scroller: HTMLElement };

function sideClass(side: SeatListGuest['side']): string {
  return side === 'bride' ? gs.sideBride ?? '' : side === 'groom' ? gs.sideGroom ?? '' : gs.sideBoth ?? '';
}

export function SeatList({
  units,
  unseated,
  pickedId,
  canEdit,
  open,
  onToggle,
  onOpenGuest,
  onPick,
  onRemove,
  onSeatHere,
  onFull,
  headTools,
  renaming,
  tableTools,
  clearTable,
  onDrop,
  dim = () => false,
  cardLook = 'faces',
  suggest = () => null,
  onTakeSuggestion,
  check = null,
  onSeatAll,
  seatedTotal,
}: {
  units: SeatListUnit[];
  /** The coming guests with no seat. */
  unseated: SeatListGuest[];
  /** The guest being moved by "tap · move" — the next seat tapped is theirs. */
  pickedId: string | null;
  /** Edit is held (the seat plan's lock) — without it the list reads, and nothing on it moves anyone. */
  canEdit: boolean;
  /** The open (picked) headers — held by the editor, so the thumb row's ⇕ opens or folds them all. */
  open: ReadonlySet<string>;
  onToggle: (key: string) => void;
  /** Tap a guest: their guest card (edit there) — or, while someone else is picked, the two trade (the editor's `tapFace`). */
  onOpenGuest: (guestId: string) => void;
  /** Swap / Seat: pick them up ("tap · move"). */
  onPick: (guestId: string) => void;
  /** Remove: their seat goes, they go back to "To seat". */
  onRemove: (guestId: string) => void;
  /** An empty seat tapped while someone is picked: they sit here. */
  onSeatHere: (tableId: string, seat: number) => void;
  /** A FULL table's card pressed while someone is picked: say so in one line ("Table 1 is full"); the pick stays. */
  onFull?: (table: string) => void;
  /** An empty seat's Add ▾ (who comes and has no seat) — the shared dropdown, drawn by the editor. */
  addMenu: (tableId: string, seat: number) => ReactNode;
  /** ✎ on the picked table's header (null = none for this table). */
  headTools: (key: string) => ReactNode;
  /** The table's name box while it is being renamed (null = not renaming) — drawn under its header, which stays. */
  renaming: (key: string) => ReactNode;
  /** Type ▾ · seats − N + — under the picked table's header. */
  tableTools: (key: string) => ReactNode;
  /** 🧹 Clear this table (owner 10 Dec 2026) — its line and button, drawn by the editor at the sheet's foot. */
  clearTable?: (key: string) => ReactNode;
  /** A guest let go on a seat (or on "To seat"). */
  onDrop: (guestId: string, target: SeatDropTarget) => void;
  /** ⇅ A guest the shared Show or the search leaves out — drawn faint, their seat still taken. */
  dim?: (guestId: string) => boolean;
  /** ⇅ On the cards: Faces or Names. */
  cardLook?: SeatCardLook;
  /** ✦ Seat plan S — the strip a table card draws under it (the dry run's suggestion), or null. */
  suggest?: (unitKey: string) => { suggestion: SeatSuggestion; names: readonly string[]; seats: readonly number[] } | null;
  onTakeSuggestion?: (s: SeatSuggestion) => void;
  /** ✦ The seat check's ONE line under the counts — null while there is no engine to ask. */
  check?: { state: SeatCheckState; onOpen: () => void; onRetry: () => void } | null;
  /** 🪑 People step · Seat all here: the planned whole units per table (`planSeatAll`), the table's name, and the names
   *  of who did not fit. The editor writes it (the shipped `assignGroup`) with one Undo. Absent = no Seat all. */
  onSeatAll?: (plan: SeatAllPlan, table: string, leftNames: string[]) => void;
  /** 🪑 The headline's seated total — THE one reader's (`countSeated`, handed in by the editor), never a sum of the cards. */
  seatedTotal: number;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  /* ⇔ ONE state for every row's buttons (Swap · Remove), the Guests list's own fit (BUTTON_RULE 3a). */
  useRowState(listRef, [units, unseated, open, canEdit, pickedId]);

  /* ── the drag (press · hold · drag · let go) ─────────────────────────────────────────────────────────────────── */
  const pending = useRef<Pending | null>(null);
  const drag = useRef<Drag | null>(null);
  const over = useRef<HTMLElement | null>(null);
  const raf = useRef(0);
  const swallow = useRef(false);
  const [lifted, setLifted] = useState<string | null>(null);
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;
  /** How many people move when this guest is lifted — their unit as the cards draw it (`cardUnits`). */
  const unitSizeRef = useRef<(id: string) => number>(() => 1);
  unitSizeRef.current = (id: string) => {
    for (const people of [...units.map((u) => u.seats.flatMap((x) => (x.guest ? [x.guest] : []))), unseated]) {
      const unit = cardUnits(people).find((un) => un.some((g) => g.id === id));
      if (unit) return unit.length;
    }
    return 1;
  };

  const mark = (el: HTMLElement | null) => {
    if (over.current === el) return;
    over.current?.removeAttribute('data-seat-drop-over');
    over.current = el;
    el?.setAttribute('data-seat-drop-over', '');
  };
  const hit = (d: Drag) => {
    const el = document.elementFromPoint(d.x, d.y) as HTMLElement | null;
    const zone = el?.closest<HTMLElement>('[data-seat-drop]') ?? null;
    // 🧑‍🤝‍🧑 A card without a chair for each of the lifted unit never lights (nor takes the drop).
    const room = zone?.dataset.seatDropRoom;
    const fits = room === undefined || Number(room) >= unitSizeRef.current(d.id);
    mark(zone && fits && listRef.current?.contains(zone) ? zone : null);
  };
  const loop = () => {
    const d = drag.current;
    if (!d) return;
    /* ✋ Near the list's edge it scrolls by itself, faster the nearer — THE shared edge scroll (owner 2026-11-01). */
    const v = dragEdgeStep(d.y, dragBandOf(d.scroller));
    if (v) {
      dragScrollBy(d.scroller, v);
      hit(d);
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
    const r = p.el.getBoundingClientRect();
    const ghost = p.el.cloneNode(true) as HTMLElement;
    ghost.setAttribute('aria-hidden', 'true');
    ghost.removeAttribute('data-seat-drop');
    ghost.dataset.seatGhost = '';
    Object.assign(ghost.style, {
      position: 'fixed',
      left: '0',
      top: '0',
      width: `${r.width}px`,
      margin: '0',
      zIndex: '9999',
      pointerEvents: 'none',
      background: 'var(--gs-paper, rgb(var(--color-cream)))',
      borderRadius: 'var(--m-r-md)',
      // THE ONE LIFT (MOTION_STANDARD § 4 #15): the translate only — the size and the shadow are `.sn-m-lift`'s.
      transform: ghostAt(r.left, r.top),
      willChange: 'transform',
    });
    liftGhost(ghost);
    (listRef.current?.closest('[data-guests-screen]') ?? document.body).appendChild(ghost);
    drag.current = { id: p.id, ghost, ox: x - r.left, oy: y - r.top, x, y, scroller: dragScrollerOf(p.el) };
    ghost.style.transform = ghostAt(x - drag.current.ox, y - drag.current.oy);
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
    const zone = over.current;
    mark(null);
    if (!d) return;
    void dropGhost(d.ghost);
    setLifted(null);
    // The click a lift ends with is not a tap on the row under it.
    swallow.current = true;
    setTimeout(() => (swallow.current = false), 0);
    const target = drop && zone ? readSeatDrop(zone.dataset) : null;
    if (target) onDropRef.current(d.id, target);
  };
  const onMove = (e: PointerEvent) => {
    const p = pending.current;
    if (!p || e.pointerId !== p.pid) return;
    if (!drag.current) {
      const moved = Math.hypot(e.clientX - p.x, e.clientY - p.y);
      if (p.touch) {
        // Moving before the hold ends is a scroll — let it be one.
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
    d.ghost.style.transform = ghostAt(d.x - d.ox, d.y - d.oy);
    hit(d);
  };
  /* The window listeners are stable functions that call the latest handlers. */
  const handlers = useRef({ onMove, end });
  handlers.current = { onMove, end };
  const moveL = useCallback((e: PointerEvent) => handlers.current.onMove(e), []);
  const upL = useCallback(() => handlers.current.end(true), []);
  const cancelL = useCallback(() => handlers.current.end(false), []);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!canEdit || e.button !== 0 || drag.current || pending.current) return;
    const t = e.target as HTMLElement;
    // A row's own buttons (Swap · Remove · Add ▾) are pressed, never dragged.
    if (t.closest('[data-row-acts]')) return;
    const el = t.closest<HTMLElement>('[data-seat-drag]');
    if (!el) return;
    const id = el.dataset.seatDrag!;
    const touch = e.pointerType !== 'mouse';
    pending.current = { id, el, x: e.clientX, y: e.clientY, touch, pid: e.pointerId, timer: null };
    if (touch) pending.current.timer = setTimeout(() => lift(e.clientX, e.clientY), HOLD_MS);
    window.addEventListener('pointermove', moveL, { passive: false });
    window.addEventListener('pointerup', upL);
    window.addEventListener('pointercancel', cancelL);
  };
  /* 📱 While a guest is lifted the list must not scroll under the finger (its edges scroll it instead). On the list
     from the start — a browser decides at touchstart whether anything may block its scroll. */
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

  const tap = (fn: () => void) => () => {
    if (swallow.current) return;
    fn();
  };

  /* ── a row ─────────────────────────────────────────────────────────────────────────────────────────────────── */
  const guestRow = (g: SeatListGuest, where: { tableId: string; seat: number; n: number; table: string } | null) => {
    const picked = pickedId === g.id;
    const meta = where ? `Seat ${formatCount(where.n)}${g.placed ? ` · ${g.placed}` : ''}` : 'No seat yet';
    const drop = where ? seatDropAttrs({ kind: 'seat', tableId: where.tableId, seat: where.seat, occupantId: g.id }) : {};
    const open = tap(() => onOpenGuest(g.id));
    const key = where ? `${where.tableId}:${where.seat}` : `u:${g.id}`;
    const row = (
      <div
        key={key}
        className={`${gs.g} ${picked ? gs.picked : ''} ${OVER}`}
        data-seat-row=""
        data-seat-guest={g.id}
        data-seat-drag={canEdit ? g.id : undefined}
        data-seat-dim={dim(g.id) ? '' : undefined}
        data-seat-lifted={lifted === g.id ? '' : undefined}
        style={ROW_STYLE(dim(g.id) || lifted === g.id)}
        {...drop}
      >
        <button
          type="button"
          className={gs.ava}
          onClick={open}
          aria-label={`${g.name}, ${where ? `${where.table}, seat ${where.n}` : 'no seat yet'}${g.placed ? `, ${g.placed}` : ''}`}
          aria-pressed={picked}
        >
          {g.photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- avatar hosts vary (R2 / Google), as the Guests row's own
            <img src={g.photo} alt="" width={40} height={40} loading="lazy" />
          ) : (
            g.initials
          )}
        </button>
        <button type="button" className={gs.who} onClick={open} data-row-name="">
          <div className={gs.nm}>
            <span aria-hidden className={`${gs.dot} ${sideClass(g.side)}`} />
            <span className={gs.nmt}>{g.name}</span>
          </div>
          <div className={gs.meta}>{picked ? `Moving — ${SEAT_PICK_HINT}` : g.locked ? `${meta} · Locked` : meta}</div>
        </button>
        {canEdit ? (
          <span className={gs.acts} data-fit-row="" data-row-acts="">
            <ActionButton
              tone="neutral"
              icon={where ? ArrowLeftRight : Armchair}
              label={where ? 'Move' : 'Seat'}
              name={`${where ? 'Move' : 'Seat'} ${g.name}`}
              onClick={() => {
                // 🪑 Move picks them up; the cards are then where they go (a card = its next free seat).
                onPick(g.id);
                close();
              }}
              data-testid="seat-row-pick"
            />
          </span>
        ) : null}
      </div>
    );
    /* 👈 OFF THE SEAT IS THE ROW'S SWIPE (owner 2026-11-03, DECISION_LOG "SWIPE LEFT TO DELETE ON EVERY LIST ROW — NO
       VISIBLE ✕ ON ROWS"): the row's red Remove left; a left swipe (a computer: the hover button at the row's end) is
       the same `onRemove` → the editor's `unseat`, whose toast carries the Undo that puts them back on the same chair.
       A press-and-hold still lifts the row to drag (the swipe lets go of a finger held still, SWIPE_HOLD_MS). */
    if (!canEdit || !where) return row;
    return (
      <SwipeToDelete
        key={key}
        label={`Remove ${g.name} from the seat`}
        word="Remove"
        icon={UserMinus}
        radiusClass=""
        surfaceClass="bg-[var(--gs-paper,rgb(var(--color-cream)))]"
        onDelete={(close) => {
          close();
          onRemove(g.id);
        }}
      >
        {row}
      </SwipeToDelete>
    );
  };
  /* ═══ 🪑 EVERY TABLE AS A CARD (owner 20 Nov 2026, Guests redesign pick 5 — "Seats › List shows every table as a card
     (name · "7 of 10" · faces · dotted empty chairs); tap a table → it rises full screen with its people, one "N empty
     seats · Add a guest" row, and Shape · Seats · VIP at the bottom"; round two pick 5 — "the list stays open so names are
     tapped one after another"). Drawing `prototypes/guests_redesign_2026-11-20/` §4. The rows, the drag, Move (the
     shipped "tap · move"), the swipe off a seat and every write are the ones above — only where they are drawn changed. */
  const seatedAll = seatedTotal;
  const emptyAll = units.reduce((n, u) => n + Math.max(0, u.capacity - u.seated), 0);
  /** The table (or "To seat") risen full screen — null = the cards. */
  const [sheet, setSheet] = useState<string | null>(null);
  /* ⇔ The risen table's rows are one group too (Move · Seat fit as one — icon + word, word, or icon). */
  const sheetRef = useRef<HTMLDivElement>(null);
  useRowState(sheetRef, [sheet, units, unseated, canEdit, pickedId]);
  /* A search or a count door that opens ONE table in the editor's `open` (goToFound · openUnseated) raises it here. The
     editor's set is only a doorbell now: it is emptied on arrival and whenever the risen table closes, so the same table
     can ring again (a second Enter on the same search). More than one key added at once is never a raise. */
  const seenOpen = useRef<ReadonlySet<string>>(open);
  const onToggleRef = useRef(onToggle);
  onToggleRef.current = onToggle;
  const arrivalCleared = useRef(false);
  useEffect(() => {
    // The editor opens one header on arrival (its old "first table" rule) — nothing is risen on arrival, so let it go.
    // Once only: a toggle run twice (React's development double-run) would put it back.
    if (arrivalCleared.current) return;
    arrivalCleared.current = true;
    for (const k of seenOpen.current) onToggleRef.current(k);
  }, []);
  useEffect(() => {
    const before = seenOpen.current;
    seenOpen.current = open;
    const added = [...open].filter((k) => !before.has(k));
    if (added.length === 1) setSheet(added[0]!);
  }, [open]);
  const close = () => {
    if (sheet && seenOpen.current.has(sheet)) onToggleRef.current(sheet);
    setSheet(null);
  };
  const unit = sheet && sheet !== UNSEATED ? (units.find((u) => u.key === sheet) ?? null) : null;
  // A table deleted (or renamed into another unit) while risen: back to the cards.
  useEffect(() => {
    if (sheet && sheet !== UNSEATED && !unit) close();
    if (sheet === UNSEATED && unseated.length === 0) close();
  }, [sheet, unit, unseated.length]);
  /** A table's free seats, in order. */
  const freeOf = (u: SeatListUnit) => u.seats.filter((x) => !x.guest);
  /** "Seats 5 to 10" · "Seat 7" · "Seats 2, 5 and 9". */
  const seatWords = (free: SeatListSeat[]): string => {
    const n = free.map((x) => x.n);
    if (n.length === 1) return `Seat ${formatCount(n[0]!)}`;
    const run = n.every((v, i) => i === 0 || v === n[i - 1]! + 1);
    if (run) return `Seats ${formatCount(n[0]!)} to ${formatCount(n[n.length - 1]!)}`;
    return `Seats ${n.slice(0, -1).map(formatCount).join(', ')} and ${formatCount(n[n.length - 1]!)}`;
  };
  /** A face on a card — the photo, or the initials on the side's tint. */
  const chip = (g: SeatListGuest, key: string) => (
    <span
      key={key}
      className="relative inline-grid h-[26px] w-[26px] shrink-0 place-items-center overflow-hidden rounded-full bg-ink/[0.06] text-[9.5px] font-bold text-ink/70"
      data-seat-card-face=""
      data-seat-face={g.id}
      // ⇅ A guest the shared Show or the search leaves out is faint on the card too — their chair is still taken.
      data-seat-dim={dim(g.id) ? '' : undefined}
      style={dim(g.id) ? { opacity: 0.3 } : undefined}
    >
      {g.photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- avatar hosts vary (R2 / Google), as the rows' own
        <img src={g.photo} alt="" width={26} height={26} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        g.initials
      )}
    </span>
  );
  /** 🧑‍🤝‍🧑 A unit on a card — ONE joined face pair (Faces) or ONE name chip (Names). */
  const unitChip = (unit: SeatListGuest[]) => {
    const lead = unit[0]!;
    const key = `u:${lead.id}`;
    const faint = unit.every((g) => dim(g.id));
    if (cardLook === 'names') {
      /* 🪪 Drawing `prototypes/seats_names_2026-11-27/`: 26 px tall, 13 px at full ink, 9 px at the sides; the short name
         ("Maria C."), then a 14 px hairline (2 px / 6 px around it) and the small "+1" tag (11 px, 600, the quiet ink);
         a +1 apart from their sponsor reads "Ramon's" then the tag. Never a button — the card is the press. */
      const words = nameChipWords(unit, lead.bringer);
      return (
        <span
          key={key}
          className="inline-flex h-[26px] max-w-full items-center rounded-full bg-ink/[0.06] px-[9px] text-sn-md font-medium text-ink"
          data-seat-card-name=""
          data-seat-face={lead.id}
          data-seat-unit={unit.length > 1 ? unit.map((g) => g.id).join(' ') : undefined}
          data-seat-dim={faint ? '' : undefined}
          style={faint ? { opacity: 0.3 } : undefined}
          aria-label={unit.map((g) => g.name).join(' and ')}
        >
          <span className="truncate" aria-hidden>
            {words.name}
          </span>
          {words.plus ? (
            <>
              {words.apart ? (
                <span aria-hidden className="w-1 shrink-0" />
              ) : (
                <span aria-hidden className="mx-1.5 my-0.5 h-3.5 w-px shrink-0 bg-ink/20" data-seat-hairline="" />
              )}
              <span aria-hidden className="shrink-0 text-sn-xs font-semibold text-[color:var(--m-slate-2)]" data-seat-plus-tag="">
                {words.plus}
              </span>
            </>
          ) : null}
        </span>
      );
    }
    if (unit.length === 1) return chip(lead, key);
    // A guest and their +1 as ONE touching pair — side by side, never overlapping (controller, post-merge review).
    return (
      <span key={key} className="inline-flex shrink-0 items-center gap-px rounded-full bg-ink/[0.04]" data-seat-pair="" data-seat-unit={unit.map((g) => g.id).join(' ')}>
        {unit.map((g) => chip(g, g.id))}
      </span>
    );
  };
  const dotted = (key: string) => (
    <span key={key} aria-hidden className="inline-block h-[26px] w-[26px] shrink-0 rounded-full border-[1.5px] border-dashed border-ink/20" data-seat-card-empty="" />
  );
  /** The most chairs a card draws; more says "+N empty" under them (the drawing's Table 3). */
  const CARD_CHAIRS = 10;
  const card = (key: string, title: ReactNode, tally: ReactNode, faces: ReactNode[], foot: ReactNode, label: string, onPress: () => void, drop: Record<string, string> = {}) => (
    <button
      key={key}
      type="button"
      className={`sn-frame sn-press flex w-full min-w-0 flex-col gap-2.5 text-left ${OVER}`}
      onClick={tap(onPress)}
      aria-label={label}
      data-seat-card={key}
      data-seat-card-look={cardLook}
      {...drop}
    >
      <span className="flex w-full min-w-0 items-baseline gap-2">
        <span className="min-w-0 flex-1 text-[16px] font-semibold text-ink">{title}</span>
        <span className="shrink-0 text-[13.5px] text-ink/70" data-seat-tally="">
          {tally}
        </span>
      </span>
      {faces.length ? <span className="flex min-w-0 flex-wrap gap-1">{faces}</span> : null}
      {foot}
    </button>
  );
  /** Names: the units at the table up to 12 PEOPLE (a pair counts 2), then a "+N more" chip counting people (drawing). */
  const namesOf = (people: SeatListGuest[]): ReactNode[] => {
    const { shown, morePeople } = namesWithinCap(cardUnits(people), NAMES_ON_A_CARD);
    const chips = shown.map(unitChip);
    return morePeople > 0
      ? [
          ...chips,
          <span
            key="more"
            className="inline-flex h-[26px] items-center rounded-full px-[9px] text-sn-md font-semibold text-sn-accent ring-1 ring-inset ring-ink/15"
            data-seat-names-more=""
          >
            +{formatCount(morePeople)} more
          </span>,
        ]
      : chips;
  };
  /** Names: up to 3 small (12 px) dotted chairs, then ALWAYS the full count — "••+2 empty", "•••+4 empty" (drawing). */
  const NAMES_DOTS = 3;
  const namesEmpty = (empty: number): ReactNode =>
    empty > 0 ? (
      <span className="flex min-w-0 items-center gap-1" data-seat-names-empty="">
        {Array.from({ length: Math.min(NAMES_DOTS, empty) }, (_, i) => (
          <span key={i} aria-hidden className="inline-block h-3 w-3 shrink-0 rounded-full border border-dashed border-ink/25" data-seat-card-empty="" />
        ))}
        <span className="ml-1 text-sn-sm text-ink/60" data-seat-names-empty-count="">
          +{formatCount(empty)} empty
        </span>
      </span>
    ) : null;
  /** "Their +1s · nearest the Principal Sponsors" — on a card holding a principal sponsor's +1 under "nearest". */
  const nearestLine = (people: SeatListGuest[]): ReactNode =>
    people.some((g) => g.nearestPlusOne && !people.some((x) => x.id === g.plusOneOf)) ? (
      <span className="text-sn-sm text-ink/70" data-seat-nearest-line="">
        Their +1s · nearest the Principal Sponsors
      </span>
    ) : null;
  const tableCard = (u: SeatListUnit) => {
    const people = u.seats.filter((x) => x.guest);
    const chairs = Math.min(CARD_CHAIRS, u.capacity);
    const shownPeople = people.slice(0, chairs);
    const emptyShown = Math.max(0, chairs - shownPeople.length);
    const moreEmpty = Math.max(0, u.capacity - u.seated - emptyShown);
    const full = u.seated >= u.capacity && u.capacity > 0;
    const free = freeOf(u)[0];
    const face = card(
      u.key,
      <>
        <span className="line-clamp-3 [overflow-wrap:anywhere]">{u.label}</span>
        {u.vip ? (
          <span className="ml-2 inline-flex align-[2px]">
            <VipMark />
          </span>
        ) : null}
        {u.kindLine ? (
          <span className="mt-0.5 block text-sn-md font-normal text-ink/70" data-seat-card-kind-line="">
            {u.kindLine}
          </span>
        ) : null}
      </>,
      <span className={full ? 'inline-flex items-center gap-1 text-[rgb(var(--color-ok,43_116_74))]' : undefined}>
        {full ? <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={2.4} /> : null}
        {formatCount(u.seated)} of {formatCount(u.capacity)}
      </span>,
      cardLook === 'names'
        ? namesOf(people.map((x) => x.guest!))
        : [...cardUnits(shownPeople.map((x) => x.guest!)).map(unitChip), ...Array.from({ length: emptyShown }, (_, i) => dotted(`e${i}`))],
      <>
        {nearestLine(people.map((x) => x.guest!))}
        {cardLook === 'names' ? (
          namesEmpty(Math.max(0, u.capacity - u.seated))
        ) : moreEmpty > 0 ? (
          <span className="text-[12.5px] text-ink/60">+{formatCount(moreEmpty)} empty</span>
        ) : null}
      </>,
      // While someone is picked ("Move"), the card is where they go: the table's next free seat.
      pickedId ? (free ? `Move here — ${u.label}, seat ${free.n}` : `${u.label} is full`) : `${u.label}, ${seatTallyWords(u.seated, u.capacity, formatCount)} — open`,
      () => {
        /* 👆 While someone is picked, a press ANYWHERE on the card seats them at its next free chair — the lowest free
           seat; a full table says so and keeps the pick (owner 10 Dec 2026, *"i picked miguel cruz and then tapped
           table 1, it did not move"*). 🔒 seating/_components/one-floating-thing-at-a-time.test.ts */
        if (pickedId) {
          if (free) onSeatHere(free.tableId, free.seat);
          else onFull?.(u.label);
          return;
        }
        setSheet(u.key);
      },
      // The card says how many chairs it has free, so a unit it cannot hold never lights on it (`hit`).
      free ? { ...seatDropAttrs({ kind: 'seat', tableId: free.tableId, seat: free.seat, occupantId: null }), 'data-seat-drop-room': String(freeOf(u).length) } : {},
    );
    /* ✦ Seat plan S — the suggestion strip sits RIGHT UNDER its card: the card is one press (it opens the table), so the
       strip's own press lives beside it, never inside it. */
    const sug = free ? suggest(u.key) : null;
    if (!sug) return face;
    return (
      <div key={u.key} className="flex min-w-0 flex-col gap-1" data-seat-card-with-suggestion={u.key}>
        {face}
        <CardSuggestion suggestion={sug.suggestion} names={sug.names} seats={sug.seats} onTake={() => onTakeSuggestion?.(sug.suggestion)} />
      </div>
    );
  };

  /* ── the risen table ── */
  const risen = sheet ? (
    /* 🎞 It RISES full screen — the shared full-screen part (`RiseScreen`, kind 'stack': something you edit), its head the
       table's name over "4 of 10 seated", its ✕, Esc and Back closing it. */
    <RiseScreen
      kind="stack"
      data="seat-table"
      title={unit ? unit.label : 'To seat'}
      line={
        unit
          ? `${unit.vip ? 'VIP table · ' : ''}${formatCount(unit.seated)} of ${formatCount(unit.capacity)} seated`
          : `${formatCount(unseated.length)} coming with no seat yet`
      }
      onClose={close}
    >
      {/* The screen stands on <body> (a portal), outside the Guests screen — so it wears the Guest list's own `.screen`
          (its tokens: the faces' discs, the lines, the dark ground) with the house 16 px gutters. */}
      <div
        ref={sheetRef}
        className={`${gs.screen} min-w-0 px-4 pb-4`}
        data-seat-table-sheet={sheet}
        // The rows' swipe surface is the screen's own white, not the list's paper.
        style={{ ['--gs-paper' as string]: 'rgb(var(--color-cream))' } as CSSProperties}
      >
        {unit ? renaming(unit.key) : null}
        {unit ? (
          <>
            {unit.seats.filter((x) => x.guest).map((x) => guestRow(x.guest!, { tableId: x.tableId, seat: x.seat, n: x.n, table: unit.label }))}
            {(() => {
              const free = freeOf(unit);
              if (free.length === 0) return null;
              const first = free[0]!;
              return (
                <div
                  className={`${gs.g} ${OVER}`}
                  data-seat-row=""
                  data-seat-empty=""
                  {...seatDropAttrs({ kind: 'seat', tableId: first.tableId, seat: first.seat, occupantId: null })}
                >
                  <span aria-hidden className="inline-block h-10 w-10 rounded-full border-[1.5px] border-dashed border-ink/20" />
                  <span className="min-w-0">
                    <span className="block text-[15px] font-medium text-ink">
                      {formatCount(free.length)} empty {free.length === 1 ? 'seat' : 'seats'}
                    </span>
                    <span className="block text-[12.5px] text-ink/60">{seatWords(free)}</span>
                  </span>
                </div>
              );
            })()}
            {/* ➕ ADD PEOPLE (seat plan PR D): search anyone · filter Not seated by Group or Role · Seat all here. The list
                stays open, so names are tapped one after another (round two, pick 5). */}
            {canEdit ? (
              <AddPeople
                key={unit.key}
                unit={unit}
                units={units}
                unseated={unseated}
                chip={chip}
                onDrop={onDrop}
                onSeatAll={onSeatAll}
              />
            ) : null}
            {/* 🛠 THIS TABLE — Shape ▾ · Seats − N + · VIP ▾ (the editor's own tools), then Rename and Done (thumb zone). */}
            <SheetGroup name="This table" />
            <div className="flex min-w-0 flex-wrap items-center gap-2 border-t border-ink/10 py-3" data-seat-table-tools={unit.key}>
              {tableTools(unit.key)}
            </div>
            {canEdit && clearTable ? clearTable(unit.key) : null}
            <div className="flex min-w-0 items-center gap-2 pt-2">
              {canEdit ? <span className="inline-flex shrink-0">{headTools(unit.key)}</span> : null}
              <WithRiseClose fallback={close}>{(shut) => <ActionButton tone="brand" main icon={Check} label="Done" onClick={shut} className="ml-auto" data-testid="seat-sheet-done" />}</WithRiseClose>
            </div>
          </>
        ) : (
          <>
            {unseated.map((g) => guestRow(g, null))}
            <div className="flex justify-end pt-4">
              <WithRiseClose fallback={close}>{(shut) => <ActionButton tone="brand" main icon={Check} label="Done" onClick={shut} data-testid="seat-sheet-done" />}</WithRiseClose>
            </div>
          </>
        )}
      </div>
    </RiseScreen>
  ) : null;

  return (
    <div
      ref={listRef}
      data-seat-list=""
      onPointerDown={onPointerDown}
      className="absolute inset-0 overflow-y-auto overscroll-contain px-4 pb-28"
      style={{ ['--gs-top' as string]: '0px', ['--gs-stick-h' as string]: '0px' } as CSSProperties}
    >
      {/* 📊 The counts, in words (drawing: "34 seated ⓘ · 0 to seat · 9 tables · 43 empty chairs" — no sofa, person or
          target icons; the top row's icon counts step aside on this view). */}
      <div className="flex flex-col gap-1.5 pb-3 pt-4" data-seat-list-summary="">
        <span className="inline-flex items-center gap-1.5 text-[15px] font-medium text-ink/70">
          <b className="text-[30px] font-bold leading-none tracking-[-0.01em] text-ink" data-seat-count-words="seated">
            {formatCount(seatedAll)}
          </b>{' '}
          seated
        </span>
        <span className="text-[13.5px] text-ink/70">
          <b className="font-semibold text-ink" data-seat-count-words="unseated">{formatCount(unseated.length)}</b> to seat ·{' '}
          <b className="font-semibold text-ink" data-seat-count-words="tables">{formatCount(units.length)}</b> {units.length === 1 ? 'table' : 'tables'} ·{' '}
          <b className="font-semibold text-ink" data-seat-count-words="empty">{formatCount(emptyAll)}</b> empty {emptyAll === 1 ? 'chair' : 'chairs'}
        </span>
        {/* ✦ Seat plan S — ONE line under the counts: "⚠ N to look at ›", or "Couldn't check seats · Try again". */}
        {check ? <SeatCheckLine state={check.state} onOpen={check.onOpen} onRetry={check.onRetry} /> : null}
      </div>
      <div className="flex min-w-0 flex-col gap-2.5" data-seat-cards="">
        {/* "To seat" is the first card while anyone coming has no seat (drawing: "a first card above the tables"). */}
        {unseated.length > 0
          ? card(
              UNSEATED,
              'To seat',
              formatCount(unseated.length),
              cardLook === 'names' ? namesOf(unseated) : cardUnits(unseated.slice(0, CARD_CHAIRS)).map(unitChip),
              cardLook === 'faces' && unseated.length > CARD_CHAIRS ? <span className="text-[12.5px] text-ink/60">+{formatCount(unseated.length - CARD_CHAIRS)} more</span> : null,
              `To seat, ${formatCount(unseated.length)} — open`,
              () => setSheet(UNSEATED),
              seatDropAttrs({ kind: 'unseated' }),
            )
          : null}
        {units.length === 0 ? (
          <p className={gs.empty} data-seat-list-empty="">
            No tables yet — add one with ＋ Add › New table.
          </p>
        ) : null}
        {units.map(tableCard)}
      </div>
      {risen}
    </div>
  );
}

/** The most rows the sheet lists at once; past it a line says to search (a 300-guest list is not one long scroll). */
const ADD_ROWS = 40;
const ALL = '__all__';

/**
 * ➕ ADD PEOPLE — the risen table's fill (seat plan PR D, owner 2 Dec 2026; drawing
 * `prototypes/seat_plan_simple_2026-12-02/` People step › `openTable`):
 *   · SEARCH ANYONE, seated or not. Someone seated elsewhere shows their table ("At Table 4") and a Move here; someone
 *     not seated, a Seat here. Either is THE plan's own drop (`onDrop`, the editor's `dropSeat` → `planSeatDrop`): their
 *     +1s come along, a locked seat says so, and the drop's line carries its Undo.
 *   · Without a search: Not seated, filtered by GROUP or ROLE (the pill selector, then the value's dropdown with how many
 *     people each holds). A value picked → SEAT ALL HERE: whole units only, the first that fit (`planSeatAll` — the
 *     server's `assignGroup` asks the same planner), the rest named after.
 * Group and role are the guest list's own (the editor hands them in on each guest) — no second reader of either.
 */
function AddPeople({
  unit,
  units,
  unseated,
  chip,
  onDrop,
  onSeatAll,
}: {
  unit: SeatListUnit;
  units: readonly SeatListUnit[];
  unseated: readonly SeatListGuest[];
  chip: (g: SeatListGuest, key: string) => ReactNode;
  onDrop: (guestId: string, target: SeatDropTarget) => void;
  onSeatAll?: (plan: SeatAllPlan, table: string, leftNames: string[]) => void;
}) {
  const searchId = useId();
  const [q, setQ] = useState('');
  const [by, setBy] = useState<SeatFilterBy>('group');
  const [pick, setPick] = useState<string | null>(null);
  const freeSeats = unit.seats.filter((x) => !x.guest);
  /** Each table of this card with its free chairs, in order — what a Seat all may fill. */
  const bins = [...new Set(unit.seats.map((x) => x.tableId))].map((tableId) => ({ tableId, free: freeSeats.filter((x) => x.tableId === tableId).length }));
  /* Everyone as UNITS (a guest and the +1s who sit with them, the cards' own `cardUnits`), each with where they sit. */
  const notSeated = cardUnits([...unseated]);
  const everyone: Array<{ unit: SeatListGuest[]; at: SeatListUnit | null }> = [
    ...notSeated.map((u) => ({ unit: u, at: null })),
    ...units.flatMap((t) => cardUnits(t.seats.flatMap((x) => (x.guest ? [x.guest] : []))).map((u) => ({ unit: u, at: t }))),
  ];
  const choices = seatFilterChoices(notSeated, by);
  const picked = pick && choices.some((c) => c.value === pick) ? pick : null;
  const typed = q.trim();
  const rows = typed
    ? everyone.filter((r) => r.at?.key !== unit.key && r.unit.some((g) => seatNameMatches(g.name, typed)))
    : notSeated.filter((u) => !picked || seatFilterValue(u[0]!, by) === picked).map((u) => ({ unit: u, at: null }));
  /* Seat all: only with a value picked and no search (the drawing's rule — a search is for one person). */
  const bulk = !typed && picked && onSeatAll ? rows.map((r) => r.unit) : [];
  const plan = bulk.length ? planSeatAll(bulk.map((u) => u.map((g) => g.id)), bins) : null;
  const nameOf = new Map(bulk.flat().map((g) => [g.id, g.name]));
  /* 🪑 Found, but already at THIS table (walk small fault, 5 Dec 2026): said so by name, never "No one by that name". */
  const hereAlready = typed && rows.length === 0
    ? everyone.filter((r) => r.at?.key === unit.key && r.unit.some((g) => seatNameMatches(g.name, typed))).flatMap((r) => r.unit.filter((g) => seatNameMatches(g.name, typed)).map((g) => g.name))
    : [];
  return (
    <div className="min-w-0 pb-2" data-seat-add-people="">
      <SheetGroup name="Add people" />
      <label htmlFor={searchId} className="input-field mt-2 flex min-w-0 items-center gap-2" data-seat-add-search="">
        <Search aria-hidden className="h-4 w-4 shrink-0 text-ink/60" strokeWidth={2} />
        <input // field-ok: the sheet's own search — it filters who is listed to seat, it is never an answer that is kept
          id={searchId}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search anyone, seated or not"
          aria-label="Search anyone, seated or not"
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent outline-none"
        />
        {q ? (
          <button type="button" onClick={() => setQ('')} aria-label="Clear the search" className="inline-grid h-11 w-11 shrink-0 place-items-center text-ink/60">
            <X aria-hidden className="h-4 w-4" strokeWidth={2} />
          </button>
        ) : null}
      </label>
      {!typed && notSeated.length > 0 ? (
        <div className="flex min-w-0 items-center gap-2 pt-2" data-seat-add-filter="">
          <PillSelector
            label="Filter Not seated by"
            value={by}
            grow={false}
            options={SEAT_FILTER_BYS.map((b) => ({ key: b.key, label: b.label }))}
            onPick={(k) => {
              setBy(k);
              setPick(null);
            }}
            data="seat-add-by"
          />
          <PickMenu
            label={by === 'group' ? 'Group' : 'Role'}
            value={picked ?? ALL}
            buttonText={picked ?? `All not seated · ${formatCount(notSeated.reduce((n, u) => n + u.length, 0))}`}
            options={[
              { key: ALL, label: 'All not seated', trail: { text: formatCount(notSeated.reduce((n, u) => n + u.length, 0)), tone: 'muted' as const } },
              ...choices.map((c) => ({ key: c.value, label: c.value, trail: { text: formatCount(c.people), tone: 'muted' as const } })),
            ]}
            onPick={(k) => setPick(k === ALL ? null : k)}
            dataAttr="data-seat-add-value"
            compact
            className="min-w-0 flex-1 border border-ink/15"
          />
        </div>
      ) : null}
      {plan && plan.need > 0 ? (
        <ActionButton
          tone="brand"
          main
          icon={Users}
          label={seatAllButtonWords(plan.seated, plan.need, formatCount, freeSeats.length)}
          disabled={plan.seated === 0}
          onClick={() => onSeatAll?.(plan, unit.label, plan.left.map((u) => nameOf.get(u[0]!) ?? '').filter(Boolean))}
          className="mt-3 w-full justify-center"
          data-testid="seat-add-all"
          data-seat-add-all=""
        />
      ) : null}
      <div className="pt-1" data-seat-add-list="">
        {rows.length === 0 ? (
          <p className="py-3 text-sn-md text-ink/70">{typed ? (hereAlready.length ? `${hereAlready.join(', ')} ${hereAlready.length === 1 ? 'is' : 'are'} already at this table.` : 'No one by that name.') : 'Everyone in this list has a seat.'}</p>
        ) : (
          rows.slice(0, ADD_ROWS).map(({ unit: people, at }) => {
            const g = people[0]!;
            const fits = people.length <= freeSeats.length;
            const free = freeSeats[0];
            // The value already filtered by is not said again on every row ("Principal sponsors · Principal sponsors").
            const meta = [at ? `At ${at.label}` : null, picked && by === 'group' ? null : g.group || null, picked && by === 'role' ? null : g.role || null]
              .filter(Boolean)
              .join(' · ');
            return (
              <div key={g.id} className="flex min-h-[52px] min-w-0 items-center gap-3 border-t border-ink/10 py-1.5" data-seat-add-row={g.id} data-seat-add-at={at?.key ?? ''}>
                {chip(g, g.id)}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sn-lg text-ink">
                    {g.name}
                    {people.length > 1 ? <span className="text-sn-md text-ink/60"> +{formatCount(people.length - 1)}</span> : null}
                  </span>
                  {meta ? <span className="block truncate text-sn-sm text-ink/60">{meta}</span> : null}
                </span>
                <ActionButton
                  tone="neutral"
                  icon={at ? ArrowLeftRight : Armchair}
                  label={at ? 'Move here' : 'Seat here'}
                  name={`${at ? 'Move' : 'Seat'} ${g.name} here${people.length > 1 ? ` with ${formatCount(people.length - 1)} more` : ''}`}
                  disabled={!fits || !free}
                  onClick={() => {
                    // THE plan's own drop: the unit comes along, and the list stays for the next name.
                    if (free) onDrop(g.id, { kind: 'seat', tableId: free.tableId, seat: free.seat, occupantId: null });
                  }}
                  data-seat-sheet-pick={g.id}
                />
              </div>
            );
          })
        )}
        {rows.length > ADD_ROWS ? (
          <p className="py-2 text-sn-sm text-ink/60" data-seat-add-more="">
            {formatCount(rows.length - ADD_ROWS)} more · search a name to find them
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** A row the search / Show leaves out, or the one being dragged: faint, still in its place. No text selection or iOS
 *  callout while a finger holds it. */
function ROW_STYLE(faint: boolean): CSSProperties {
  return { opacity: faint ? 0.3 : undefined, WebkitTouchCallout: 'none', userSelect: 'none', WebkitUserSelect: 'none' } as CSSProperties;
}

export { UNSEATED as SEAT_LIST_UNSEATED };
