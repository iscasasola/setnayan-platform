/**
 * WHERE A `PickMenu` LIST OPENS — pure, so the placement is executed by a test,
 * not described by one.
 *
 * Measured live on production (2026-09-27, controller, commit 3e45275): the
 * element sheet's Font dropdown opened ENTIRELY below a 390×844 phone screen
 * (button at 455, list drawn at 880), and off the right edge of a 1440 desktop.
 * Two faults, fixed in two places:
 *
 *   1. CONTAINING BLOCK — the sheet is `.sn-glass-bare`, whose `backdrop-filter`
 *      makes it the containing block for every `position: fixed` descendant, so
 *      viewport coordinates were added to the sheet's own offset. `PickMenu`
 *      now portals the list to `document.body`; that fix lives there.
 *   2. NO ROOM BELOW — "Home ▾" sits near the bottom of a phone, and a list
 *      that always opens downward shows ~66px of itself. THIS function decides:
 *      below when it fits; otherwise ABOVE when there is more room above; and
 *      the height is always capped to the room on the chosen side, so a long
 *      list scrolls inside itself instead of leaving the screen.
 *
 * All figures are CSS pixels in viewport coordinates (getBoundingClientRect).
 */

import { createContext, type ReactNode } from 'react';
// 📱 The floor (the bottom bar's top) is measured in the DOM, so it lives there; re-exported here so `pick-menu.tsx`
// spends no import line of its own (it sits at its inline-size line — pick-menu-stays-inline.test.ts).
export { pickViewport } from '@/lib/reveal-above-chrome';
// 🔘 A row that cannot be picked yet — label only, its reason in the ⓘ (owner 2026-10-31, "Yes, tidy it").
export { PickOffRow } from './pick-menu-off-row';

/** Gap between the button and the list. */
export const PICK_LIST_GAP = 6;
/** Distance the list always keeps from the top and bottom edges (and a bar). */
export const PICK_LIST_MARGIN = 8;
/** 📏 The page's side gutter (house spacing 16): the list never sits closer to the left or right edge than the page's
 *  own content does (screenshot fixes, 2 Dec 2026 — the card maker's "How the price works" list touched the edge). */
export const PICK_LIST_SIDE = 16;
/** The list is never narrower than this, nor than its button. */
export const PICK_LIST_MIN_WIDTH = 160;
/** Never taller than this share of the screen, even with room (was `max-h-[60dvh]`). */
export const PICK_LIST_MAX_SHARE = 0.6;

export type PickListPlacement = {
  top: number;
  left: number;
  minWidth: number;
  /** The list scrolls inside itself past this. */
  maxHeight: number;
  /** 📏 Never past the right side gutter: a list sized by its content (`width: auto`) stops here and wraps its words. */
  maxWidth: number;
  side: 'below' | 'above';
};

