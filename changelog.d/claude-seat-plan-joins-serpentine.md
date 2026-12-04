## 2026-12-03 · feat(seat-plan): joined tables share up to 20 seats evenly, and the serpentine is one table that grows

Seat plan BUILD-PLAN § 4 row 5 (drawing `prototypes/seat_plan_simple_2026-12-02`, DECISION_LOG 2026-12-02 "THE SEAT PLAN IS ONE ROOM IN THREE STEPS", rulings 4–6). The rules live in one place, `lib/seat-plan-engine/sets.ts`, which the server, the editor and the lab all read.

- **Joined sets.**
  - A table, or a set joined end to end, seats up to 20.
  - The set's seats are spread evenly, with the extra seats on the first tables (20 over 3 → 7 · 7 · 6).
  - Adding seats, joining, restoring a chair or seating past 20 is refused with a plain line.
  - A set already over 20 in stored data is kept: it can't grow, and nothing is trimmed (prod read-only count on 3 Dec: 0).
  - Rect tables keep their size and set aside the chairs past their share. A table with fewer chairs than its share gets more.
- **Serpentine.**
  - It is one table to people: one badge, one count, one row in the side list, one tip.
  - It grows a curved piece every 5 seats on one side (every 6 on both sides), at its free end, only where it fits. It drops its empty end piece when seats come off.
  - It comes as a Curve or an S-curve (`Shape of the serpentine ▾`, shown from 2 pieces), and with chairs on One side or Both sides (`Chairs ▾`).
  - Seating more people at a full serpentine grows it.
  - Zoomed out, a serpentine of many pieces keeps its curved band.
- **Chairs on both sides** (owner GO, 3 Dec): a new column `event_tables.serpentine_sides` ('one' | 'both', NOT NULL DEFAULT 'one', CHECK). Migration `20271376533578_serpentine_sides.sql`.
- **One geometry.** `tableGeometry` reads the side for the plan, the print (`seating-pdf.ts`) and the 3D room (`serpentineChairSplit`). One side is now all 5 chairs on the outer arc.
- **No new server action.** The unit write is folded into `updateTableType` (`unit_seats`, `new_pieces`, `serpentine_sides`, `seat_guest_ids`). The cap is folded into `linkTables` and `setTableSeat`.
- **Lab:** `/dev/guests-lab?part=screen&gview=seats&seat=plan&joins=1` (`&serpseats=` · `&bend=s` · `&sides=both`). It is written locally by the engine's own plan through `SeatingStoreContext`.
- **Guard:** `lib/seat-plan-engine/sets.test.ts`. Each guard was seen red once and green again.

SPEC IMPACT: None. This implements BUILD-PLAN § 4 row 5 and § 3 item 4 as ruled (the side is its own column, not `chairs_at_ends`).
