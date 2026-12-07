## 2026-12-07 · fix(seat plan): Auto arrange keeps the same 0.05 m from room parts as a hand drop, sees each booth at its real size, and solves once

Owner, 6 Dec 2026: *"for room elements to table there is 0.05m gap"*. The drop check (`zonesFor`) had kept that gap since 6 Dec. Auto arrange (`solveAutoLayout`) did not. It kept the gap between chairs from every part instead. With the gap set to 0.9 m it stayed 0.9 m off the stage, the dance floor and every booth. Then it said tables "couldn't fit" in spots where the couple could drop them by hand.

- **Room parts keep 0.05 m in Auto arrange.** Every part zone now carries `PART_TABLE_GAP_M` (`OracleZone.gapPx`), the same number the drop check uses. That covers the stage, dance floor, cocktail area, booths, signs and speakers that have a size, standing tables, tunnels and the clear box in front of each Main door. Tables still keep the gap between chairs from each other and from the walls.
- **The first row stands 0.05 m from the stage.** It used to sit one walkway plus the 0.3 m service allowance away (1.2 m at a 0.9 m walkway). Later rows still keep the walkway plus 0.3 m from the row in front.
- **Auto arrange sees each booth at its real size and shape, plus signs and speakers.** The editor used to tell the solver that every booth was 2 × 1 m with square corners (`BOOTH_FOOTPRINT_M`), and it never mentioned signs or speakers. Cale-Ice has 21 booths and every one has its own size, including two 1.5 × 11 m wall booths. On a test sweep of 60 rooms, today's main put 14 tables onto real booths. Auto arrange and the drop check now read one list, `fixtureZonesFor`: each booth at its stored size, a Round booth as a circle, and any sign or speakers that has a size. A round booth's box corners are free floor again.
- **One solve, not two.** Every overflow used to run the whole solver a second time at a 0.6 m "floor" to fill `altPlacedAtFloor`. Nothing read that number. Since the gap opens at 0.1 m, that "floor" was also the wider gap. The field and the second solve are gone.
- `PART_TABLE_GAP_M` now lives in `lib/seating`, beside the oracle. The Room size sheet re-exports it, so there is one number.

Measured with a throwaway sweep of the real solver (not in the repo). It judges every placement by the drop check's rule: booths at their real size, 0.05 m from a part, the gap between chairs between tables.

| | before (main) | after |
|---|---|---|
| 60 random rooms, gap 0.1 m: placed | 1097 / 1262 | 1100 / 1262 |
| same, tables on a real booth | **14** | 0 |
| 60 rooms, gap 0.6 m: placed · on a booth | 947 · 2 | 996 · 0 |
| 60 rooms, gap 0.9 m: placed · on a booth | 862 · 0 | 939 · 0 |
| 30 × 20 m hall, 6 wall booths, gap 0.1 m: placed · on a booth | 39 · **4** | 35 · 0 |
| same at gap 0.9 m: placed | 20 / 40 | 28 / 40 |
| Cale-Ice (read-only data), 25 tables laid afresh, gap 0.1 m | 17 / 25 | 17 / 25 |
| same at gap 0.9 m | 7 / 25 | 15 / 25 |
| 60 rooms at 0.1 · 0.6 · 0.9 m: closer than 0.05 m to a part | 4 · 5 · 0 | 0 · 0 · 0 |
| too close to another table · over a wall (every run) | 0 · 0 | 0 · 0 |

At 0.1 m the 30 × 20 m hall places 4 fewer than before. Before, 4 of its 39 stood on booths.

**The gain is over all rooms, not in every room.** A reviewer ran a second sweep: 150 rooms, half with the stage on a side wall, some tables turned 30°, 45° or 90°, at 0.1, 0.6 and 0.9 m. Auto arrange placed 1908 tables there, against 1812 on main. But 6 of the 150 rooms placed 1 table fewer than main. Those are crowded rooms, mostly with the stage on a side wall. The cause is the first row moving to 0.05 m from the stage. Every row then sits closer to the stage, so the rows meet the dance floor at different points, and the solver fills each row from one end without looking back. Every placement was legal in both versions. A second solve to keep the better of the two would fix those rooms, but it would bring back the cost this change removes, so it is not done.

- 🔒 `lib/seating-oracle.test.ts`:
  - a row between two wall booths holds three at 0.9 m, as a hand drop does;
  - the first row is 0.05 m from the stage, and later rows are still 1.2 m apart;
  - a Round booth leaves its box corners free;
  - the result is only `placed` and `unplaced`;
  - the solver tests now judge parts by 0.05 m.
- 🔒 `the-room-size-sheet-holds-the-walkway.test.ts` test 6: Auto arrange's booths are `fixtureZonesFor(rect)`, never `BOOTH_FOOTPRINT_M`, and the sheet keeps no copy of the part gap of its own.

SPEC IMPACT: None. This applies the owner's 6 Dec gap ruling, already in the repo since 398dd9691, to Auto arrange. No spec document gives a distance between the stage and the first row. The owner may want to see that change: the first row now stands 0.05 m from the stage, not the gap plus 0.3 m.
