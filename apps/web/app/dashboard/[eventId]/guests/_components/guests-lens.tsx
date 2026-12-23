'use client';

/**
 * guests-lens.tsx — WHAT THE GUESTS SCREEN HANDS ITS VIEWS (R4 slice 1, owner 2026-10-29: "the thumb row on every view").
 *
 * The Guests screen (`guests-screen.tsx`) owns the ONE ⇅ state (`lib/guests-filter.ts`, kept in the address) and the ONE
 * thumb-row seat at the foot of the screen (`.lower`). List and Map draw their row there themselves; Seats and March are
 * the shipped makers, drawn whole by the page — so they read this context and draw THE SAME `ThumbRow` into that seat
 * (a portal into `slot`), only while their view is the one on screen. Their ⇅ is the shared Show (`setFilter` writes it
 * for every view), never a copy.
 *
 * Outside Guests (the Studio, the lab's other parts) there is no lens: a maker draws its own shipped chrome.
 */
import { createContext, useContext, useMemo } from 'react';
import { useHydrated } from '@/lib/use-hydrated';
import type { SeatingRows } from './seating-rows-context';
import type { GuestsFilter } from '@/lib/guests-filter';
import type { ThumbRow } from '@/components/thumb-row';
import type { GuestsView, SeatMode } from '@/lib/guests-views';
import type { SectionHeadToolbar } from './section-head-toolbar';

export type GuestsLens = {
  /** The view on screen — a kept-hidden maker draws no row. */
  view: GuestsView;
  /** The element the thumb row is drawn into (null until mounted). */
  slot: HTMLElement | null;
  filter: GuestsFilter;
  setFilter: (next: GuestsFilter) => void;
  hasSides: boolean;
  /**
   * Does this guest pass the shared Show? Read off the Guests screen's own list (every field `replyFilterMatches`
   * needs), so a seat or a walk is judged by the same rule as the carousel's count. A guest the list does not hold
   * (removed since) is never dimmed — the lens does not judge what it cannot read.
   */
  shows: (guestId: string) => boolean;
  /**
   * THE shared row component, handed down — so a maker draws it without importing it (the march and the seat plan are
   * also the Maker's lazy pieces; importing the row there would pull its CSS module into every place they load).
   */
  ThumbRow: typeof ThumbRow;
  /** The guests the shipped search finds for these words (`rosterSearchMatches` — names, nickname, role, group…). */
  find: (words: string) => ReadonlySet<string>;
  /**
   * 🏷 R4 slice 5 — the SELECTED header's toolbar, handed down like `ThumbRow` (the List's own, `section-head-toolbar.tsx`),
   * and the one door that renames an entourage section's heading (`renameSection`, the ONE writer of `events.role_names`,
   * the list taking the word at once). Absent = no toolbar (a viewer who may only look).
   */
  HeadToolbar?: typeof SectionHeadToolbar;
  sectionWords?: (key: string) => { current: string; usual: string | null } | null;
  renameSection?: (key: string, text: string) => Promise<string | null>;
  /**
   * 🎚 R4 slice 2 — THE TOP ROW'S REVERSE CHANNEL. Seats' mode (List · 2D · 3D) is picked in the Guests top row, but its
   * ONE state stays the seat plan's (`seating-editor.tsx`): the plan tells the screen its mode and how to change it —
   * never a second state. Null = the plan has gone (or another view is on screen).
   */
  registerSeats?: (api: SeatsChannel | null) => void;
  /** The top row's seat for the view's own rounds (Seats' Edit · ⋯), left of the ⚙ — null until mounted. */
  toolsSlot?: HTMLElement | null;
  /**
   * 📌 The top row's seat for the view's own COUNTS (Seats' seated · unseated · tables — owner 2026-10-30, *"Like this
   * one"*: the counts ride the ONE top row on every view), right of its ▾ — null until mounted. Drawn with the ONE count
   * door (`PinCountDoor`).
   */
  countsSlot?: HTMLElement | null;
  /** 🎚 § 8 — the March tells the place menu how many walks it draws ("10 walks"), so the count is never guessed. */
  reportWalks?: (walks: number) => void;
  /**
   * ← BACK FROM SEATS (owner 10 Dec 2026, the seat plan's Done amendment): the plan's Back, beside its Done, goes to the
   * Guests look used last (List or Map) — through the same switch as the top row, so its leave question asks first.
   */
  leaveSeats?: () => void;
  /**
   * 📐 "N NOT SEATED ›" ON THE PLAN (F, owner 12 Dec 2026; drawing PR #9007 frame 4, the controller's ruled door): Guests,
   * narrowed to who has no seat yet (the `noseat` Show key). Through the same switch, so the leave question asks first.
   */
  showUnseated?: () => void;
  /**
   * 🏷 SEAT PLAN PART 2a — "open seating at this guest's table" (a row's Table tag, the guest card's Seat line). The
   * plan moves its bar there (or, for a guest with no seat, to the first table with room for their party) and clears it.
   */
  seatAt?: { guestId: string; tick: number } | null;
  clearSeatAt?: () => void;
  /**
   * 🪑 SEATING HAPPENS IN THE GUESTS LIST (spec #8979): on its People step the plan hands the screen a place for the list
   * (`slot`) and its live seating (`rows`); the screen draws ITS OWN list there — the same rows, search and Show & sort —
   * inside `SeatingRowsContext`. `keep` = the guests just seated at the bar's table: "No seat yet" keeps them in view, with
   * their tag, until the table changes. Null = not seating.
   */
  reportPeople?: (people: SeatingPeople | null) => void;
};

export type SeatingPeople = { slot: HTMLElement; rows: SeatingRows; keep: ReadonlySet<string> };

export type SeatsChannel = {
  mode: SeatMode;
  setMode: (mode: SeatMode) => void;
  show3D: boolean;
  /** 📏 The plan is being edited (its Done is in the row): the Guests ⓘ and ⚙ step aside so the row stays one line. */
  editing?: boolean;
  /**
   * 🪑 Leaving Seats with changes not saved yet (owner 10 Dec 2026): the plan asks once — Save · Discard · Keep editing —
   * and calls `go` itself when the person goes on. True = the plan is asking (the switch waits); false = nothing to ask.
   */
  confirmLeave?: (go: () => void) => boolean;
};

export const GuestsLensContext = createContext<GuestsLens | null>(null);

/**
 * The lens for one maker view — null when this maker is not inside Guests, or its view is not the one on screen.
 *
 * 💧 THE SEATS WAIT UNTIL THIS MAKER HAS HYDRATED (live, Admin › Problems, 6–23 Dec 2026: React #418 on direct loads
 * of `?gview=seats` and `?gview=march`, whenever the maker arrived after the screen had mounted). Seats and March stream in their own Suspense boundary, so the Guests screen can
 * be mounted — its seats real elements — BEFORE the maker's first render here. The server drew no portal; a maker
 * handed a seat at once drew one in its hydration pass, and React threw the server's page away and drew it again. So
 * while this boundary hydrates every seat reads null, exactly as on the server. A maker opened by a tap is not
 * hydrating: it gets its seats in its first render. 🔒 guests/a-maker-waits-for-its-seats.test.ts
 */
export function useGuestsLens(view: GuestsView): GuestsLens | null {
  const lens = useContext(GuestsLensContext);
  const hydrated = useHydrated();
  const mine = lens && lens.view === view ? lens : null;
  return useMemo(
    () => (mine && !hydrated ? { ...mine, slot: null, toolsSlot: null, countsSlot: null } : mine),
    [mine, hydrated],
  );
}
