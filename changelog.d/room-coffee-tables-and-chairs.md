## 2026-12-06 · feat(seat plan): the Room step adds a coffee table and a loose chair

Owner, 6 Dec 2026 (relayed): *"allow do add tables, chairs, stand tables, coffee table (for hotels)"* — asked where,
the owner picked **the couple's seat plan**. Tables (the Tables step) and standing tables (the Room step) already
existed; the coffee table and the loose chair did not.

- Both are the SAME free-standing part as a standing table, another kind (`FloorPieceKind` = standing · coffee ·
  chair, `FLOOR_PIECES`, `floorPieceOf` in `lib/seat-plan-engine/venue-parts.ts`), stored in the same
  `event_floor_plan.standing_tables` list with a `kind` — no migration, no new column. A piece with no kind is a
  standing table, so every plan saved before reads exactly as it did and a standing table is still stored as
  `{ id, x, y }`.
- Coffee table 1.2 × 0.6 m (rectangle), chair 0.5 m (a small square, its back drawn thicker). Like a standing table
  they are never a seat, never auto-seated, and floor that a table keeps the 0.6 m walkway from (Auto arrange and the
  drop check read the same obstacles, at each piece's own size and shape).
- The Room step's ＋ menu gains "Coffee table" and "Chair"; the dock names the piece and its size; "One more" adds
  the same kind beside it; removing says what was removed.
- Not yet: turning a coffee table (it stands the long way across), and the 3D / guest map / print drawing of the two
  new kinds — those render the six venue parts through #8780 and draw any piece as a standing table until then.

SPEC IMPACT: corpus DECISION_LOG row to add — "Room step: coffee table + loose chair as kinds of the standing-table
part (owner 6 Dec 2026, couple's seat plan)".
