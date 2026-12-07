## 2026-12-07 · fix(seat plan): a picked part keeps its bar on a phone, a broken serpentine turns and can be joined up, and a new tunnel never stands on another

Three faults found in the review of the 6 Dec seat-plan PRs (#8827, #8831, #8828, #8829). All of them are in the
couple's editor (`seating-editor.tsx`).

- **A picked part on a phone (#8827, #8831).** Owner, 6 Dec: *"look at the inconsistent toolbar of the item selected"*
  and *"when foyer is picked, it should be editable on that area"*. In Guests › Seats › 2D, a picked part (the stage,
  a booth, a sign, the dance floor, a door…) puts its controls in the thumb row's part bar. On a phone the pick also
  opened the people sheet. That sheet covers the whole screen and blocks everything behind it, so the bar could not be
  used. Closing the sheet cleared the pick, so on a phone a part could not be resized, reshaped or removed. A picked
  foyer had the same problem: its parts were hidden under the sheet, and closing the sheet closed the foyer.
  - In 2D a pick no longer opens the people sheet. Tables already worked this way.
  - If someone else is editing the plan, a picked part now shows Edit (or Take over) and Done in the part bar too. Before,
    this only appeared inside the sheet.
- **A broken serpentine (#8828).** Owner, 6 Dec, on Cale-Ice Table 1: *"they do not link properly"* · *"why does it
  intersect with itself?"*.
  - #8828 refused any turn that left a serpentine in pieces. Turning a set moves every piece by the same angle, so a
    connected serpentine always stays connected. The check therefore only ever fired on a serpentine that was already
    broken. It refused every turn of it, blamed the turn, and moved it back to its saved place, which also threw away an
    unsaved drag. Now a turn is refused only if the serpentine was connected before and broken after. A refused turn
    goes back to where the set was before the gesture, not to its last save.
  - **What can break a serpentine:** piece angles that got one step (15°) ahead of the piece positions, followed by a turn
    of the set. That gives exactly the pattern Table 1 was saved with (positions turned 195°, angles 210°). A failed save
    left the screen in that state: the refresh put the positions back where they were saved, but the turned angles
    stayed. A save of the set was also two requests per piece, so a failure part-way could save a piece's new angle at
    its old position. The test reproduces the pattern on the production fixture. Production logs do not show which failed
    save it was.
  - Fixes for that cause:
    - A set is saved in one write that stores each table's position and angle together (`commitWeld`, an existing
      action).
    - A failed save puts back both the positions and the angles.
    - A table nobody moved is drawn at its saved angle as well as its saved position.
    - Outside a hall, one table turned to fit is also saved in that one write, not as an angle and then a position.
      (In a hall the store has no such write, so it keeps the two calls.) The rows of a set are still updated one at a
      time, not as one transaction, so a failure part-way can still leave the first rows turned; a reload shows it and
      Join them mends it.
  - When a selected serpentine is in pieces, its row now says "Its pieces don't meet end to end." with a **Join them**
    button. Join them makes the smallest change that reconnects it: first it tries turning every piece by the same step
    in place (this reconnects Table 1 at −15°). If that does not work, it lines the other pieces up again from the first
    piece. It runs the same fit check as a reshape, saves in one write, and has Undo. If that save fails, every piece
    goes back to where it was drawn, its angle as well as its position, so a later Save cannot write the positions
    without the angles. New engine file `lib/seat-plan-engine/serpentine-mend.ts`.
- **Two tunnels (#8829).** Owner, 6 Dec: *"if there are no doors add a tunnel on an open space"*. When there was no free
  Main door, Add › Tunnel only checked tables when looking for clear floor. On a 42.93 × 14.7 m hall it put the new
  tunnel 0.98 m over the existing one. Now the floor in front of a tunnel counts as taken for any other tunnel. Add ›
  Tunnel and a door's "Add tunnel" shorten the new tunnel or try the next spot. The dock refuses a change that would make
  two tunnels overlap. A door dragged along its wall stops at the next tunnel, the way it already stops at the next
  door. New engine file `lib/seat-plan-engine/tunnels-stand-apart.ts`. Tunnels that already overlap in an older plan
  are left as they are.
  - If a door's own "Add tunnel" is refused only because a neighbouring tunnel is in the way, the plan now says so
    ("That would put one tunnel on another. Move its door along the wall first.") instead of telling the couple to
    clear floor that has no tables on it.
  - **Not covered yet:** resizing the hall (the wall grip or a typed Room size) moves every door, because a door's place
    is a percent of its wall, so shrinking the hall can bring two tunnels together. That is the same older problem as
    doors on a resize, and is left for its own change.
- **No new server action, no migration.** Guards:
  - `a-picked-part-keeps-its-bar-on-a-phone.test.ts`
  - `lib/seat-plan-engine/a-broken-serpentine-is-mended.test.ts`
  - `lib/seat-plan-engine/two-tunnels-stand-apart.test.ts`

  Four existing guards were updated to the new code (the effect's `!roomOnly`, the set write's "before" argument, the
  new break rule). Each new guard failed when its fix was undone, then passed again once the fix was restored.
- **Not done here:** Cale-Ice Table 1's production rows were not re-read or repaired. Repairing them writes to
  production and needs the owner's go-ahead (O9). Once this ships, he can repair it himself with Join them.

SPEC IMPACT: None. These fixes make the editor do what the 6 Dec rulings already say. No decision changes.
