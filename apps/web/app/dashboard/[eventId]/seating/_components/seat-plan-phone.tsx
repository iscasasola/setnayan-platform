'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Armchair, ArrowLeftRight, ArrowRight, Check, ChevronDown, ChevronRight, Link2, MoreHorizontal, RotateCw, Settings2, Share, Sparkles, Trash2, Ungroup } from 'lucide-react';
import { formatCount } from '@/lib/format-number';
import { PickMenu } from '../../website/editor/_components/pick-menu';
import type { PickOption } from '../../website/editor/_components/pick-menu-types';
import { OneOpenScope, useOneOpen } from '@/lib/one-open';
import { ActionButton } from '@/components/action-button';
import { PeekToast } from '@/app/_components/toast/peek-toast';
import { ChosenRow, FormRow, FormRows, TypedRow } from '@/app/_components/form-row';
import { StatusLine } from '@/app/_components/status-line';
import { Sheet } from '@/app/_components/sheet';
import { Badge } from '@/app/_components/badge';
import { useCloseOutside } from './close-outside';
import { SHEET_LABEL } from '@/app/_components/sheet-groups';

/**
 * 📱 THE SEAT PLAN ON A PHONE — its chrome (owner 2026-10-01, DECISION_LOG
 * "SEAT PLAN + WALKING ORDER DESIGN — APPROVED"; frames 1–4 of
 * prototypes/seat_plan_and_walking_order_2026-10-01_fable.html).
 *
 * PRESENTATIONAL ONLY. The seating editor (`seating-editor.tsx`) keeps every
 * piece of state and every save; it hands these pieces words it COUNTED
 * (`seatPlanHeadline`, the Unseated count, the Auto arrange line) and the
 * handlers it already has. This file lives in the editor's own lazy chunk
 * (`seating-lazy.tsx` → `maker-seating`), so it adds nothing to the shared
 * bundle or to the Maker's first load.
 *
 *   PhoneSeatPlanHead — "Seat plan · N tables", one status line, the Auto
 *     arrange line (+ Undo), Auto arrange + Rules ▾, Unseated: N › and 2D ▾,
 *     with ⋯ holding Add a table/element · Share & print.
 *   PhoneSeatPlanFoot — under the plan: the room in one line, and "Same layout
 *     in 3D ↗" (one layout, two views).
 *   MoveGuestSheet — tap a guest → "Move Ana to…" with ONE Table ▾ (only
 *     tables with room, or + New table) → Move. No drag on a phone.
 */

/**
 * 🔔 The Auto arrange line (and its Undo) — the template's toast (`PeekToast`: peeks from the top, one Undo action, leaves by itself and tells the editor, which then
 * forgets the line). Its Dismiss ✕ is the toast's own leaving.
 */
/** The seat plan's toast. `lasting`: its Undo puts back a BULK change (Clear all seats · Seat everyone again · an accepted
 *  Auto arrange) — it stays `PEEK_TOAST_LASTING_MS`, not the 6 s of a one-seat move. */
export type SeatToastSay = { text: string; onUndo: (() => void) | null; actionLabel?: string; bad?: boolean; lasting?: boolean; onDismiss: () => void };

export function SeatToast({ toast }: { toast: SeatToastSay }) {
  /* ✓ INK, NEVER THE ACCENT (owner 10 Dec 2026: one terracotta fill per screen, and on the seat plan that is Done): a good
     result is the ink pill, so it never echoes the Done button. */
  /* 🔝 On <body>, not in the thumb row's slot: a table's full-screen sheet (`RiseScreen`, on <body> at `--sn-z-pop`) covered
     the slot, so "Move here"'s line and its Undo were drawn behind the sheet (walkthrough PR #8695, 3 Dec). On <body> the
     toast's own layer (z 100) is over the sheet and over the plan alike. */
  const pill = (
    <PeekToast key={toast.text} data="seat-plan" tone={toast.bad ? 'bad' : 'ink'} onGone={toast.onDismiss} lasting={Boolean(toast.lasting && toast.onUndo)} action={toast.onUndo ? { label: toast.actionLabel ?? 'Undo', onPress: toast.onUndo } : undefined}>
      {toast.text}
    </PeekToast>
  );
  return typeof document === 'undefined' ? pill : createPortal(pill, document.body);
}

