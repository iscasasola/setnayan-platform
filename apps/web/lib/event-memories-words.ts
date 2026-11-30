/**
 * event-memories-words.ts — the count an event’s Memories says about itself (owner 2026-10-23, the approved
 * `prototypes/event_bar_memories_tab_2026-10-23.html` frame 3 / `papic_controller_one_page_2026-10-23.html`
 * `galleryCard`): the count at the top ("1,284 photos"). Where the cameras are is NOT said here any more (N5, walkthrough 29 Nov): it was a
 * second reader of the window that told the page "cameras open now" under the Papic block's gate line "cameras open Sat
 * 12 Dec" — the ONE camera line is `papicGuestCamerasLines` (lib/papic-guest-cameras-line.ts). Pure —
 * `event-memories-words.test.ts`.
 */
import { formatCount } from '@/lib/format-number';

export function memoriesCountWords(n: number): string {
  return `${formatCount(n)} ${n === 1 ? 'photo' : 'photos'}`;
}

/**
 * 🔑 A REFUSED READ IS NEVER AN EMPTY GALLERY. The photo read answers a refusal with `[]`, so an empty page only
 * means "nothing yet" when the count beside it read 0. No count (null), or a count above zero over an empty list,
 * is "couldn't load".
 */
export function memoriesUnreadable(shown: number, total: number | null): boolean {
  return shown === 0 && (total === null || total > 0);
}
