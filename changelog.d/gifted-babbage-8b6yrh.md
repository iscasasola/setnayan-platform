## 2026-12-07 · fix(seat plan): one table that cannot fit no longer stops Auto arrange

The waiting added below (5 Dec) had a hole. A table that misses its row goes back to the front of the queue, and every row starts with the table at the front. So a table that could never fit came back to the front each time, took each row by itself, and failed again. No table behind it was ever tried.

- **What the couple saw:** an 8 m wide hall with three linked long tables not yet placed on the floor. Laid end to end they are 11.25 m, wider than the room, and they were first in line. Auto arrange placed 0 of 9 tables, and the banner said all 9 could not fit. Before 5 Dec, 6 of the 9 were placed. A long table for 30 (9.35 m) is deeper than a 9 m hall whose stage stands on a side wall; first in line, it ended the rows after one, and only 3 of 9 tables were placed (now 8).
- **Fix, in `solveAutoLayout` (`lib/seating.ts`), three guards:**
  1. A table, or a linked set, that is wider or deeper than the room between its walls goes straight to the Unplaced tray. Every other table is still placed.
  2. A table that had a whole row to itself while others waited behind it, and still found no spot, goes to the tray. It does not take a second row.
  3. Any other table waits one row at most. One row was measured, not picked: on a 60-room sweep it places as many tables as waiting with no limit; no waiting loses tables; two rows only spend more rows on tables that never fit.
- **Result:** 6 of 9 in the 8 m hall again, and the 54 × 18 m hall still takes all 25 round tables for 10 at both the 0.6 m and the 0.1 m walkway. Across the 60-room sweep no table breaks the overlap check or crosses a wall.
- **New tests** in `lib/seating-oracle.test.ts`: "a table wider or deeper than the room holds up no one" and "a table that fits the room but finds no spot waits one row at most". Each fails if any of the three guards is removed, or if the one-row limit is raised. The 54 × 18 m test now also checks the 0.1 m walkway.
- **Not changed here:** Auto arrange still keeps the walkway, not the owner's 0.05 m, between a table and a room part, and still runs a second solve at 0.6 m that nothing reads (`altPlacedAtFloor`). Both are a later unit (U14).

SPEC IMPACT: None. Auto arrange keeps its rules; one table can no longer stop the rest.

## 2026-12-05 · fix(seat plan): Auto arrange fills a big hall

`solveAutoLayout` (`lib/seating.ts`) left large rooms half empty. With 25 round tens in a 54 × 18 m hall at the 0.6 m walkway it placed 19, in rows of 9. The other six went to the editor's `nearestFree` fallback, which could park a table half over a wall.

- **Cause 1: float error at the walkway.** Each slot sat exactly one walkway from the next table. Float error (~1e-14 px) made the oracle's `dist < sum` read "tight". So the second table in every row was nudged half a table outward, and the rest of the row moved out after it. A slot now sits 1 mm past the walkway.
- **Cause 2: a percent band for table centres.** A sized room kept table centres between 8 % and 92 %. In a 54 m hall that wasted 8.6 m, and in a shallow room a table's chairs could reach past the wall. Now a table's edge (chairs included) keeps one walkway from every wall. The row slides along when the stage is off centre, so its edges stay inside. The free board keeps its 8–92 % band.
- **Cause 3: tables that missed a row were dropped.** A table with no slot in its row now waits for the next row (at most one row; see the 7 Dec entry above). Tables still waiting when the rows reach the far wall go to the Unplaced tray.
- **Result:** the 54 × 18 m case places all 25 (rows of 14 and 11), and 60 tables fill four rows. Every placement passes `checkPlacement` and clears the walls.
- **New test:** "a 54 × 18 m hall takes all 25 round tens" in `lib/seating-oracle.test.ts`. It fails on the old solver.
- **Not changed:** the percent row constants in `lib/seat-plan-engine/geometry.ts` (`ROW_GAP_PCT`, `SLOT_GAP_PCT`, `TABLE_BAND_PCT`). They feed `computeAutoLayout` and Line up, not this solver's sized-room path.

SPEC IMPACT: None. Auto arrange keeps its rules (stage-out rows, centre-out, every slot verified) and now uses more of the room.
