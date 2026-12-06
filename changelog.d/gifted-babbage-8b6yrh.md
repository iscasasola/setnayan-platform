## 2026-12-05 · fix(seat plan): Auto arrange fills a big hall

`solveAutoLayout` (`lib/seating.ts`) left large rooms half empty. With 25 round tens in a 54 × 18 m hall at the 0.6 m walkway it placed 19, in rows of 9. The other six went to the editor's `nearestFree` fallback, which could park a table half over a wall.

- **Cause 1: float error at the walkway.** Each slot sat exactly one walkway from the next table. Float error (~1e-14 px) made the oracle's `dist < sum` read "tight". So the second table in every row was nudged half a table outward, and the rest of the row moved out after it. A slot now sits 1 mm past the walkway.
- **Cause 2: a percent band for table centres.** A sized room kept table centres between 8 % and 92 %. In a 54 m hall that wasted 8.6 m, and in a shallow room a table's chairs could reach past the wall. Now a table's edge (chairs included) keeps one walkway from every wall. The row slides along when the stage is off centre, so its edges stay inside. The free board keeps its 8–92 % band.
- **Cause 3: tables that missed a row were dropped.** A table with no slot in its row now waits for the next row. Only tables still waiting when the rows reach the far wall go to the Unplaced tray.
- **Result:** the 54 × 18 m case places all 25 (rows of 14 and 11), and 60 tables fill four rows. Every placement passes `checkPlacement` and clears the walls.
- **New test:** "a 54 × 18 m hall takes all 25 round tens" in `lib/seating-oracle.test.ts`. It fails on the old solver.
- **Not changed:** the percent row constants in `lib/seat-plan-engine/geometry.ts` (`ROW_GAP_PCT`, `SLOT_GAP_PCT`, `TABLE_BAND_PCT`). They feed `computeAutoLayout` and Line up, not this solver's sized-room path.

SPEC IMPACT: None. Auto arrange keeps its rules (stage-out rows, centre-out, every slot verified) and now uses more of the room.
