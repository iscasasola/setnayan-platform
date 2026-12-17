## 2026-12-17 · fix(seat plan): the Grid closes the gaps between tables, each side toward its own wall

Owner, 17 Dec 2026, on the Cale-Ice Grid: *"keep gaps between table on GRID at minimum so it will be easier to view"* —
then, on the options: *"as close as possible but not too much that they cannot visualize the alignment of the tables"*.

- `seatGridRoom` (`lib/seat-plan-engine/seat-grid.ts`): front to back stays exactly as the room; side to side, each row
  of tables now closes up toward its own side — a table on the left half slides left, one on the right half slides
  right — and the leftover space sits in the middle aisle. A table only waits on the tables of its own row, so one
  table standing between two rows no longer holds a whole column of tables apart. Cale-Ice: 51 × 26 cells → 35 × 26,
  empty cells 1,014 → 598; every row still reads in the room's own order.
- The Grid's back button reads **‹ 2D** (`aria-label` "Back to 2D"): it was the bare word "2D" and read as the name of
  the view that was showing (owner: *"it is showing GRID but the menu is showing 2D"*).
- Guard: `the-room-grid-reads-the-one-chair-order.test.ts` test 3 now pins the per-row rule (a left-wall serpentine stays
  left of the rounds beside it; each row keeps its own left-to-right order), with a dated note.

SPEC IMPACT: None.
