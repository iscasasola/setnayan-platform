'use client';

import { createContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, X } from 'lucide-react';
import { useModalA11y } from '@/lib/use-modal-a11y';
import { useBackCloses } from '@/lib/use-back-closes';
import { usePortalHost } from '@/lib/use-portal-host';
import { useKeyboardRide } from '@/lib/keyboard-ride';
import { OverlayBackdrop } from './overlay-backdrop';
import { useShellBoundary, type ShellBoundary } from './shell-boundary';
import { closeWindow, growPlan, playGrowParts, riseOriginNow, sheetGrowFrames, watchRiseOrigins, type GrowParts, type GrowPlan } from '@/lib/rise-screen';
import { RISE_CLOSE_MS, RISE_EASE, RISE_MS, RISE_REDUCED_MS } from '@/lib/rise-motion';
import { EASE_SETTLE, MOVE_MS, QUICK_MS } from '@/lib/motion-table';
import { springEasing } from '@/lib/rows-move';

// Note presses from the moment a sheet can open, so the first door tapped already has an origin (idempotent).
if (typeof window !== 'undefined') watchRiseOrigins();

/** Server-safe layout effect (the sheet is also rendered to static markup in tests). */
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const boxOf = (el: Element) => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};
const radiusOf = (el: HTMLElement) => {
  const n = parseFloat(getComputedStyle(el).borderTopLeftRadius);
  return Number.isFinite(n) ? n : 14;
};
const reducedNow = () => typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

/**
 * 🎞 THE GROW, ON A SHEET (owner 2026-11-13, DECISION_LOG "Motion system approved"; ported from #7686 onto the ONE grow
 * player on 18 Nov, MOTION_STANDARD_2026-11-18.md § 0): the panel opens OUT OF the thing that was pressed — moved onto
 * it and clipped to its box (`sheetGrowFrames`), then into place unclipped in Move 320 ms on Settle — its head, first
 * block and the rest arriving in three steps 40 ms apart, ✕ and the foot last (`playGrowParts`, the same player as Rise
 * full screen), the dark fading in with the shape. Closing plays the mirror at 80 %, chrome first, back into the same
 * thing, and only then leaves the page — still showing what it showed. No fresh press behind it (a deep link, a reload,
 * an automatic open): it simply appears and simply leaves, as before. Reduced motion: a 120 ms cross-fade.
 */
function sheetParts(root: HTMLElement): (GrowParts & { panel: HTMLElement; backdrop: HTMLElement | null }) | null {
  const panel = root.querySelector<HTMLElement>('[data-sheet-panel]');
  if (!panel) return null;
  const head = panel.querySelector(':scope > [data-sheet-head], :scope > [data-sheet-pinned], :scope > header');
  const body = panel.querySelector(':scope > [data-sheet-body]');
  return {
    panel,
    backdrop: root.querySelector<HTMLElement>('[data-overlay-backdrop]'),
    title: head,
    blocks: body ? Array.from(body.children).slice(0, 9) : [],
    chrome: Array.from(panel.querySelectorAll('[data-sheet-close], [data-sheet-handle]')),
    bar: Array.from(panel.querySelectorAll(':scope > [data-sheet-foot]')),
  };
}

/** Play the sheet's grow — open, or (`out`) the mirror at 80 % — and resolve when the last part has played. */
function playSheetGrow(parts: NonNullable<ReturnType<typeof sheetParts>>, origin: HTMLElement, out: boolean): Promise<void> {
  const runs: Animation[] = [];
  const fade = [{ opacity: 0 }, { opacity: 1 }];
  if (reducedNow()) {
    runs.push(parts.panel.animate(fade, { duration: RISE_REDUCED_MS, easing: 'linear', direction: out ? 'reverse' : 'normal', fill: out ? 'forwards' : 'none' }));
    if (out && parts.backdrop) runs.push(parts.backdrop.animate(fade, { duration: RISE_REDUCED_MS, easing: 'linear', direction: 'reverse', fill: 'forwards' }));
  } else {
    const plan = growPlan(false, true) as GrowPlan;
    const shape = out ? closeWindow(plan.shape, plan) : plan.shape;
    const frames = sheetGrowFrames(boxOf(origin), boxOf(parts.panel), radiusOf(origin));
    runs.push(parts.panel.animate(frames, { duration: out ? RISE_CLOSE_MS : RISE_MS, delay: shape.delay, easing: RISE_EASE, direction: out ? 'reverse' : 'normal', fill: out ? 'forwards' : 'backwards' }));
    runs.push(...playGrowParts(parts, plan, out));
    // The dark comes and goes with the shape (and is already gone when the sheet leaves the page, so nothing flashes).
    if (parts.backdrop) runs.push(parts.backdrop.animate(fade, { duration: out ? RISE_CLOSE_MS : RISE_MS, delay: shape.delay, easing: 'linear', direction: out ? 'reverse' : 'normal', fill: out ? 'forwards' : 'backwards' }));
  }
  return Promise.all(runs.map((a) => a.finished.catch(() => undefined))).then(() => undefined);
}

