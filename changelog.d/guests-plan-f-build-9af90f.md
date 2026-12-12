## 2026-12-12 · feat(guests): F, Guests | Plan, the Plan opens to look

Builds option F of the Guests redesign as drawn (owner 12 Dec 2026, "Approve F", then "Can you place Guests icon and
Plan icon"; drawing PR #9007, `build-sessions/guests-headline-one-card-2026-12-12/`; specs DECISION_LOG ba3bb32).
Extends the shipped Guests screen and seat plan; nothing is redrawn.

- **Row 1 is one switch, `Guests 34 | Plan`.** Two equal halves: lucide `Users` with the headline's count, and a new
  `BlueprintIcon` (`components/blueprint-icon.tsx`, the drawing's floor-plan paths on lucide's grid) with "Plan". The
  address stays `gview=seats`. `GUESTS_TOPS` is `guests · plan`. ⚙ stands alone and holds settings only.
- **March left ⚙.** `OpenMarchContext`, `openMarch`, the "Plan the day" ⚙ row and `GUESTS_SHEET_NO_MARCH` are gone; the
  Guests ⚙ line is "How guests get in, replies." for every event. March is now a "Show as" at the top of Show & sort
  (`Show as: List · Map · March`, `GUESTS_SHOW_AS`), and while it is shown a "Shown as March ✕" chip over the same
  headline goes back to the List.
- **☑ Select and Show & sort** sit at the thumb on Guests (left and right), so row 1 is the switch and ⚙ only.
- **The Plan opens in view** (nothing moves): row 2 is a status line and Edit; the tools row has no ＋; on the plan a
  2D | 3D toggle (top left) and "N not seated ›" (top right, opens Guests narrowed to No seat yet, counted by the same
  `noseat` rule so the number matches the list). A table tap opens the shipped open table in a sheet. View takes no
  lock, on open or on a touch. **Edit** is Room | Tables (`SEAT_EDIT_STOPS`), the changes chip and the shipped Done
  (no Undo), which saves, releases and returns to view.
- **Old links map as the Notes list them** (`planLanding`, `guestsLandingView`): plain `gview=seats` opens view, or
  Edit on the first step not done; `seat=room|tables` open Edit there; `seat=3d` 3D; `seat=map` 2D; `seat=list` Guests;
  `march`/`walk` Guests shown as March. `/seating`, `/plan3d`, `/studio/indoor-blueprint` and the Maker's
  `item=seating` forward through `guestsViewHref` as before.
- Guards: new `guests/the-top-row-is-guests-and-plan.test.ts` (switch, ⚙, Show as, the March chip) and
  `lib/the-plan-opens-to-look.test.ts` (the link map, view moves nothing, Edit and Done, the not-seated door);
  the old switch and ⚙-March guards re-aimed to F's words.
- **Gaps closed before hand-over (controller, 12 Dec):**
  - "N not seated ›" reads the words, then ›.
  - In view no spoken name says "drag to move": a table is "Open Table N, n of m seated".
  - "Shown as Map ✕" is the March chip's twin, under row 1.
  - **＋ Seat a guest** (drawing frame 7) works on an empty chair in the open table. From view the pick starts Edit with the same lock and lands as a waiting change, so the chip and Done appear.
- Merged main after #9006 (the Guests settings redesign): its sheet stays, without its March group. The one Guests ⚙ line is "Guest list, replies.". `port-control-baseline.json` is regenerated at the controller's word.

SPEC IMPACT: None. The decision row (DECISION_LOG ba3bb32) and the drawing (PR #9007) already record F; this builds it.
