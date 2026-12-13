/**
 * ↕ THE TAB UNDER A PANEL KEEPS ITS PLACE (owner, 8 Dec 2026: "fix the scroll fault"; fix brief
 * `fix-brief-panel-scroll-2026-12-08.md`). Pure, so `lib/a-panel-keeps-the-tabs-place.test.ts` drives it without a browser.
 *
 * Measured on #8843's preview: Shop scrolled to 240, a press on the Badges tile, and the tab stood at 196 BEFORE the
 * address was written (Next's layout router `handlePotentialScroll` → `scrollIntoView` on the page column). The frame
 * looked the press up by the address (`location.pathname + search`), which was not written yet, found nothing, and the
 * lock saved 196: ✕ landed 44 px short. Portfolio → All albums (a rise) went 65 → 0 and stayed.
 *
 *   · The place is noted at the POINTER-DOWN of the press (before anything in the press can move it) and taken by the
 *     frame that the press opens — by how recent it is, never by the address, which may not be written yet.
 *   · A press made while a pop-up holds the page (a link inside an open panel) notes nothing: the page is pinned, its
 *     scroll reads 0, and the place the lock saved is the true one.
 *   · Until the lock is on, the frame puts the place back whenever it moves; once on, the lock is handed it.
 *   · A frame that has left opens again only for an address that still names a panel — never for the tab's own address
 *     on the way out (the trace showed the closed sheet locking the page again for ~600 ms after ✕).
 */

/** A press older than this did not open the frame now mounting. */
export const PRESS_FRESH_MS = 4_000;
/** A pointer-down older than this is not the start of the click being read. */
const DOWN_FRESH_MS = 2_000;
/** How long the frame guards the place before the lock is on (the lock comes on in the next commits). */
export const GUARD_MS = 2_000;

type Place = { y: number; at: number; taken: boolean };
let down: { y: number; at: number } | null = null;
let press: Place | null = null;

/** A pointer went down somewhere: where the page stood, before the press could move it. */
export function notePointerDown(y: number, at: number, locked: boolean): void {
  down = locked ? null : { y, at };
}

/** A press opened a panel. `y` is where the page stands now; the pointer-down's place wins when it is this press's. */
export function notePress(y: number, at: number, locked: boolean): void {
  if (locked) {
    press = null;
    return;
  }
  const start = down && at - down.at <= DOWN_FRESH_MS ? down.y : y;
  down = null;
  press = { y: start, at, taken: false };
}

/** The place the frame mounting now is to keep, once: the latest fresh press, or null (a hard load, a refresh). */
export function takePressPlace(at: number): number | null {
  if (!press || press.taken || at - press.at > PRESS_FRESH_MS) return null;
  press.taken = true;
  return press.y;
}

/** Whether a frame that has started to leave opens again for this address (a fresh frame), or lets go. */
export function opensAgain(frame: { query?: string; ownPath: string }, address: { pathname: string; search: string }): boolean {
  if (frame.query) return new URLSearchParams(address.search).has(frame.query);
  return address.pathname === frame.ownPath;
}

/** Test seam: forget every press. */
export function resetPanelPlace(): void {
  down = null;
  press = null;
}
