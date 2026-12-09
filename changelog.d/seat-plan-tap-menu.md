## 2026-12-09 · feat(seat plan): one small menu on what you tap; the tools at the top; Pick a supplier lists booked only

The owner, 8 Dec 2026, with a screenshot of a real plan: *"make it easier to control and navigate the elements in the room … maybe a small menu when tapped and instead of choosing all the available vendors, maybe a button that says pick a vendor."* Built from the approved drawing, PR #8920 (DECISION_LOG 2026-12-09, "SEAT PLAN TAP MENU — DRAWING APPROVED (#8920)"). Stacked on #8924.

- **One small menu on the picked piece** (Guests › Seats › 2D), `SeatTapMenu`:
  - It stands beside the piece, above it or below it, never on it, 8 px inside the floor, and rides with the piece while you pan or pinch.
  - One name line, then at most three actions, then More (⋯). Which actions show is one table by step and kind: `tapMenuFor` in `lib/seat-plan-tap-menu.ts`.
  - Seats, Size, Slide, Width and Height turn the card into one line of numbers, with a back arrow.
  - More opens the house `Sheet`. Every control of the old table bar and part bar has a home there.
  - No dim behind it (decision 1). It fades while the piece is dragged and comes back where it lands.
  - Off screen, it becomes a chip on that edge naming the piece; a tap brings the piece back.
  - It replaces the table bar and the part bar over the thumb row, and the part bar beside the plan. Same handlers, same saves.
- **The tools are at the top** (owner's ruling 1). On 2D the same `ThumbRow` (Find, Fit, −, +, Add) stands under the three steps. Nothing is pinned over the floor. The legend drops from the floor's top.
- **People:** a tap on a table picks it and brings it close. Its People button lists who sits there over the plan (`SeatPeoplePanel` in a `Sheet`), with "See in the list" for the full card (decision 2). The To-seat tray no longer lies on the floor; "People to seat" is under Add.
- **Pick a supplier** (decision 4): booked suppliers only, each saying where it stands ("At Booth 2 · moves here"), then Front desk and Custom booth. A supplier picked here leaves the booth that showed them. "What it offers" moved to the booth's More.
- **A custom booth prints its own name** on the plan and the A3 print (decision 3): `boothPresenceLabel`. A custom booth's name is set in its More.
- **Find follows the step** (decision 6): room parts first in Room, tables first in Tables, guests in People. Enter steps through them ("1 of 3").
- **Mini map** (decision 5): bottom left, only while part of the room is off screen. Tap or drag in it to go there.
- `VenuePartsDock` takes `show`, so a menu draws one slice of a part's controls.
- Guards: `the-tap-menu-stands-on-the-plan.test.ts`, `lib/seat-plan-tap-menu.test.ts`; the guards that held the old bars now hold the menu.

Not built here (said plainly): a chair tap in People (Move, Unseat, Pick a guest) and the one-save seat swap; computer keys (arrows, R, Delete, Tab, `/`); the rail footer fix; "1 of 2" on the name line for stacked pieces (a second tap still picks the one under, from #8924); a wrong-step tap still answers with "Go to Room" in a toast, not a menu. The 3D booth sign still shows SETNAYAN for a custom booth.

SPEC IMPACT: None. The decisions are already in the corpus (DECISION_LOG 2026-12-09, #8920); this builds them. The follow-ups above are listed in the hand-over.