/**
 * 🎞 STACK (owner 18 Nov 2026, MOTION_STANDARD_2026-11-18.md § 4 #2 — "sheets use Stack"): a sheet with no fresh press
 * behind it (a deep link, an automatic open) used to simply appear. It now SLIDES IN from the edge it stands on — up
 * from the foot on a phone (Move 320 on Spring), in from the right as a drawer (Move on Settle: a spring's overshoot
 * would open a gap at the screen's edge), a centred form page rises 24 px and fades — and leaves the same way at 80 %
 * of the open, on Settle, the dark fading in Quick. Transform and opacity only. Tapped again mid-move it turns around
 * FROM WHERE IT IS (the transform in flight is the next move's first frame). Reduced motion: a 120 ms cross-fade.
 * 🔒 lib/the-motion-core-moves-by-transform.test.ts
 */
const STACK_ID = 'sn-sheet-stack';
function playSheetStack(parts: NonNullable<ReturnType<typeof sheetParts>>, out: boolean): Promise<void> {
  const { panel, backdrop } = parts;
  const runs: Animation[] = [];
  const fade = [{ opacity: 0 }, { opacity: 1 }];
  // Where a move in flight has the panel right now — read BEFORE anything is cancelled.
  const live = getComputedStyle(panel);
  const at = live.transform && live.transform !== 'none' ? new DOMMatrixReadOnly(live.transform) : null;
  const dimNow = backdrop ? parseFloat(getComputedStyle(backdrop).opacity) : 1;
  for (const a of [...panel.getAnimations({ subtree: true }), ...(backdrop?.getAnimations() ?? [])]) a.cancel();
  if (reducedNow()) {
    runs.push(panel.animate(fade, { duration: RISE_REDUCED_MS, easing: 'linear', direction: out ? 'reverse' : 'normal', fill: out ? 'forwards' : 'none' }));
    if (out && backdrop) runs.push(backdrop.animate(fade, { duration: RISE_REDUCED_MS, easing: 'linear', direction: 'reverse', fill: 'forwards' }));
  } else {
    const r = panel.getBoundingClientRect();
    // A drawer stands on the right edge, top to bottom; anything else that reaches the foot of the screen is a foot sheet.
    const side = r.right >= window.innerWidth - 1 && r.width < window.innerWidth - 1 && r.top <= 1;
    const foot = !side && r.bottom >= window.innerHeight - 1;
    const away = foot ? `translate(0px, ${Math.round(r.height)}px)` : side ? `translate(${Math.round(r.width)}px, 0px)` : 'translate(0px, 24px)';
    const here = at && (Math.abs(at.m41) > 0.5 || Math.abs(at.m42) > 0.5) ? `translate(${at.m41}px, ${at.m42}px)` : null;
    const faint = foot || side ? 1 : 0;
    const put = { transform: 'translate(0px, 0px)', opacity: 1 };
    if (out) {
      runs.push(panel.animate([{ transform: here ?? put.transform, opacity: 1 }, { transform: away, opacity: faint }], { duration: RISE_CLOSE_MS, easing: EASE_SETTLE, fill: 'forwards', id: STACK_ID }));
    } else {
      // The spring's overshoot lifts a foot sheet a few px past its place: its own ground hangs under it meanwhile.
      if (foot) panel.setAttribute('data-sheet-under', '');
      const rise = panel.animate([{ transform: here ?? away, opacity: here ? 1 : faint }, put], { duration: MOVE_MS, easing: foot ? springEasing() : EASE_SETTLE, fill: 'backwards', id: STACK_ID });
      const settle = () => panel.removeAttribute('data-sheet-under');
      rise.finished.then(settle, settle);
      runs.push(rise);
    }
    if (backdrop) {
      const from = Number.isFinite(dimNow) && dimNow < 1 ? dimNow : out ? 1 : 0;
      runs.push(backdrop.animate([{ opacity: from }, { opacity: out ? 0 : 1 }], { duration: QUICK_MS, easing: EASE_SETTLE, fill: out ? 'forwards' : 'backwards', id: STACK_ID }));
    }
  }
  return Promise.all(runs.map((a) => a.finished.catch(() => undefined))).then(() => undefined);
}

