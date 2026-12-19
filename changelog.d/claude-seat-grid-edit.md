## 2026-12-15 · fix(seat plan): the room grid opens from Edit, pinches on a phone, and Fit keeps names whole

Follow-up to #9122 (Event Dashboard › Guests › Plan › **Grid**). Four gaps left by that PR.

- **Edit › Grid.** The 2D | 3D | Grid toggle shows only in view, so there was no way into the grid while editing. The edit row is now Room · Tables · **Grid** (`seat-plan-steps.tsx`). Grid opens on the Tables step; Room or Tables puts it away; the grid's own "2D" button still closes it. The edit lock is untouched (`use-seating-lock.ts`): opening the grid asks for nothing, and every change there is still `planSeatAct`.
- **Pinch to zoom.** Two fingers zoom the room, and the point under them stays under them (`gridPinch`). One finger pans (the scroller's own scroll; `touch-action: pan-x pan-y`, so the page never zooms). A second finger puts a held name down before it lifts (`useNameDrag` › `cancel`); a name already lifted is never pinched; the fingers leaving are not a tap.
- **Fit on a computer.** Fit, and the size the grid opens at, never go under the size a whole name fits (`GRID_ZOOM_READABLE`, 0.7): the room's width if that fits, else that size, with scroll for the rest (`gridFitZoom`). Before, a wide screen opened at 0.62 and Fit went lower, both with names cut to "Maria S.". A phone's Fit is still the whole room, small.
- **The table sheet's drag, walked again.** Its hook gained options in #9122. Move, swap (with its ask), the swipe that scrolls and the edge scroll all work at 390 × 844 touch and 1440 × 900 mouse. Nothing to fix.
- **Unchanged:** 2D, 3D, the table sheet, the lock, server actions. No migration.
- **Guard:** `lib/the-room-grid-opens-from-edit.test.ts` (fails on main, passes here).
- **Not verified here:** a real iPhone (Safari's own two-finger handling); a trackpad pinch is not built.

SPEC IMPACT: The seat plan's edit row gains a third choice, Grid. No data model change.