/** Auto arrange — the screen's forward step: THE ONE ActionButton (a waiting button while it arranges), with the editor's own handler. */
function AutoArrange({ onAutoArrange, disabled, busy }: { onAutoArrange: () => void; disabled: boolean; busy: boolean }) {
  return (
    <span data-seat-plan-auto="" data-tour="seat-plan-auto" className="flex min-w-0 flex-1">
      <ActionButton tone="brand" main waiting={busy} disabled={disabled && !busy} icon={Sparkles} label={busy ? 'Arranging…' : 'Auto arrange'} onClick={onAutoArrange} className="w-full" />
    </span>
  );
}

/** A tap-to-open popover (Rules ▾ and ⋯) — solid surface, closes on a tap outside. */
function Pop({
  button,
  label,
  children,
  align = 'left',
  data,
  up = false,
  round = false,
}: {
  button: ReactNode;
  label: string;
  children: ReactNode;
  align?: 'left' | 'right';
  data: string;
  /** 🗂 R4: opened from the thumb row at the foot of the screen, the menu rises above it. */
  up?: boolean;
  /** 🎚 A 44-px round (the Guests top row's rounds), not a word pill. */
  round?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const oneOpenId = useOneOpen(open, setOpen); // one open at a time — lib/one-open.ts; what opens inside is its child
  // 📐 DESIGN TEMPLATE (14 Nov 2026, rule 9): a press outside (or Esc) closes it — no invisible full-page catcher.
  const holdRef = useCloseOutside<HTMLDivElement>(open, () => setOpen(false));
  /* 🪜 A round in the MIDDLE of the top row (⚙ · Share, 2 Dec) would open its menu past the screen's edge: once open,
     the menu measures itself and slides back inside the 16-px gutter (never off-screen at 390). */
  const menuRef = useRef<HTMLDivElement>(null);
  const [nudge, setNudge] = useState(0);
  useLayoutEffect(() => {
    if (!open) return setNudge(0);
    const el = menuRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    setNudge(r.left < 16 ? 16 - r.left : r.right > vw - 16 ? vw - 16 - r.right : 0);
  }, [open]);
  return (
    <OneOpenScope id={oneOpenId}>
      <div ref={holdRef} className="relative shrink-0">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={label}
          onClick={() => setOpen((v) => !v)}
          {...{ [data]: '' }}
          className={`sn-press inline-flex items-center rounded-full border border-ink/15 bg-cream text-[13px] font-medium text-ink ${round ? 'h-11 w-11 justify-center' : 'h-11 gap-1 px-3.5'}`}
        >
          {button}
        </button>
        {open ? (
          <>
            <div
              ref={menuRef}
              role="menu"
              style={nudge ? { transform: `translateX(${nudge}px)` } : undefined}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('[data-close]')) setOpen(false);
              }}
              className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} z-50 ${up ? 'bottom-full mb-1' : 'mt-1'} w-[min(20rem,calc(100vw-2rem))] max-h-[65dvh] overflow-y-auto overscroll-contain rounded-2xl bg-cream p-2 shadow-lg ring-1 ring-ink/10`}
            >
              {children}
            </div>
          </>
        ) : null}
      </div>
    </OneOpenScope>
  );
}

export function PhoneSeatPlanHead({
  countLabel,
  status,
  unseated,
  onUnseated,
  onAutoArrange,
  autoDisabled,
  autoBusy,
  rules,
  more,
  view,
  onView,
  show3D,
  venue = false,
  toast,
  trailing,
}: {
  /** "10 tables" — counted units, already worded (`seatPlanHeadline`). */
  countLabel: string;
  /** "Standard room · 102 seated · guests see it on the day." */
  status: string;
  /** The Unseated section's own count — the chip opens that list. */
  unseated: number;
  onUnseated: () => void;
  onAutoArrange: () => void;
  autoDisabled: boolean;
  autoBusy: boolean;
  /** Behind Rules ▾ — one dropdown per role, the couple's own role words. */
  rules: ReactNode;
  /** Behind ⋯ — Add a table/element · Share & print (and the room's settings). */
  more: ReactNode;
  view: '2d' | '3d' | 'list';
  onView: (v: '2d' | '3d' | 'list') => void;
  show3D: boolean;
  /** The Auto arrange line — the server's counts — with Undo while it can be undone. */
  toast: SeatToastSay | null;
  /** The save chip, the view-only pill, the notices badge — as the bar had them. */
  trailing?: ReactNode;
  /** 🏛 A venue's own plan (Spaces): no guests, so no Auto arrange, no Rules, no Unseated count. */
  venue?: boolean;
}) {
  const views: PickOption[] = [
    { key: '2d', label: '2D' },
    ...(show3D ? [{ key: '3d', label: '3D' }] : []),
    { key: 'list', label: 'List' },
  ];
  return (
    <div data-seat-plan-phone-head="" className="flex shrink-0 flex-col gap-2 border-b border-ink/10 bg-cream px-4 pb-3 pt-2">
      {/* 🪜 In the Maker's guided flow the step ▾ already names it: no title, no
          count, no status line — the tool's head is its controls only (owner
          2026-10-05: "crowded above the sheet"). */}
      <div className="flex items-center gap-2">
        {/* 📐 DESIGN TEMPLATE (14 Nov 2026, rule 1): the page's name lives in the pinned row — this title is for screen
            readers only; the count stays, a soft chip. */}
        <h2 className="sr-only text-ink group-data-[details-mode=guided]/ws:hidden">Seat plan</h2>
        <span data-seat-plan-count="" className="shrink-0 group-data-[details-mode=guided]/ws:hidden">
          <Badge tone="quiet">{countLabel}</Badge>
        </span>
        <span className="flex-1" />
        {trailing}
        <Pop
          label="More seat-plan tools"
          align="right"
          data="data-seat-plan-more"
          button={<MoreHorizontal aria-hidden className="h-5 w-5" strokeWidth={1.75} />}
        >
          {more}
        </Pop>
      </div>
      {/* 🏛 A hall has no guests and no day: its count and seats are the full screen's own head line. */}
      {venue ? null : (
        <p data-seat-plan-status="" className="text-sn-md leading-snug text-ink/70 group-data-[details-mode=guided]/ws:hidden">
          {status}
        </p>
      )}
      {toast ? <SeatToast toast={toast} /> : null}
      {venue ? null : (
      <div className="flex items-center gap-2">
        <AutoArrange onAutoArrange={onAutoArrange} disabled={autoDisabled} busy={autoBusy} />
        <Pop
          label="Who sits together"
          align="right"
          data="data-seat-plan-rules"
          button={
            <>
              Rules <ChevronDown aria-hidden className="h-3.5 w-3.5 text-ink/70" />
            </>
          }
        >
          {rules}
        </Pop>
      </div>
      )}
      {/* 🏛 A hall: no one to seat and one view (its floor) — nothing for this row to hold. */}
      {venue ? null : (
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onUnseated}
          data-seat-plan-unseated=""
          data-tour="seat-plan-unseated"
          className={`sn-press inline-flex h-11 items-center gap-1 rounded-full px-4 text-[13px] font-semibold ${
            unseated > 0 ? 'bg-terracotta/15 text-terracotta-800' : 'bg-success-50 text-success-700'
          }`}
        >
          Unseated: {formatCount(unseated)}
          <ChevronRight aria-hidden className="h-3.5 w-3.5" />
        </button>
        <span className="flex-1" />
        {/* 🔦 The tour's stop 3 rides on a box of its own — PickMenu takes no attribute beyond its one data hook. */}
        <span data-tour="seat-plan-view" className="inline-flex">
          <PickMenu label="View" value={view} options={views} onPick={(k) => onView(k as '2d' | '3d' | 'list')} dataAttr="data-seat-plan-view" compact className="border border-ink/15" />
        </span>
      </div>
      )}
    </div>
  );
}

export function PhoneSeatPlanFoot({ room, onOpen3D }: { room: string; onOpen3D: (() => void) | null }) {
  return (
    <div data-seat-plan-phone-foot="" className="flex shrink-0 flex-col gap-2 border-t border-ink/10 bg-cream px-4 py-2">
      <p className="flex items-center justify-between gap-2 text-xs text-ink/70 group-data-[details-mode=guided]/ws:hidden">
        <span className="min-w-0 truncate">{room}</span>
        <span className="shrink-0">pinch to zoom · tap a table</span>
      </p>
      {onOpen3D ? (
        <button
          type="button"
          onClick={onOpen3D}
          data-seat-plan-3d-door=""
          className="sn-press flex min-h-12 items-center gap-3 rounded-xl border border-ink/10 bg-ink/[0.02] px-3 py-2 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold text-mulberry-700">Same layout in 3D ↗</span>
            <span className="block text-xs text-ink/70">One plan, two views. Move a table here and it moves there.</span>
          </span>
        </button>
      ) : null}
    </div>
  );
}

export function MoveGuestSheet({
  firstName,
  fullName,
  initial,
  sub,
  options,
  value,
  onPick,
  partyNote,
  onMove,
  onClose,
  busy,
}: {
  firstName: string;
  fullName: string;
  initial: string;
  /** "Bride's Crew · now at Table 7" — their role and where they sit, from data. */
  sub: string;
  /** Only tables with room (+ the one they sit at), then "+ New table". */
  options: readonly PickOption[];
  value: string | null;
  onPick: (key: string) => void;
  /** "Her +1, Mr. Carlo Dela Cruz, moves with her." — null when nobody moves with them. */
  partyNote: string | null;
  onMove: () => void;
  onClose: () => void;
  busy: boolean;
}) {
  // 📐 DESIGN TEMPLATE (14 Nov 2026, rule 9): the house Sheet — its own portal to <body> (the Maker's panes may
  // transform), grab handle, ✕, Esc and Back — instead of a hand-drawn overlay.
  return (
    <Sheet open onClose={onClose} labelledById="seat-plan-move-title" rise>
      <div data-seat-plan-move="" className="flex flex-col gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <h3 id="seat-plan-move-title" className="pr-10 text-[17px] font-semibold text-ink">Move {firstName} to…</h3>
        <div className="flex items-center gap-3 border-b border-ink/10 pb-3">
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-terracotta/15 font-semibold text-terracotta-800">
            {initial}
          </span>
          <span className="min-w-0">
            {/* ✂ A guest's name wraps, never cut (owner v15). */}
            <span className="line-clamp-3 block text-[15px] text-ink [overflow-wrap:anywhere]">{fullName}</span>
            <span className="block truncate text-[13px] text-ink/70">{sub}</span>
          </span>
        </div>
        <p className={SHEET_LABEL}>Table</p>
        <PickMenu label="Table" value={value} options={options} onPick={onPick} dataAttr="data-seat-plan-move-table" className="w-full" />
        <p className="text-[13px] text-ink/70">
          {partyNote ? `${partyNote} ` : ''}Only tables with room are listed.
        </p>
        <span data-seat-plan-move-go="" className="flex">
          <ActionButton tone="brand" main waiting={busy} disabled={value === null && !busy} icon={ArrowRight} label="Move" onClick={onMove} className="w-full" />
        </span>
      </div>
    </Sheet>
  );
}

/*
 * 🧭 STUDIO › SEAT PLAN — THE MAP GETS THE SPACE (owner 2026-10-08, studio round 3, verbatim:
 * *"seatplan has correct page but wrong balance. there is no space to see the whole seatplan"*).
 * Drawn only in the new Maker's Studio on a phone; the shipped head and foot above stay for
 * everyone else. The SAME handlers and counts the editor hands the shipped head — nothing new is
 * saved, nothing is counted twice:
 *
 *   StudioSeatPlanHead  — ONE compact row: "Seat plan · N tables" · the save chip · ⋯
 *   StudioSeatPlanTools — the thumb zone, over the foot of the map: Auto arrange · Rules ▾ · View ▾
 *                         (2D · 3D · List — the view dropdown covers "Same layout in 3D ↗")
 *   PeopleSheet         — the people list as a pull-up sheet over the map, its peek
 *                         "32 guests · 0 unseated"; a tap (or a drag up) raises it, ⌄ lowers it.
 */
export function StudioSeatPlanHead({
  countLabel,
  more,
  trailing,
  view,
}: {
  /** Null in Guests › Seats (R4) — the counts are the summary row's, never said twice. */
  countLabel: string | null;
  more: ReactNode;
  trailing?: ReactNode;
  /** 🗂 R4: the plan's ONE mode dropdown (List · 2D · 3D) in the pinned row — Guests › Seats. */
  view?: ReactNode;
}) {
  return (
    <div data-seat-plan-studio-head="" className="flex h-11 shrink-0 items-center gap-2 border-b border-ink/10 bg-cream px-3">
      {/* ✂ The head's words never cut — the mode dropdown beside it keeps its whole word too (owner v15). */}
      <h2 className="shrink-0 whitespace-nowrap text-[15px] font-semibold text-ink">
        Seat plan
        {countLabel !== null ? (
          <>
            {' '}
            <span className="font-normal text-ink/70">· </span>
            <span data-seat-plan-count="" className="font-normal tabular-nums text-ink/70">
              {countLabel}
            </span>
          </>
        ) : null}
      </h2>
      {view}
      <span className="flex-1" />
      {trailing}
      <Pop
        label="More seat-plan tools"
        align="right"
        data="data-seat-plan-more"
        button={<MoreHorizontal aria-hidden className="h-5 w-5" strokeWidth={1.75} />}
      >
        {more}
      </Pop>
    </div>
  );
}

export function StudioSeatPlanTools({
  onAutoArrange,
  autoDisabled,
  autoBusy,
  rules,
  view,
  onView,
  show3D,
  toast,
}: {
  onAutoArrange: () => void;
  autoDisabled: boolean;
  autoBusy: boolean;
  rules: ReactNode;
  view: '2d' | '3d' | 'list';
  onView: (v: '2d' | '3d' | 'list') => void;
  show3D: boolean;
  toast: SeatToastSay | null;
}) {
  const views: PickOption[] = [
    { key: '2d', label: '2D' },
    ...(show3D ? [{ key: '3d', label: '3D' }] : []),
    { key: 'list', label: 'List' },
  ];
  return (
    <div data-seat-plan-studio-tools="" className="flex flex-col gap-2">
      {toast ? <SeatToast toast={toast} /> : null}
      {/* 🪟 The floating row is glass (`sn-glass-row`, BUTTON_RULE Rule 7) — no fill, no shadow of its own. */}
      <div className="sn-glass-row flex items-center gap-2 rounded-full p-1">
        {/* BUTTON-RULE — Auto arrange is the forward step (terracotta). */}
        <AutoArrange onAutoArrange={onAutoArrange} disabled={autoDisabled} busy={autoBusy} />
        <Pop
          label="Who sits together"
          align="right"
          data="data-seat-plan-rules"
          button={
            <>
              Rules <ChevronDown aria-hidden className="h-3.5 w-3.5 text-ink/70" />
            </>
          }
        >
          {rules}
        </Pop>
        <span data-tour="seat-plan-view" className="inline-flex">
          <PickMenu label="View" value={view} options={views} onPick={(k) => onView(k as '2d' | '3d' | 'list')} dataAttr="data-seat-plan-view" compact className="h-11 border border-ink/15 bg-cream" />
        </span>
      </div>
    </div>
  );
}

/** 🗂 R4 · The plan's three modes as ONE dropdown (owner rule: any set of choices is a dropdown) — the SAME options the
 *  Studio's tools row offered, now in the pinned row of Guests › Seats. */
/**
 * 🎚 R4 slice 2 — Seats' own rounds in the GUESTS TOP ROW (owner 2026-10-29: the "Seat plan · 2D ▾" sub-row is replaced
 * by the top row's Seats ▾). What that head held besides its mode — Edit (or the save chip) and ⋯ (who sits together,
 * the doors, the 3D Plan facts, add, share & print, the room) — rides the top row, left of the ⚙: the SAME nodes the
 * head drew, never a copy. The ⋯ is a 40-px round there (the row's rounds are action rounds — 📤 ⚙ — owner v14).
 */
export function SeatPlanToolRounds({
  more,
  trailing,
  settings,
  share,
}: {
  more?: ReactNode;
  trailing?: ReactNode;
  /** 🪜 Three steps (owner 2 Dec 2026): ⚙ holds who sits together and what guests see… */
  settings?: ReactNode;
  /** …and Share holds the prints. Together they replace the ⋯ (drawing `prototypes/seat_plan_simple_2026-12-02`). */
  share?: ReactNode;
}) {
  return (
    <span className="flex shrink-0 items-center gap-1.5" data-seat-plan-rounds="">
      {trailing}
      {share ? (
        <Pop label="Share and print" align="right" data="data-seat-plan-share" round button={<Share aria-hidden className="h-5 w-5" strokeWidth={1.75} />}>
          {share}
        </Pop>
      ) : null}
      {settings ? (
        <Pop label="Seat plan settings" align="right" data="data-seat-plan-settings" round button={<Settings2 aria-hidden className="h-5 w-5" strokeWidth={1.75} />}>
          {settings}
        </Pop>
      ) : null}
      {more ? (
        <Pop label="More seat-plan tools" align="right" data="data-seat-plan-more" round button={<MoreHorizontal aria-hidden className="h-5 w-5" strokeWidth={1.75} />}>
          {more}
        </Pop>
      ) : null}
    </span>
  );
}

export function PeopleSheet({
  guests,
  unseated,
  open,
  onOpen,
  onClose,
  tools,
  children,
}: {
  /** Everyone on the list the plan seats — `guests.length`, counted by the editor. */
  guests: number;
  /** The Unseated section's own count (the shipped head's chip). */
  unseated: number;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  /** The thumb-zone tools, riding just above the peek. */
  tools: ReactNode;
  /** The people list — the editor's own `guestsNode`, never a copy. */
  children: ReactNode;
}) {
  const peek = `${formatCount(guests)} ${guests === 1 ? 'guest' : 'guests'} · ${formatCount(unseated)} unseated`;
  /* A drag up on the peek raises the sheet, a drag down on its grip lowers it (no library — two numbers). */
  const [startY, setStartY] = useState<number | null>(null);
  const swipe = (endY: number) => {
    if (startY === null) return;
    const dy = endY - startY;
    setStartY(null);
    if (!open && dy < -24) onOpen();
    if (open && dy > 24) onClose();
  };
  return (
    <div
      data-seat-plan-people={open ? 'open' : 'peek'}
      className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col justify-end"
      style={{ top: open ? 0 : undefined }}
    >
      {open ? null : <div className="pointer-events-auto px-3 pb-2">{tools}</div>}
      <div
        className={`pointer-events-auto flex min-h-0 flex-col rounded-t-2xl border-t border-ink/10 bg-cream ${open ? 'h-[72%] shadow-xl' : ''}`}
      >
        <button
          type="button"
          aria-expanded={open}
          data-seat-plan-people-peek=""
          data-tour="seat-plan-unseated"
          onClick={open ? onClose : onOpen}
          onPointerDown={(e) => setStartY(e.clientY)}
          onPointerUp={(e) => swipe(e.clientY)}
          className="flex min-h-12 w-full shrink-0 flex-col items-center justify-center gap-1 px-4 pb-[max(.5rem,env(safe-area-inset-bottom))] pt-1.5 text-[13.5px] font-semibold text-ink"
        >
          <span aria-hidden className="h-1 w-10 rounded-full bg-ink/20" />
          <span className="flex w-full items-center justify-between gap-2">
            <span data-seat-plan-people-count="">{peek}</span>
            <ChevronDown aria-hidden className={`h-4 w-4 text-ink/70 transition-transform ${open ? '' : 'rotate-180'}`} />
          </span>
        </button>
        {/* Mounted always (the list keeps its search and scroll); shown only when raised. */}
        <div hidden={!open} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6">
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * 📱 THE TABLE'S SHEET ON A PHONE (owner 2026-10-01, the approved frame 3) — moved here from `seating-editor.tsx` whole, so it can be driven and held: the table's name, Type ▾, then the
 * shipped verbs. PRESENTATIONAL: the editor keeps every piece of state and every save; it hands this the handlers it already had, UNTOUCHED (`onRename` is `renameTable`, `onPickType`
 * `changeStyle`, `onRotate` `rotateTable(st, 90)`, `onLink` the link toggle, `onDelete` `requestRemoveTable`, …). The seat counter (the shared `Counter`, kind 17) and
 * "Seat people" are the editor's own nodes, handed in; the counter's last step (`seatNote`) is said here in the status line (kind 12).
 */
export function PhoneTableDock({
  tableId,
  tableLabel,
  typeValue,
  typeOptions,
  typeWord,
  onRename,
  onPickType,
  seats,
  seatsLine,
  seatNote,
  canEdit,
  onRotate,
  onEditChairs,
  linked,
  onUnlink,
  linkPressed,
  onLink,
  swapPressed = false,
  onSwap,
  seatPeople,
  venue = false,
  onDone,
  onDelete,
}: {
  tableId: string;
  tableLabel: string;
  typeValue: string;
  typeOptions: readonly PickOption[];
  typeWord: string;
  onRename: (label: string) => void;
  onPickType: (key: string) => void;
  /** The seat counter — the editor's `Counter`, its handlers already wired (`dockSeatsStepper`). */
  seats: ReactNode;
  /** The counter row's small line: "6 seated · of 10 chairs". */
  seatsLine: string;
  /** The counter's last step ("Chair 8 removed.") and its Undo — or null. */
  /** The counter's last step, said in the status line. No Undo since 10 Dec 2026 (it waits for Done). */
  seatNote: { words: string } | null;
  canEdit: boolean;
  onRotate: () => void;
  onEditChairs: () => void;
  linked: boolean;
  onUnlink: () => void;
  linkPressed: boolean;
  onLink: () => void;
  /** ⇄ "Swap with another table…" — the next table tapped trades its guests with this one, after a confirm (it moved here
   *  from the 3D room's "Swap two tables" when the room became view-only, owner 2026-10-30). Absent = not offered. */
  swapPressed?: boolean;
  onSwap?: () => void;
  seatPeople: ReactNode;
  /** 🏛 A venue's own hall: no chairs to mark as taken and no linked rows (those are an event's). */
  venue?: boolean;
  onDone: () => void;
  onDelete: () => void;
}) {
  /* 🧩 THE TEMPLATES (owner 2026-10-09, the table's sheet): the name is the Form row's typed answer (kept — `renameTable` — when it is left, as the box saved on blur), the
     shape is the dropdown row; Rotate · Edit chairs… · Link… · Unlink · Done · Delete are the ONE ActionButton, one row, Done the filled step; the delete's confirm is the
     centred box (the editor's, `GuestPopup kind="confirm"`). 🔢 The seats are the third row (owner "approved" 2026-10-13): "Seats at this table" · "6 seated · of 10
     chairs" · the Counter (kind 17); its last step is the status line under the rows, "Chair 8 removed." · Undo — it saves at once, never via Apply. */
  return (
    <div data-seat-plan-phone-dock={tableId} className="flex w-full flex-col gap-2.5">
      <FormRows data="seat-table">
        <TypedRow
          key={tableId}
          data="seat-table-name"
          attrs={{ 'data-seat-table-name': '' }}
          name="Table name"
          value={tableLabel}
          maxLength={64}
          required
          onKeep={(label) => {
            onRename(label);
            return { ok: true as const };
          }}
        />
        <ChosenRow name="Shape" label="Table type" value={typeValue} options={typeOptions} onPick={onPickType} buttonText={typeWord} dataAttr="data-seat-plan-type" />
        <FormRow name="Seats at this table" line={seatsLine} data="seat-table-seats">
          {seats}
        </FormRow>
      </FormRows>
      {seatNote ? (
        <StatusLine tone="info" data="seat-step">
          {seatNote.words}
        </StatusLine>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton tone="neutral" icon={RotateCw} label="Rotate" disabled={!canEdit} onClick={onRotate} />
        {venue ? null : <ActionButton tone="neutral" icon={Armchair} label="Edit chairs…" disabled={!canEdit} onClick={onEditChairs} />}
        {venue ? null : linked ? (
          <ActionButton tone="neutral" icon={Ungroup} label="Unlink" disabled={!canEdit} onClick={onUnlink} />
        ) : (
          <span data-seat-plan-link="" className="inline-flex">
            <ActionButton tone={linkPressed ? 'brand' : 'neutral'} icon={Link2} label="Link…" aria-pressed={linkPressed} disabled={!canEdit} onClick={onLink} />
          </span>
        )}
        {onSwap ? (
          <span data-seat-plan-swap="" className="inline-flex">
            <ActionButton tone={swapPressed ? 'brand' : 'neutral'} icon={ArrowLeftRight} label="Swap with another table…" aria-pressed={swapPressed} disabled={!canEdit} onClick={onSwap} />
          </span>
        ) : null}
        {seatPeople}
        {/* The row's one filled step, in the accent (the template's) — see `a-sheet-button-always-shows-its-word.test.ts`. */}
        <span className="ml-auto inline-flex">
          <ActionButton tone="brand" main icon={Check} label="Done" onClick={onDone} />
        </span>
      </div>
      <span className="self-start">
        <ActionButton tone="danger" icon={Trash2} label="Delete this table" disabled={!canEdit} onClick={onDelete} />
      </span>
    </div>
  );
}
