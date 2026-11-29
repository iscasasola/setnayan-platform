## 2026-11-29 · fix(seats): auto arrange never moves the couple; the guest card names only booked suppliers; the wall grips sit on the walls; the seat counts never paint a number they are not (walkthroughs 27 Nov item 12, 29 Nov N2 · N10)

Guests › Seats, four faults from the controller's walkthroughs.

- **N2 · Auto arrange never moves the couple.** "Seat everyone again" read "33 of 33 seated" while 35 sat, and its diff carried "Sweetheart Table −2": Accept would have taken the couple off their own table.
  - Every unlocked seat came off, the couple's too, and the seater never fills a sweetheart table nor seats the couple.
  - `arrangeKeeps` (`lib/seat-plan-scope.ts`) now keeps a locked table, the sweetheart table and the couple wherever they sit, like a locked seat: on the preview, on Accept (its plan is the preview's), on the older direct path and on Lock and fill.
  - The preview counts everyone the plan seats, the couple included (35 of 35).
- **N10 · the guest card's seat map names only booked suppliers.** It named two suppliers the couple was still considering, and Alon Films (booked, no booth) was nowhere.
  - `fetchBooths` attaches a booth's supplier only when `isBookedStatus` says they are booked. That one reader serves the editor, the guest's own seat page, the 3D venue and the export.
  - The card lists every booked supplier by name (the booth picker's booked read), a booked supplier with no booth too. A refused read says so.
  - `vendors.ts` takes its booked set from `lib/booked-status.ts` instead of typing its own.
- **Lab:** `&couple=1` (with `&check=1&arrange=1`) adds a Sweetheart Table with the couple and runs the REAL preview builder on the sample.

- **The wall grips sit on the walls.** "Drag to change the room length" painted a 40 × 44 grey block over the "Has room" legend.
  - It was drawn at the canvas edge (screen space), while the room's wall lives in the world layer, which pans and zooms. So the grip sat wherever the canvas ended, not on the wall.
  - The house touch floor (`button { min-height: 44px }`) had stretched its 10 px bar into a 44 px block.
- **What changed:** all three grips (width, length, corner) now live in the world layer, centred on their wall.
  - The button paints nothing; a thin bar (or the corner square) inside it marks the wall.
  - Each grip is scaled back by the zoom the layer now publishes (`--seat-zoom`), so it stays a 44 px press at any zoom.
  - A grip drag reads the finger at the current zoom, so the wall follows the finger.
- **The seat counts land at once.** The pinned "35 seated · 0 · 9 tables" first painted "6 · 0 · 2". Those were frames of the house count-up (`<Count>`, 0 → value on load) and read as wrong facts.
  - `Count` gains `atOnceOnLoad`: the true value on load, while a later real change still moves.
  - The three seat doors use it. No other count changes.
- **Guards:** `lib/auto-arrange-never-moves-the-couple.test.ts` and `lib/the-seat-map-names-only-booked-suppliers.test.ts` (each red on main's code); `lib/the-wall-grips-sit-on-the-walls.test.ts` and `lib/the-seat-counts-never-paint-a-number-they-are-not.test.ts`, each seen red on a sabotage (a painted grip box; a door without the option).

SPEC IMPACT: None.
