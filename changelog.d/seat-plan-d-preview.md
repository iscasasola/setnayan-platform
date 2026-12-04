## 2026-11-28 · feat(seats): auto arrange shows a preview first; Take and Fix all save through the same Accept (seat plan D, lane L10)

The owner approved seat plan parts S, C, D and E on 28 Nov ("Seat plan ok to all 4"). This PR builds **D** (corpus `SEAT-PLAN-COMPLETE-2026-11-27.md` § 4.6) on the shipped seat screens, as drawn in `prototypes/seating_later_2026-11-27/` (frames "⋯ › Auto arrange: the same two buttons as today, each opens the preview", "While it works: Ghost rows, the words known at once", "The preview: count, not met, a reason and a lock per table · one Accept"). The engine side (`previewArrange`, `acceptArrange`, `apply_seat_plan`) shipped in #8530 and is unchanged.

- **The ask stays:** "Auto arrange — who moves?" keeps "Only the unseated (N)" (main) and "Seat everyone again". Each now opens the preview and saves nothing. With nobody seated yet, Auto arrange opens the preview straight away.
- **The preview** is the shipped full screen (`RiseScreen`), "Preview" over "Nothing is saved yet". It shows:
  - "X of Y seated";
  - rules broken · wishes not met · guests who get a seat;
  - the Not met list;
  - "Tables that change", each with "+N", who and the solver's own reason;
  - a 🔒 per table, which keeps that table as it is and runs the preview again. Kept tables are listed with a lock to let them change again.
- **While it works:** Ghost rows, with "Arranging N guests…" said at once.
- **When it can't plan:** the rule in plain words, with a one-tap repair ("Add a seat", which runs the preview again; "Add a table", which opens the Add box).
- **On failure:** the preview closes, nothing changes, and the toast says "Couldn't make a plan. Nothing changed." with Try again.
- **Cancel** writes nothing. **Accept** writes the plan through `acceptArrange` (one transaction), with one Undo.
- **One save path:** the card's **Take**, a problem's **Fix** and **Fix all** now save the engine's own plan (`planId`) through the same `acceptArrange`. The editor's old fix-by-fix writes (`seatGroups`, `placeAll`) are gone. Fix all shows only when the engine has a plan for it (`fixAllPlanId`).
- **Changed behaviour:** a run no longer re-tidies booths along the walls. Accept writes seats and new tables only.
- **Guard:** `lib/the-arrange-preview-saves-nothing-until-accept.test.ts` (sabotage seen red: Accept writing through `autoArrange`). `the-seat-check-is-honest` and `seat-plan-api` now hold the new path.
- **Lab:** `/dev/guests-lab?part=screen&gview=seats&seat=list&check=1&arrange=1` (or `slow` for the Ghost, `fail` for the failure toast).

SPEC IMPACT: None. It builds the approved § 4.6 and the controller's 28 Nov contract (Take and Fix all through `acceptArrange`).
