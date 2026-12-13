'use client';

import { useSyncExternalStore } from 'react';

/**
 * 🪑 THE GUEST CARD'S SEAT, LIVE (seat plan 2a, spec #8979 · drawing `guest-card-light`).
 *
 * The guest card opens in the page's inspector, outside the Guests screen's own tree, so the two pieces that know more
 * than the card's one read hand it what they know here:
 *
 * - **The Guests screen** (`guests-screen.tsx`) — who sits at a guest's table ("At their table: …"), read off the list
 *   it already holds (with the plan's waiting changes laid over it while seating), and the door that opens seating at
 *   a guest (`seatAt`: their table, or — not seated — the plan with that guest picked).
 * - **The seat plan** (`seating-editor.tsx`), only while Guests › Seats is on screen — the plan's live table and
 *   priority for a guest, and the moves themselves. Inside seating a change on the card WAITS FOR DONE, like every
 *   seat change; from Guests (no plan on screen) the card saves as it always has.
 *
 * Nothing here reads or writes the database. A card drawn anywhere else (the standalone guest page) finds nothing and
 * draws only what its own read knows. 🔒 lib/the-guest-card-seat-is-live.test.ts
 */

export type SeatCardRoster = {
  /** First names of the others at this guest's table, or null when the table is not known here. */
  matesOf: (guestId: string) => string[] | null;
  /** Open seating at this guest: their table, or — not seated — the plan with them picked. */
  seatAt: (guestId: string) => void;
};

export type SeatCardPlan = {
  /** May this window change the plan now (it holds the edit). */
  canEdit: boolean;
  tables: ReadonlyArray<{ tableId: string; label: string }>;
  /** The table the plan draws this guest at now (waiting changes included), or null. */
  tableOf: (guestId: string) => string | null;
  /** Their chair there, counted from 0, or null. */
  seatOf: (guestId: string) => number | null;
  /** Their priority override now (1–4), or null = their role's. */
  priorityOf: (guestId: string) => number | null;
  /** Seat them at a table (null = take them off) — one change in the plan's waiting list. */
  moveTo: (guestId: string, tableId: string | null) => void;
  /** Set their priority — one change in the plan's waiting list. */
  setPriority: (guestId: string, value: number | null) => void;
};

type State = { roster: SeatCardRoster | null; plan: SeatCardPlan | null };

let state: State = { roster: null, plan: null };
const subs = new Set<() => void>();
const emit = () => {
  for (const f of subs) f();
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export function setSeatCardRoster(roster: SeatCardRoster | null) {
  state = { ...state, roster };
  emit();
}

export function setSeatCardPlan(plan: SeatCardPlan | null) {
  state = { ...state, plan };
  emit();
}

const read = () => state;
const none: State = { roster: null, plan: null };

/** What the card can draw about the seat beyond its own read. */
export function useSeatCard(): State {
  return useSyncExternalStore(subscribe, read, () => none);
}

/** The priority choices, in the drawing's words: "1 = nearest the stage". */
export const PRIORITY_CHOICES: ReadonlyArray<{ key: string; label: string }> = [
  { key: '', label: 'By their role' },
  { key: '1', label: 'Priority 1' },
  { key: '2', label: 'Priority 2' },
  { key: '3', label: 'Priority 3' },
  { key: '4', label: 'Priority 4' },
];

export const PRIORITY_ABOUT = '1 = nearest the stage';

export function priorityKey(v: number | null | undefined): string {
  return typeof v === 'number' && v >= 1 && v <= 4 ? String(v) : '';
}

export function priorityOfKey(k: string): number | null {
  return k === '1' || k === '2' || k === '3' || k === '4' ? Number(k) : null;
}