export function placePickList({
  button,
  listHeight,
  listWidth = 0,
  viewport,
  minWidth: wanted,
  prefer,
}: {
  /** The button's rect. */
  button: { top: number; bottom: number; left: number; width: number };
  /** The list's full content height (its `scrollHeight`), 0 before it has mounted. */
  listHeight: number;
  /** The list's drawn width (its `offsetWidth`), 0 before it has mounted — content can make it wider than `minWidth`,
   *  and the right-edge clamp must use what is drawn. */
  listWidth?: number;
  /** `floor` (📱 2026-10-20): the bottom bar's top — the list never opens down over the bar (`pickViewport`,
   *  lib/reveal-above-chrome.ts). Absent = the screen's bottom edge. */
  viewport: { width: number; height: number; floor?: number };
  /** 📏 The list's own floor width (`PickMenuProps.menuMinWidth`, owner-approved 2026-10-30 for the Papic card head: its
   *  options must not wrap). Never wider than the screen less its margins; absent = today's rule exactly. */
  minWidth?: number;
  /** ⬆ Admin reorg v10 (17 Nov 2026, "sheet dropdowns on the phone open upward"): open ABOVE whenever the list fits
   *  there. Absent = today's rule exactly (below when it fits). */
  prefer?: 'above';
}): PickListPlacement {
  const minWidth = Math.min(
    Math.max(button.width, PICK_LIST_MIN_WIDTH, wanted ?? 0),
    Math.max(button.width, PICK_LIST_MIN_WIDTH, viewport.width - 2 * PICK_LIST_SIDE),
  );
  const drawnWidth = Math.max(minWidth, listWidth);
  const left = Math.max(PICK_LIST_SIDE, Math.min(button.left, viewport.width - drawnWidth - PICK_LIST_SIDE));
  const maxWidth = Math.max(minWidth, viewport.width - left - PICK_LIST_SIDE);

  const cap = Math.floor(viewport.height * PICK_LIST_MAX_SHARE);
  const want = Math.min(Math.max(0, listHeight), cap);
  const roomBelow = Math.max(0, Math.min(viewport.height, viewport.floor ?? viewport.height) - button.bottom - PICK_LIST_GAP - PICK_LIST_MARGIN);
  const roomAbove = Math.max(0, button.top - PICK_LIST_GAP - PICK_LIST_MARGIN);

  const upFirst = prefer === 'above' && want <= roomAbove;
  if (!upFirst && (want <= roomBelow || roomBelow >= roomAbove)) {
    return {
      top: button.bottom + PICK_LIST_GAP,
      left,
      minWidth,
      maxWidth,
      maxHeight: Math.min(cap, roomBelow),
      side: 'below',
    };
  }
  const maxHeight = Math.min(cap, roomAbove);
  const drawn = Math.min(want, maxHeight);
  return {
    top: button.top - PICK_LIST_GAP - drawn,
    left,
    minWidth,
    maxWidth,
    maxHeight,
    side: 'above',
  };
}

/**
 * The list's RUNS: consecutive options that share a `group` sit under one
 * heading; options with no group (every picker but the compact Maker bar) form
 * a run with `group: null` and are drawn with no heading at all. Order is kept
 * exactly — a group is never gathered from two places in the list.
 */
export function pickRuns<T extends { group?: string }>(options: readonly T[]): { group: string | null; options: T[] }[] {
  const runs: { group: string | null; options: T[] }[] = [];
  for (const o of options) {
    const g = o.group ?? null;
    const last = runs[runs.length - 1];
    if (last && last.group === g) last.options.push(o);
    else runs.push({ group: g, options: [o] });
  }
  return runs;
}

/** A group heading's classes; `sticky` pins it while its own options scroll under it. */
export function groupHeadClass(sticky: boolean): string {
  return `px-3 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink/50 ${
    sticky ? 'sticky top-0 z-[1] rounded-lg bg-cream/95' : ''
  }`;
}

/** A font row is `content-visibility: auto` — see the notes in `pick-menu-types.ts`. */
export function fontRowClass(fontFamily: string | undefined): string | undefined {
  return fontFamily ? '[contain-intrinsic-size:auto_44px] [content-visibility:auto]' : undefined;
}

/**
 * ▁ ON A PHONE IN THE NEW MAKER A LIST OPENS AS THE ONE BOTTOM SHEET (owner
 * 2026-10-06: every pop-up opens from the bottom; `MakerSheet`, launch/_components/maker-sheet.tsx).
 * The shell hands the sheet down (`PickSheetContext`) only while
 * `stagesStudio`, the one Maker since 2026-10-25 is on; with none handed — every other page, and
 * the shipped Maker — a list opens where `placePickList` puts it, as before.
 */
export type PickSheet = (p: { label: string; onClose: () => void; children: ReactNode }) => ReactNode;
export const PickSheetContext = createContext<PickSheet | null>(null);
/** The list goes into the sheet: one was handed down, and the screen is a phone's (< lg). */
export function pickOpensAsSheet(sheet: boolean, viewportWidth: number): boolean {
  return sheet && viewportWidth < 1024;
}

