## 2026-12-15 · fix(seat plan): a serpentine's chairs flow evenly along the whole curve, both sides

The owner asked about serpentines 1A and 1B (four curved pieces snapped into one S, 20 chairs, both sides): *"why seats did not adjust?"*

- **Cause:** each piece placed its chairs on its own arcs only: four outside, one in the inside pocket. Along each side of an S that gave groups of four, then one chair, then four. When the pieces hold different counts, the curve looked uneven. 1A's pieces hold 4 · 5 · 5 · 6, so one end spread three chairs wide and the other end packed five.
- **Fix:** `serpentineUnitSeats` (`lib/seat-plan-engine/serpentine-seats.ts`) treats each side of a joined serpentine as one line at the chairs' distance from the band, end to end across every joint. It spaces that side's chairs evenly along the line, in walking order, each one facing the band where it stands.
  - One-side serpentines keep their chairs on the outer arcs.
  - A removed chair keeps its slot.
  - Pieces that don't meet end to end keep their own chairs.
- **Where:** the seat plan editor / Guests › Plan, the A3 print and the blank seating sheet all read it.
- **What doesn't change:** stored data and seat numbers. A chair is still (piece, `seat_number`), numbered by `unitChairs`, and every guest keeps their chair. Spots are worked out where the pieces stand when the plan is drawn, so saved plans show the new layout as soon as they open. There is no migration.
- **Not in this change:** the 3D room still lays each piece's chairs on their own (`lib/seating-3d.ts` `serpentineChairs`).
- **Guard:** `lib/seat-plan-engine/a-serpentine-seats-hug-the-curve.test.ts`.

SPEC IMPACT: None. The chair split per piece is unchanged (DECISION_LOG 2 Dec 2026 ruling 5). Only where a joined serpentine's chairs are drawn changes.
