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

SPEC IMPACT: None — reverses one 2026-06-13 drag rule on the owner's word; `clampBoothToPerimeter` itself and its
tests are untouched.
