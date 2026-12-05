/**
 * lib/print-seating-pack-words.ts — the seating pack's FOLD ▾ in words (owner 5 Dec 2026, DECISION_LOG "TABLE PRINTS STAND
 * (TENT FOLD)"; drawing `prototypes/table_prints_tent_vip_2026-12-05/` "Fold ▾"). Pure and client-safe — the Prints row's
 * dropdown reads it without the print engine; `lib/print-seating-pack.ts` re-exports it for the layout and the route.
 */
import type { SeatingFold } from '@/lib/print-pieces';

export type { SeatingFold };

/** Fold ▾ — Flat (the pack as it shipped, and what a new event starts on) or Tent. */
export const SEATING_FOLDS = ['flat', 'tent'] as const satisfies readonly SeatingFold[];
export const DEFAULT_SEATING_FOLD: SeatingFold = 'flat';
export function parseSeatingFold(raw: unknown): SeatingFold {
  return raw === 'tent' ? 'tent' : 'flat';
}
/** The dropdown's words (drawing "Fold ▾"): the choice, and its one line. */
export const SEATING_FOLD_WORDS: Record<SeatingFold, { label: string; line: string }> = {
  flat: { label: 'Flat', line: 'Table signs for a holder. Place cards lie flat, eight a page.' },
  tent: { label: 'Tent', line: 'Folds once and stands. The same face on both sides.' },
};
