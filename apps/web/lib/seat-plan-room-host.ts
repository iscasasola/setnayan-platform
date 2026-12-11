'use client';

/**
 * 🪑 ONE OPEN TABLE, ONE LIVE 3D ROOM (seat plan part 2b — owner, 11 Dec 2026, verbatim: *"we must not allow multiple
 * rows expanded. Just keep 1 so it will not be graphic intensive."*; controller ruling the same day: one live canvas beats
 * the old keep-alive, and coming back to 3D shows the plan's poster at once while the room loads behind it).
 *
 *   · `toggleOpenTable` — the ONE open table: opening another closes the first (there is one key, never a set).
 *   · `roomHost` — where the seat plan's ONE room is drawn: the 3D step, the open table's small picture, or nowhere.
 *     There is one answer, so there is never a second canvas; nowhere = the room is unmounted and its WebGL freed.
 *   · the guest card's map — while it is open the small picture closes (on a phone the open table itself closes, through
 *     `lib/one-open.ts`; on a computer the table stays open and only its 3D picture waits).
 *
 * 🔒 lib/one-open-table-one-3d.test.ts
 */
import { useEffect, useSyncExternalStore } from 'react';

/** ▾ on a table: open it, or close it if it is the open one. There is only ever one. */
export function toggleOpenTable(open: string | null, key: string): string | null {
  return open === key ? null : key;
}

/** 🖥 The People step's two columns (drawing `desktop-light`): the list needs 21 rem, the tables 32.5 rem, with the gap
 *  and the edges between them. Below that the phone's form (the list, the dark bar, the picker). Width of the step's own
 *  cell, so a tablet keeps the columns while they fit. */
export const PEOPLE_LIST_MIN_PX = 336;
export const PEOPLE_TABLES_MIN_PX = 520;
export function peopleTwoColumns(cellWidth: number): boolean {
  return cellWidth >= PEOPLE_LIST_MIN_PX + PEOPLE_TABLES_MIN_PX + 16 + 32;
}

export type RoomHost = 'step' | 'thumb' | null;

/** Where the room is drawn. One answer — so one canvas at most. */
export function roomHost(s: {
  /** The 3D step is the view (or still fading out of it). */
  in3d: boolean;
  /** The table whose small 3D picture is on screen (null = none). */
  openTable: string | null;
  /** The guest card's map is open. */
  cardMapOpen: boolean;
}): RoomHost {
  if (s.in3d) return 'step';
  if (s.cardMapOpen) return null;
  return s.openTable ? 'thumb' : null;
}

/* The guest card's map, open or not — the card lives on the Guests screen, the room in the seat plan; this one count is
   how the plan hears it (no prop chain through the Guests screen). */
let cardMaps = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** The guest card's map says it is on screen while `open`. */
export function useCardMapShown(open: boolean): void {
  useEffect(() => {
    if (!open) return;
    cardMaps += 1;
    emit();
    return () => {
      cardMaps -= 1;
      emit();
    };
  }, [open]);
}

/** Is a guest card's map on screen? */
export function useCardMapOpen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => cardMaps > 0,
    () => false,
  );
}
