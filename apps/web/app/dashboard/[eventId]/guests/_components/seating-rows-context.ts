'use client';

/**
 * seating-rows-context.ts — SEATING HAPPENS IN THE GUESTS LIST (owner 10 Dec 2026, DECISION_LOG "SEATING HAPPENS IN THE
 * GUESTS LIST"; spec PR #8979 · seat plan part 2a).
 *
 * The seat plan (`seating-editor.tsx`) holds the ONE seating state — the tables, who sits where, the changes waiting for
 * Done. On its People step it draws the Guests screen's own list (`lens.peopleList`) inside this context, so every Guests
 * row (`guest-row-line.tsx`) reads the plan's live table and seats with the plan's own write. Outside seating there is no
 * provider: the row reads the saved table and opens the guest's card, as it always did.
 *
 * Its own small file, with no stylesheet: the seat plan is a lazy piece and must not pull the row's CSS module in.
 */
import { createContext, useContext } from 'react';

export type SeatingRows = {
  /** Seating is on (the bar is up). Off (✕ pressed, or no tables yet): rows open the card, tags read the live seats. */
  on: boolean;
  /** The table this guest sits at NOW (the plan's live state, changes waiting for Done included), or null. */
  tableOf: (guestId: string) => string | null;
  /** May this row be seated (a guest the plan offers a seat to: counted, not declined)? */
  canSeat: (guestId: string) => boolean;
  /** A tap on the row: seat them (with their +1s) at the bar's table — the plan's own drop, it asks only when they don't fit. */
  seat: (guestId: string) => void;
  /** A tap on the row's table tag while seating: the bar moves to that table. */
  showTableOf: (guestId: string) => void;
  /** The bar's table, for the row's ＋ label ("Seat Ana at Table 5"). */
  barTable: string | null;
};

export const SeatingRowsContext = createContext<SeatingRows | null>(null);

export function useSeatingRows(): SeatingRows | null {
  return useContext(SeatingRowsContext);
}
