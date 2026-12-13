## 2026-12-10 · fix(seat plan): hold a piece to lift it, and the first tap picks what it touched

The owner, moving his real wedding's plan on his phone: *"I have a hard time moving an element. long press to lift the element?"*, *"some inconsistency when tapping an element"*, *"we want it light and responsive. keep it as simple as possible."*

- **Hold to lift.** On a phone an unpicked table or room part took two presses to move: a tap to pick it, then a drag. Held still for the house's one hold (`LIFT_HOLD_MS`, 350 ms) it is now picked and lifted in the same press. A finger that travels first is still a pan, a second finger a pinch, a quick lift a tap. It lifts only where the piece's own press would drag it once picked (2D, editing, its step or an open foyer, nothing waiting for a table). Nothing new is drawn: the lift is the drag a picked piece already had.
- **One drag start.** Every drag, pressed or held, now starts in `beginDrag` (`seating-editor.tsx`); the five press handlers no longer carry their own copy.
- **The first tap picks.** The tap that starts editing used to only ask for the lock, so the piece stayed unpicked and needed a second tap. While the lock is on its way the tap picks it at once, as the People step's tap already did. A lock a peer holds still picks nothing.
- **Measured** in the dev lab (Guests › Seats › 2D, Tables step, 25 tables, 390 px touch): held 450 ms then moved, the table moved 81 × 40 px against its neighbour; pressed 30 ms then moved, 0 × 0 (a pan). On `origin/main` the 450 ms hold panned.
- **Guard:** `apps/web/app/dashboard/[eventId]/seating/_components/a-held-piece-lifts.test.ts`.

SPEC IMPACT: None. A gesture on the shipped drag; no new look, word or screen.
