## 2026-12-06 · feat(seat plan): the gap between chairs goes down to 0.1 m

Owner, verbatim: *"gap of chairs can be minimal because the chairs go in so the gaps between chairs can be set to a minimum of 0.05m only"* · *"walk way is different."* · then *".1m because this is still just an estimate. chairs are usually half way in when people are seated not all the way out"*

- The one table-to-table setting (`aisleM`, chair-back to chair-back) now steps down past 0.6 m to **0.1 m** (`WALKWAY_MIN_M`), in tenths of a metre — the plan is an estimate, so no finer. The default stays **0.6 m**, so no saved room changes.
- It is named **Gap between chairs** in the Room size sheet, the venue hall's menu and the floor hints — a walkway is a different thing. Below 0.6 m it reads **Chairs in** (*chairs tuck under the tables*).
- The venue hall's − / + now use the same `stepWalkway`, instead of their own hard 0.6 / 2.0 stops.
- 🔒 `the-room-size-sheet-holds-the-walkway.test.ts`: the 0.1 floor, the steps, the words and the name (sabotage: putting the floor back at 0.6 goes red).

SPEC IMPACT: None — walkways as their own drawn part are not built here.
