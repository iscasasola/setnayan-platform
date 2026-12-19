'use client';

/**
 * guest-add-door.tsx — 🪑 THE GUESTS SEARCH BAR'S ADD, HANDED TO THE SEAT PLAN (owner 17 Dec 2026, seating a live wedding
 * from an open table's chair: *"if the name is gone, it can also add a guest but must have a question, add this, and the
 * details we need for its quick add similar to guests"*).
 *
 * The Guests screen (`guests-screen.tsx`) owns the one quick add the List's search bar runs: its word bar
 * (`AddWordChips` — the preview line, the Side · Plus · Group · Role chips, Add) with the screen's sticky picks, and the
 * one queued write (`queueTypedGuest` → `addSingleGuest`). It hands BOTH here, unchanged, so the seat plan's "Seat a
 * guest" picker (`seating/_components/seat-guest-pick.tsx`) can ask, then add, with the same details — never a second
 * form, never a second write path. Outside Guests (or for a viewer who may not write) there is no door: the picker only
 * finds names, as before.
 */
import { createContext, type ReactNode } from 'react';

export type GuestAddWordBarProps = {
  /** The typed line — the picker's own search text. */
  line: string;
  /** Put a new line in the box (a chip tap took a typed word out of it). */
  setLine: (next: string) => void;
  /** What stopped the last Add, said in the preview's place; null = nothing. */
  needs: string | null;
  /** The confirm: the word bar's own Add button. */
  onAdd: (line: string) => void;
};

export type GuestAddDoor = {
  /** The Guests search bar's word bar for this line, drawn with the screen's sticky picks. */
  WordBar: (p: GuestAddWordBarProps) => ReactNode;
  /** Queue the line through the Guests list's own add; the queue key to watch, or why it was not queued. */
  add: (line: string) => { ok: true; key: string } | { ok: false; error: string };
};

export const GuestAddDoorContext = createContext<GuestAddDoor | null>(null);
