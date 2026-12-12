'use client';

/**
 * seat-room-link.ts — WHAT THE SEAT PLAN HANDS ITS 3D ROOM (owner 2026-11-20, "Yes, your picks"; drawing § 6).
 *
 * In Guests › Seats the 3D room is drawn INSIDE the seat plan (`seating-editor.tsx` keeps the 2D plan mounted under it),
 * and the room itself takes no lock and writes nothing (`room-is-view-only.test.ts`). One thing it shows belongs to the
 * plan, so the plan hands it down here — never a second lock, never a second search:
 *
 *   · (`lock` left on 10 Dec 2026: 3D is for looking, so the room no longer says who is editing nor offers Take over.)
 *   · `guide` — the thumb row's search, Entered on 3D: the room walks that guest to their seat (the room's own Guide me).
 *     `at` counts the asks, so the same name searched twice walks twice.
 *
 *   · `view` (seat plan part 2b, spec PR #8979, "3D from the table: look around, don't travel") — the room from above,
 *     or from one table: a still eye at a seated guest's height that the person turns, never walks (`tableEyeView`).
 *     `preview` is the open table's small picture: no tools, a plain tap opens the 3D step (`onPreviewTap`), a drag
 *     turns it. `onView` is the step's own switch, "See from Table 5" · "The whole room".
 *
 * Null outside Guests (a room drawn on its own keeps its own Guide me and says View only).
 */
import { createContext } from 'react';

export type SeatRoomView = { kind: 'above' } | { kind: 'table'; tableId: string; label: string; preview: boolean };

export type SeatRoomLink = {
  guide: { guestId: string; at: number } | null;
  view?: SeatRoomView;
  /** The step's switch: from above ↔ from the table the plan names (`label` is what the button says). */
  onView?: { label: string; toggle: () => void } | null;
  /** A plain tap on the open table's small 3D picture — the 3D step, at that table. */
  onPreviewTap?: (() => void) | null;
};

export const SeatRoomLinkContext = createContext<SeatRoomLink | null>(null);