/** The ▾ button. */
export function pickButtonClass(compact: boolean): string {
  return `sn-press sn-press-ring sn-hit inline-flex min-w-0 max-w-full items-center gap-1.5 whitespace-nowrap rounded-full bg-white/70 font-semibold text-ink transition-colors duration-300 ease-in-out hover:bg-white dark:border dark:border-ink/15 dark:bg-raised dark:hover:bg-raised ${
    compact ? 'min-h-7 px-2 text-xs' : 'min-h-10 px-3 text-[13px]'
  }`;
}

/**
 * 🎨 THE DROPDOWN'S COLOURS (owner 2026-10-08, the approved template gallery: *"Dropdown — Chevron should be teracota
 * color?"* · "what is ON or PICKED is terracotta; what is off is grey"). Everywhere but the guest's Event Hub:
 *   · the ▾ is the accent — the small mark that says "you can tap this";
 *   · the PICKED option is said by accent words and an accent ✓ at its end — no longer a filled ink row;
 *   · a multi-pick's ✓ is the accent too (it was green).
 * The accent is the ONE token by its job (`accent`, `globals.css` `--sn-accent`) — never a colour written here.
 *
 * 🚪 THE ONE EXEMPTION — inside the guest's Event Hub (`.sn-editorial`, `app/[slug]`) nothing is app-styled: the ▾
 * takes the page's own ink (a CSS rule on the button's side, so it holds on the first paint), and the list — which
 * is portalled to <body>, outside the hub's box — is told by `pickInHub` and keeps the look it always had there.
 */
export function pickInHub(button: Element | null): boolean {
  return Boolean(button?.closest('.sn-editorial'));
}

/** The ▾ in the button: the accent; inside the guest's Event Hub, the page's own ink. Turns over while open. */
export function pickArrowClass(open: boolean): string {
  return `h-3.5 w-3.5 shrink-0 text-sn-accent transition-transform duration-300 [.sn-editorial_&]:text-inherit ${open ? 'rotate-180' : ''}`;
}

/** One option's row — `chosen` is the single-pick value: accent words (`plain`, the guest hub: the filled ink row it always was). */
export function pickOptionClass(roomy: boolean, chosen: boolean, plain = false): string {
  return `flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-[14px] transition-colors duration-300 ease-in-out disabled:cursor-default disabled:text-ink/40 ${
    roomy ? 'py-2' : ''
  } ${chosen ? (plain ? 'bg-ink text-cream' : 'text-sn-accent hover:bg-ink/5') : 'text-ink hover:bg-ink/5'}`;
}

/** The ✓ at the end of a picked option (single- or multi-pick). After a trail it sits beside it, not pushed apart. */
export function pickTickClass(plain: boolean, afterTrail = false): string {
  return `${afterTrail ? 'pl-2' : 'ml-auto pl-3'} shrink-0 text-[14px] font-semibold ${plain ? 'text-success-700' : 'text-sn-accent'}`;
}

/** An option's trailing word or mark, in its tone — `onFill`: it sits on the hub's filled ink row and takes that row's ink. */
export function pickTrailClass(tone: 'ok' | 'left' | 'muted', onFill: boolean): string {
  return `ml-auto shrink-0 pl-3 text-[13px] font-semibold ${
    onFill ? 'opacity-80' : tone === 'ok' ? 'text-success-700' : tone === 'left' ? 'text-terracotta-700' : 'text-ink/50'
  }`;
}

/**
 * Does a press close the open list? Only outside both its button and its list — and never on the opt-in dim
 * (`[data-pick-scrim]`, `pick-menu-scrim.tsx`), which closes on its own click so the press never lands on what is
 * behind it (Simplest Schedule, fault 14).
 */
export function pickPressOutside(target: EventTarget | null, btn: Element | null, list: Element | null): boolean {
  const t = target as Element | null;
  if (t?.closest?.('[data-pick-scrim]')) return false;
  return !btn?.contains(t) && !list?.contains(t);
}
