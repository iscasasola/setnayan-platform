## 2026-12-06 · fix(seat plan): a room part drags anywhere, not only along the walls

Owner, 6 Dec 2026, on the Cale-Ice plan: *"the room elements should drag anywhere, not just walls"*.

- In a sized hall, a dragged booth (supplier spot / room part) snapped on every frame to the wall band
  (`clampBoothToPerimeter`, owner 2026-06-13), so a quartet, a mobile bar or a cake table placed mid-hall jumped
  back to a wall the moment it was touched. The drag now drops it where it is let go.
- The drag clamp also stopped at the hall (2–98 %), so a part in a second room docked OUTSIDE the hall (a foyer
  below it) was pulled into the hall when dragged. Booths now clamp to the hall plus the second room's box; the
  saved `zone` (reception / cocktail) already follows the position.
- Unchanged: a NEW part still starts on a wall (`addBooth`), Auto arrange still re-anchors booths, and a part
  still may not be dropped over a table (`partCoversTable`, refused with its reason).
- The booth's label reads "tap to edit, drag to move" (was "drag along the walls").

Same PR, the owner's next three lines on the same plan:

- *"tables are for tables only, room will be the other elements"* — the "Supplier spots · N" list (Buffet, Live
  Cooking, Widescreen… "No supplier here yet") now shows in the Room step only; in Tables it read as things to add
  there. The parts stay drawn on the floor so tables are placed around them.
- *"when on tables, room elements look lighter (transparent). then when on room, elements look normal but tables look
  lighter"* · *"on people only have the tables that accept people be visible and the rest transparent"* — each step
  draws its own things at full strength and the rest at 35 %: Room = the parts (tables light), Tables = the tables
  (parts light), People = only tables with a free seat (a serpentine counts all its pieces; full tables and the parts
  light). The editor's parts carry `data-room-part`, the six venue parts already carry `data-venue-part`; one class on
  the world layer fades them all. Look only — what each step can press is unchanged.

SPEC IMPACT: None — reverses one 2026-06-13 drag rule on the owner's word; `clampBoothToPerimeter` itself and its
tests are untouched.
