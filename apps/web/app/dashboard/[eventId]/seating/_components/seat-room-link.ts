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
 * Null outside Guests (a room drawn on its own keeps its own Guide me and says View only).
 */
import { createContext } from 'react';

export type SeatRoomLink = {
  guide: { guestId: string; at: number } | null;
};

export const SeatRoomLinkContext = createContext<SeatRoomLink | null>(null);
