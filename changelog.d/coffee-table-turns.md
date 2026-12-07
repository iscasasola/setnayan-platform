## 2026-12-07 · feat(seat plan): a coffee table can be turned

The 6 Dec coffee table (owner: *"allow do add tables, chairs, stand tables, coffee table (for hotels)"*) could only
stand the long way across the room. Its changelog and its DECISION_LOG row both said *"Still open: turning a coffee
table"*. Now it turns.

- A coffee table picked in the Room step has a **Turn** button in its dock, next to "One more". One press turns it a
  quarter, so it stands 0.6 × 1.2 m. A second press turns it back. The dock gives its size as it now stands
  (`0.6 × 1.2 m`).
- Before a turn is kept, it is checked against the tables, the same way a moved piece is. If the turned table would
  cover a table, the turn is refused and the plan names that table. Until now this check skipped a piece that had not
  moved, so a turned piece would have passed unchecked (`floorPieceUnmoved` now compares the turn as well as the
  place).
- A turn never pushes the table through a wall. A coffee table standing with its long edge on the back wall would,
  turned in place, poke 0.3 m out of the room. Instead it slides in just far enough that its turned floor stays inside
  the room it stands in (the hall, or the second room when it stands there), the same way a booth slides inward as it
  grows. A table well inside turns exactly where it stands (`turnFloorPieceInRoom`).
- "One more" beside a turned coffee table adds another turned one.
- The turn is stored on the piece in `event_floor_plan.standing_tables` as `rot: 90`. The save parser and the reader
  both keep it, so it survives a reload. An unturned piece is stored exactly as before. There is no migration: the
  column's only CHECK is "an array of at most 200".
- The engine's `floorPieceOf` returns the size as the piece stands, so everything that reads it follows the turn: the
  2D drawing, the drop check, and the zones Auto arrange keeps clear. The 3D room and the A3 print in #8780 also take
  each piece's size only from `floorPieceOf`, so they draw a turned coffee table turned once #8780 merges. That was
  checked by applying this change on top of #8780's branch (its 3D, guest-walk and A3 tests all pass). Only a coffee
  table turns: a standing table is round, and a chair is square and faces one way in every view.
- Guard: `lib/seat-plan-engine/a-coffee-table-turns.test.ts` covers the turned size, save and reload, a table it would
  cover, a turn against a wall (in the hall and in the Foyer), the dock button, the editor check, "One more", and the
  2D layer. It also fails if any screen sizes a free-standing piece itself (`FLOOR_PIECES` / `STANDING_TABLE_M`)
  instead of through `floorPieceOf`.

SPEC IMPACT: This closes the open item "turning a coffee table" in DECISION_LOG 2026-12-06 "COFFEE TABLE + LOOSE
CHAIR IN THE ROOM STEP". That row is not yet in the corpus's origin/main; adding it is a separate unit (U9), and that
unit should record that the item is now built. No other spec change.