/**
 * 🎞 THE HALF ↔ MAX SNAP, BY TRANSFORM (18 Nov, § 1 "rule breakers": "the `sheet.tsx` max-height snap — layout, costs
 * every frame"). The panel takes its new height AT ONCE; what moves is a transform from where its top edge was to
 * where it now is — up on Spring (Move), down on Settle (Move), the old height held under it until it has slid.
 * `fromTop` is the top edge as it was seen before the change (a snap in flight included, so it turns around from there).
 */
const SNAP_ID = 'sn-sheet-snap';
function playSheetSnap(panel: HTMLElement, fromTop: number): void {
  if (typeof panel.animate !== 'function') return;
  for (const a of panel.getAnimations()) if (a.id === SNAP_ID) a.cancel();
  panel.style.maxHeight = '';
  if (reducedNow()) return;
  const now = panel.getBoundingClientRect();
  const dy = fromTop - now.top;
  if (Math.abs(dy) < 1) return;
  if (dy > 0) {
    // Grew: it stands at its new height already — slide it up into place.
    panel.setAttribute('data-sheet-under', '');
    const up = panel.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], { duration: MOVE_MS, easing: springEasing(), id: SNAP_ID });
    const settle = () => panel.removeAttribute('data-sheet-under');
    up.finished.then(settle, settle);
    return;
  }
  // Shrank: keep the old height for the slide down, then let go of it.
  panel.style.maxHeight = `${Math.round(now.bottom - fromTop)}px`;
  const down = panel.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-dy}px)` }], { duration: MOVE_MS, easing: EASE_SETTLE, fill: 'forwards', id: SNAP_ID });
  down.finished.then(
    () => {
      panel.style.maxHeight = '';
      down.cancel();
    },
    () => undefined,
  );
}

// Reusable mobile-first sheet primitive. Slides up from the bottom on
// small screens (single-thumb reach) and docks as a right-side drawer on
// `lg:` and above. Same accessibility contract as the existing
// `app-store/choose-plan-sheet.tsx` — extracted so future sheets don't
// re-implement backdrop / focus trap / ESC handler / scroll lock from
// scratch.
//
// Layout breakpoints:
//   - phone/tablet (< 1024): full-width bottom sheet, rounded top corners,
//     max 90vh, respects `env(safe-area-inset-bottom)` so the bottom of
//     the sheet sits above the home indicator on notched iPhones.
//   - lg+ (>= 1024): right-docked drawer, full height, rounded left corners
//     (mobile pattern → desktop pattern per the "platform-appropriate
//     patterns" responsive memory).
//
// 🚨 THE DOCK POINT WAS `sm:` (640) AND THE APP DISAGREES WITH IT AT `lg:`
// (1024). `bottom-nav.tsx` is `lg:hidden` — the phone bar is on screen right up
// to 1023px. So between 640 and 1023 this app rendered its PHONE chrome and a
// DESKTOP side drawer at the same time: a floating bottom pill under a half-
// width panel pinned to the right edge. That band is every tablet, a large
// phone in landscape, a foldable, and any browser window that is not maximised.
// The owner hit it opening the Papic uploader and said the screen looked
// unfinished. It was not a styling accident — it was two components answering
// "is this a phone?" with two different numbers.
//
// 🔑 ONE APP, ONE ANSWER. The breakpoint is now the same line the navigation
// already draws. If that line ever moves, both must move together.
//
// 📱→🖥 …AND SINCE 2026-10-19 THAT LINE IS PER SURFACE (owner, DECISION_LOG
// "APPROVED — COUPLE DASHBOARD DESKTOP + TABLET (AREA 2)"). The couple's event
// tree stops being a phone at 701 (`tab:`); every other tree still at 1024
// (`lg:`). The sheet reads the surface's answer from `useShellBoundary()` — the
// same prop that hides that surface's dock — so the two still agree everywhere.
// Each answer is ONE complete class set below, never a mix.
//
// 📱 FOLDABLES (2026-09-25) — the `FOLDABLES` block at the end of globals.css
// (never a `.css` import here: tests load this module under node), not
// Tailwind classes, because
// none of these is a desktop rule and the guard beside this file rightly
// forbids a second breakpoint among the classes:
//   - between 640 and the dock point the bottom sheet stays a bottom sheet but
//     stops at 40rem, centred (Material's large-screen bottom-sheet cap). On a
//     Galaxy Fold's 690px inner screen it spanned edge to edge;
//   - a phone folded like a BOOK (two side-by-side viewport segments — a
//     half-open Fold, a Surface Duo spanned) puts the sheet on the right-hand
//     segment instead of across the hinge;
//   - a phone folded like a LAPTOP (two stacked segments — Flex mode) keeps it
//     on the lower half.
// A resize never remounts the sheet: every one of these is CSS, so a fold or
// unfold mid-flow keeps what the person typed.
//
// Accessibility (all via the shared `useModalA11y` primitive):
//   - role="dialog" + aria-modal="true"
//   - aria-labelledby points at a heading the consumer renders
//   - ESC key closes the sheet (composes `useEscapeKey`)
//   - focus moves into the sheet on open, Tab is trapped inside it, and
//     focus is restored to the trigger on close
//   - body scroll locked while open (no background scrolling under
//     the sheet)
//   - backdrop click closes
//   - the phone's Back closes it (`useBackCloses`, one history entry of its own)
//   - close-button is always rendered with a 44×44px hit target (the template's floor, 2026-10-12)
//
// 🔝 DRAWN ON TOP OF THE WHOLE SCREEN — THE SHEET PORTALS ITSELF (owner, live iPhone 2026-10-29: *"the pop up is
// behind the bottom nav"*). A `fixed inset-0 z-50` box can only rise as high as its nearest stacking context, and every
// event page lives inside one — `<main class="sn-vt-page">` carries a `view-transition-name`. Rendered in place, the
// Home coordinator sheet and the Guests › Seats table sheet painted UNDER the bottom bar and the top bar (the "Full
// access" row unreachable). Some callers had learned to wrap the sheet in `createPortal` themselves; the ones that
// did not were trapped. Now the sheet is drawn into <body> by itself (`usePortalHost`), so no caller can get it wrong
// — a caller's own portal around it still works (a portal inside a portal lands on <body> once). On the server and the
// very first client render there is no <body> to reach yet, so a sheet open at mount is drawn in place for that one
// frame (the server's HTML and the first paint agree), then moves (the focus trap engages
// there). 🔒 `app/_components/an-open-panel-clears-the-top-bar.test.ts`.
//
// NOT handled here (consumer's responsibility):
//   - the heading element itself — consumer renders it so it can
//     style/translate freely. Pass the heading's `id` via
//     `labelledById`.

/**
 * The two complete geometries, one per boundary. Literal strings on purpose:
 * Tailwind only generates what it can read, and `sheet-agrees-with-the-nav`
 * reads each set to hold it to ONE breakpoint.
 */
const SHEET_AT: Record<
  ShellBoundary,
  { root: string; panel: string; narrow: string; wide: string; full: string; page: string; half: string; max: string; typing: string; handle: string }
> = {
  lg: {
    root: 'fixed inset-0 z-50 flex h-[100dvh] items-end justify-center lg:items-stretch lg:justify-end focus:outline-none',
    panel:
      'relative flex max-h-[90dvh] w-full flex-col rounded-t-3xl bg-frame shadow-sn-sheet lg:h-full lg:max-h-none lg:rounded-l-3xl lg:rounded-tr-none lg:shadow-sn-sheet-side',
    narrow: 'lg:w-[22rem]',
    wide: 'lg:w-[min(34rem,92vw)]',
    full: 'max-lg:h-[100dvh] max-lg:max-h-[100dvh] max-lg:rounded-t-none',
    half: 'max-lg:max-h-[52dvh]',
    max: 'max-lg:max-h-[calc(100dvh-48px)]',
    typing: 'max-lg:mb-[var(--sheet-kb-b)] max-lg:max-h-[var(--sheet-kb-h)]',
    handle: 'lg:hidden',
    page:
      'relative flex max-h-[90dvh] w-full flex-col rounded-t-3xl bg-frame shadow-sn-sheet lg:mx-auto lg:my-6 lg:h-[calc(100dvh-3rem)] lg:max-h-none lg:w-[min(50rem,calc(100vw-3.5rem))] lg:rounded-3xl lg:shadow-[0_30px_80px_-40px_rgba(26,26,26,0.4)]', // no-card-ok: the modal sheet's own panel, the same surface as `panel` above, centred
  },
  tab: {
    root: 'fixed inset-0 z-50 flex h-[100dvh] items-end justify-center tab:items-stretch tab:justify-end focus:outline-none',
    panel:
      'relative flex max-h-[90dvh] w-full flex-col rounded-t-3xl bg-frame shadow-sn-sheet tab:h-full tab:max-h-none tab:rounded-l-3xl tab:rounded-tr-none tab:shadow-sn-sheet-side',
    /* 📐 ONE PANEL WIDTH ON THE COUPLE DASHBOARD — the system's 440 (owner 2026-10-19, DECISION_LOG "APPROVED —
       COUPLE DASHBOARD DESKTOP + TABLET (AREA 2)", Q2: "440 · one token"). `wide` is the SAME panel here: the
       prototype narrows the Suppliers date sheet (≈540 at 1280) to match. Other surfaces keep `lg` as shipped. */
    narrow: 'tab:w-[min(27.5rem,calc(100vw-3.5rem))]',
    wide: 'tab:w-[min(27.5rem,calc(100vw-3.5rem))]',
    full: 'max-tab:h-[100dvh] max-tab:max-h-[100dvh] max-tab:rounded-t-none',
    half: 'max-tab:max-h-[52dvh]',
    max: 'max-tab:max-h-[calc(100dvh-48px)]',
    typing: 'max-tab:mb-[var(--sheet-kb-b)] max-tab:max-h-[var(--sheet-kb-h)]',
    handle: 'tab:hidden',
    /* 📄 A FORM THAT IS A PAGE (makers-match § 1, approved 2026-11-07 — the Add manually sheet draws a wide form
       column on a tablet and a computer, and "always maximize the screen", owner 2026-10-29): centred, as wide as
       the drawing's column (50rem) or the screen allows, never the 440 drawer pinned right. Opt-in (`page`). */
    page:
      'relative flex max-h-[90dvh] w-full flex-col rounded-t-3xl bg-frame shadow-sn-sheet tab:mx-auto tab:my-6 tab:h-[calc(100dvh-3rem)] tab:max-h-none tab:w-[min(50rem,calc(100vw-3.5rem))] tab:rounded-3xl tab:shadow-[0_30px_80px_-40px_rgba(26,26,26,0.4)]', // no-card-ok: the modal sheet's own panel, the same surface as `panel` above, centred
  },
};

/**
 * 🧭 "YOU ARE INSIDE A SHEET" — true for everything drawn in a `Sheet`'s body (context crosses the portal). For a part
 * that floats itself at the foot of the screen by portalling to <body> (the supplier's thumb row) and would otherwise
 * land UNDER the sheet: the service maker's Preview · Create row, opened in Today's New service sheet (live
 * 2026-11-06), was drawn on <body> at z 25, behind the sheet's z-50 — no Create to press. Inside a sheet it stays in
 * place, inside the sheet's own layer. 🔒 `vendor-dashboard/services/the-maker-sheets-open-on-top.test.ts`.
 */
export const InSheet = createContext(false);

export type SheetProps = {
  open: boolean;
  onClose: () => void;
  /** ID of the heading element inside `children`. Required by AT. */
  labelledById: string;
  /**
   * Optional brand strip rendered above the sheet body. When provided,
   * the close button sits next to it. When omitted, the close button
   * floats in the top-right of the sheet body.
   */
  title?: string;
  /**
   * Widen the lg+ drawer from 22rem to ~34rem. For sheets whose body is a
   * SETTINGS SURFACE rather than a single decision — long RTMP URLs, two-column
   * forms, a channel list with per-row controls — 22rem wraps every control onto
   * its own line and turns setup into scrolling. Default false: every existing
   * caller renders byte-identically.
   */
  wide?: boolean;
  /**
   * The backdrop fades in on opacity. (Until 18 Nov 2026 this also put the small `.sn-rise` on the panel; every
   * sheet now moves the one way — the grow, or Stack — so the panel takes no class of its own.) Default false.
   */
  rise?: boolean;
  /**
   * The phone's Back closes the sheet (owner 2026-10-25, `lib/use-back-closes.ts`). Default true. Off only for a sheet
   * whose caller already owns the history entry for it (the reply panel's frame, Panood's setup step) — two entries
   * for one sheet would make Back press twice.
   */
  backCloses?: boolean;
  /**
   * Opened OVER another sheet that stays up (the seat plan's "Swap A with B?" over the open table's sheet): its Back
   * entry stacks on the one under it (`useBackCloses`'s `over`), so closing it never closes the sheet beneath.
   */
  over?: boolean;
  /**
   * ‹ A way BACK drawn at the left of the `title` row — for a sheet that is one step inside a place (Admin › Categories'
   * drawer: ‹ the level it was opened from; owner 2026-10-29, *"add a back button properly"*). It names where it goes;
   * the ✕ still closes. Needs `title` (it lives in that row). Default none: every other caller renders as before.
   */
  back?: { label: string; onBack: () => void };
  /**
   * 📌 THE PINNED ROW (owner 2026-10-29, Admin › Categories panels approved — prototype
   * `carry-2026-10-29/admin-categories-proto`): in place of the `title` row, ‹ · the LEVEL word over the item's NAME
   * (wraps, never cut) · `more` (a ⋯ of rare actions). The ‹ is the way out (`back`), so no ✕ is drawn; Esc, the
   * backdrop and the phone's Back still close. Needs `back`. Default none: every other caller renders as before.
   */
  pinned?: { level: string; name: string; more?: ReactNode };
  /** On a phone the sheet IS the screen — full height, no rounded top (the pinned row's drawer). Default false. */
  full?: boolean;
  /**
   * 📄 The sheet is a FORM PAGE from the dock point up: centred, as wide as a readable form column (50rem) or the
   * screen allows, instead of the right-hand drawer (makers-match § 1, the couple's Add manually — 2026-11-07). On a
   * phone it is the same bottom sheet. Default false: every other caller renders byte-identically.
   */
  page?: boolean;
  /**
   * 🧭 THE CALLER'S OWN HEAD (Shop › Promote, owner 2026-11-06: "what is the use of our prototype?"): an approved
   * prototype draws its own top row (Prints: ‹ · title over its line · Save all; a QR code: its name · ⓘ · Done). In
   * place of the `title` row and the ✕, this row is drawn above the scrolling body and stays put; the caller's row
   * carries the way out (Esc, the backdrop and the phone's Back still close). Default none: every caller renders as before.
   */
  head?: ReactNode;
  /**
   * 🪪 THE `head` IS ONE 48 px NAME ROW (owner 8 Dec 2026, a page opened on top; look rule
   * `look-rule-panel-header-2026-12-08.md`; the row itself is `panel-frame.tsx`'s, so it loads with the panel, not with
   * every page — the Maker ceiling, #8833): the handle's 44 px press reaches 20 px into it. Default false.
   */
  named?: boolean;
  /** 👍 A row pinned BELOW the scrolling body — the thumb dock (Prints: Design ▾ · QR ▾). Default none. */
  foot?: ReactNode;
  children: ReactNode;
};

export function Sheet({
  open,
  onClose,
  labelledById,
  title,
  wide = false,
  rise = false,
  backCloses = true,
  over = false,
  back,
  pinned,
  full = false,
  page = false,
  head,
  named = false,
  foot,
  children,
}: SheetProps) {
  // Esc-to-close + the page held still and inert behind it + focus management (focus-in, Tab trap, restore on close)
  // via the shared primitive; Back through one history entry of our own.
  const dialogRef = useRef<HTMLDivElement>(null);
  const viaBack = useBackCloses(open && backCloses, onClose, { over });
  const close = backCloses ? viaBack : onClose;
  const host = usePortalHost();
  /* The focus trap, the still page and the inert behind it engage once the sheet stands on <body> — a sheet mounted
     already open is drawn in place for its first frame, and the hook must hold the element that stays, not that one. */
  useModalA11y({ open: open && host !== null, onClose: close, containerRef: dialogRef, back: false });
  const at = SHEET_AT[useShellBoundary()];
  /* ⌨ TYPING IN A SHEET: a phone's keyboard covers the foot of the screen, and with it most of a half-height sheet. While
     it is up the sheet stands on the keyboard and may fill what is still seen (less the 48 px of the max); closed, the
     sheet is back at the height it had. Phone only — the drawer keeps its own. A `full` sheet is the screen: untouched. */
  const kb = useKeyboardRide();
  const typing = kb.open && !full;
  /* 📐 OPENS AT HALF, DRAG UP FOR MORE (Piece 3c · prototype legend row 138, approved 2026-11-12): on a phone every
     bottom sheet opens at about half the screen (≈7 rows) and scrolls inside itself; a drag up on its handle grows it
     to the max (100dvh − 48px), a drag down from the max returns to half, a drag down past the half closes it. A
     short sheet is only as tall as its content (max-height, never height). A `full` sheet IS the screen — untouched.
     The tablet/desktop drawer is untouched (the classes are phone-only). */
  const [snap, setSnap] = useState<'half' | 'max'>('half');
  const dragFrom = useRef<number | null>(null);
  // A drag that moved the sheet is not also a tap (the click that follows a pointerup is swallowed once).
  const dragged = useRef(false);
  useEffect(() => {
    if (open) setSnap('half');
  }, [open]);
  /* 🎞 A snap made BY HAND moves by transform (`playSheetSnap`): the top edge as it was seen just before the change. */
  const snapFrom = useRef<number | null>(null);
  const snapTo = (next: 'half' | 'max') => {
    const panel = dialogRef.current?.querySelector<HTMLElement>('[data-sheet-panel]');
    snapFrom.current = panel ? panel.getBoundingClientRect().top : null;
    setSnap(next);
  };
  useIsoLayoutEffect(() => {
    const from = snapFrom.current;
    snapFrom.current = null;
    const panel = dialogRef.current?.querySelector<HTMLElement>('[data-sheet-panel]');
    if (from === null || !panel) return;
    playSheetSnap(panel, from);
  }, [snap]);

  /* 🎞 Present = drawn: stays true after `open` goes false until the mirrored close has played. */
  const [present, setPresent] = useState(open);
  const originRef = useRef<HTMLElement | null>(null);
  if (open && !present) setPresent(true);
  useIsoLayoutEffect(() => {
    const root = dialogRef.current;
    if (!open || !host || !root) return;
    const parts = sheetParts(root);
    const origin = riseOriginNow();
    originRef.current = origin && !root.contains(origin) ? origin : null;
    if (!parts || typeof parts.panel.animate !== 'function') return;
    if (!originRef.current) {
      // No fresh press behind it: Stack — it slides in from its own edge (and turns a close in flight around).
      void playSheetStack(parts, false);
      return;
    }
    // Opened again while its close was still playing: that close's held last frame must not outlive this open.
    for (const a of [...parts.panel.getAnimations({ subtree: true }), ...(parts.backdrop?.getAnimations() ?? [])]) a.cancel();
    void playSheetGrow(parts, originRef.current, false);
  }, [open, host]);
  useEffect(() => {
    if (open || !present) return;
    const root = dialogRef.current;
    const parts = root ? sheetParts(root) : null;
    const origin = originRef.current;
    if (!parts || typeof parts.panel.animate !== 'function') {
      setPresent(false);
      return;
    }
    let live = true;
    const done = () => {
      if (live) setPresent(false);
    };
    // Back into the thing it grew from; with none (or it has left the page), Stack — out by its own edge.
    (origin && origin.isConnected ? playSheetGrow(parts, origin, true) : playSheetStack(parts, true)).then(done, done);
    return () => {
      live = false;
    };
  }, [open, present]);

  /* While the close plays, the sheet shows what it showed when it was open — a caller that clears its item on close must
     not empty the panel mid-close (that would be a jump). */
  const shown = useRef({ children, head, foot });
  if (open) shown.current = { children, head, foot };

  if (!open && !present) return null;
  const closing = !open;
  if (closing) ({ children, head, foot } = shown.current);

  const sheet = (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledById}
      data-sheet=""
      className={at.root}
      data-sheet-closing={closing ? '' : undefined}
      style={closing ? { pointerEvents: 'none' } : undefined}
    >
      {/* Backdrop — tapping the darkened space dismisses. THE shared one (`overlay-backdrop.tsx`): fixed to the screen,
          dark and blurred, a drag on it moves nothing (owner 2026-10-25). */}
      <OverlayBackdrop onClose={close} fade={rise} />

      {/* Sheet body — `data-sheet-panel` is the hook globals.css's FOLDABLES block sizes on a
          tablet, an unfolded foldable, and a phone folded at a hinge. */}
      <div
        data-sheet-panel=""
        data-sheet-snap={full ? undefined : snap}
        className={`${page ? at.page : `${at.panel} ${wide ? at.wide : at.narrow}`}${full ? ` ${at.full}` : ` ${typing ? at.typing : snap === 'max' ? at.max : at.half}`}`}
        style={typing ? ({ '--sheet-kb-b': `${Math.round(kb.bottom)}px`, '--sheet-kb-h': `${Math.round(kb.height) - 48}px` } as CSSProperties) : undefined}
      >
        {full ? null : (
          <button
            type="button"
            aria-label={snap === 'half' ? 'Show more' : 'Show less'}
            data-sheet-handle=""
            // Under a `named` head the handle's 44 px press reaches 20 px into the row (the row lets a press through,
            // but its ✕): the two share one block, 72 px of chrome, not 92 (look rule, 8 Dec).
            className={`${at.handle} flex h-6 w-full shrink-0 touch-none items-center justify-center${named && head ? ' -mb-5' : ''}`}
            onClick={() => {
              if (dragged.current) {
                dragged.current = false;
                return;
              }
              snapTo(snap === 'half' ? 'max' : 'half');
            }}
            onPointerDown={(e) => {
              dragFrom.current = e.clientY;
              // A drag whose finger lifted off the handle sends no click, so its "swallow one click" must not wait for
              // the NEXT press: every press starts clean (else the next tap on the handle did nothing).
              dragged.current = false;
              e.currentTarget.setPointerCapture?.(e.pointerId);
            }}
            onPointerUp={(e) => {
              const from = dragFrom.current;
              dragFrom.current = null;
              if (from === null) return;
              const dy = e.clientY - from;
              dragged.current = Math.abs(dy) > 8;
              if (dy < -40) {
                if (snap !== 'max') snapTo('max');
              } else if (dy > 60) {
                if (snap === 'max') snapTo('half');
                else close();
              }
            }}
            onPointerCancel={() => {
              dragFrom.current = null;
            }}
          >
            <span aria-hidden className="h-1 w-10 rounded-full bg-ink/20" />
          </button>
        )}
        {head ? (
          <div data-sheet-head="" className={named ? 'pointer-events-none shrink-0' : 'shrink-0'}>
            {head}
          </div>
        ) : pinned && back ? (
          <header data-sheet-pinned="" data-peek-toast-under="" className="sn-pin-hair flex min-h-14 shrink-0 items-center gap-1 pl-2 pr-2 pt-[env(safe-area-inset-top)]">
            <button
              type="button"
              onClick={back.onBack}
              aria-label={`Back to ${back.label}`}
              data-sheet-back=""
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink hover:bg-ink/5"
            >
              <ChevronLeft aria-hidden className="h-[22px] w-[22px]" strokeWidth={1.75} />
            </button>
            <p id={labelledById} className="min-w-0 flex-1 py-2 text-[16px] font-semibold leading-tight text-ink [overflow-wrap:anywhere]">
              <small className="block text-[11.5px] font-medium uppercase tracking-[0.08em] text-ink/55">{pinned.level}</small>
              {pinned.name}
            </p>
            {pinned.more ?? null}
          </header>
        ) : title ? (
          <header className={`flex items-center justify-between gap-3 py-3 ${back ? 'pl-2 pr-5' : 'px-5'}`}>
            {back ? (
              <button
                type="button"
                onClick={back.onBack}
                aria-label={`Back to ${back.label}`}
                data-sheet-back=""
                className="inline-flex min-h-11 min-w-0 items-center gap-1 rounded-full pl-1 pr-3 text-left text-[14px] font-semibold text-ink hover:bg-ink/5"
              >
                <ChevronLeft aria-hidden className="h-5 w-5 shrink-0 text-ink/60" strokeWidth={2} />
                <span className="min-w-0 [overflow-wrap:anywhere]">{back.label}</span>
              </button>
            ) : null}
            <p
              id={labelledById}
              className={`font-mono text-[11px] uppercase tracking-[0.2em] text-terracotta${back ? ' ml-auto shrink-0' : ''}`}
            >
              {title}
            </p>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              data-sheet-close=""
              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink/55 hover:bg-ink/5 hover:text-ink"
            >
              <X aria-hidden className="h-4 w-4" strokeWidth={2} />
            </button>
          </header>
        ) : (
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            data-sheet-close=""
            className="absolute right-[calc(0.75rem+var(--sn-safe-r))] top-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-frame text-ink/70 shadow-sn-frame hover:text-ink"
          >
            <X aria-hidden className="h-4 w-4" strokeWidth={2} />
          </button>
        )}
        <div data-sheet-body="" className={`flex-1 overflow-y-auto overscroll-contain${foot ? '' : ' pb-[max(env(safe-area-inset-bottom),16px)]'}`}>
          <InSheet.Provider value>{children}</InSheet.Provider>
        </div>
        {foot ? (
          <div data-sheet-foot="" className="shrink-0 pb-[env(safe-area-inset-bottom)]">
            {foot}
          </div>
        ) : null}
      </div>
    </div>
  );
  return host ? createPortal(sheet, host) : sheet;
}
