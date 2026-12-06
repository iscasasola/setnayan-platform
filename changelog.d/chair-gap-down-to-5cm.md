## 2026-12-06 · feat(seat plan): tables 0.1 m apart, 0.05 m from a room part, parts flush with each other and the walls

Owner, verbatim: *"gap of chairs can be minimal because the chairs go in so the gaps between chairs can be set to a minimum of 0.05m only"* · *"walk way is different."* · *".1m because this is still just an estimate. chairs are usually half way in when people are seated not all the way out"* · *"maybe let us just set the gaps to almost 0.05m for tables. but for room, no gaps are needed from wall and other room. but for room elements to table there is 0.05m gap"* · *"okay 0.1m"*. A refused drop he showed: *"Too close to a supplier booth — needs 0.6 m clear."*

- **Table to table** (`aisleM`, chair back to chair back) steps down past 0.6 m to **0.1 m** (`WALKWAY_MIN_M`), in tenths of a metre; the plan is an estimate, so it goes no finer. It now **opens at 0.1 m** (`WALKWAY_DEFAULT_M`; it was 0.6 m). A smaller gap only clears a saved plan and never flags one, and the presets and − / + still widen it.
- **Table to a room part** (stage, dance floor, cocktail area, booths, sized signs and speakers, standing tables, tunnels): **0.05 m** (`PART_TABLE_GAP_M`), no longer the gap between tables. The oracle carries the gap on each part: `OracleZone.gapPx` is used by `checkPlacement` and `zoneDropViolation`, and `zonesFor` stamps it on every part.
- **Part to part**: no gap (`OracleParams.partsGapPx: 0`). Parts may touch, never overlap.
- **Part to wall**: a dragged booth's centre is now held in by its own half-size, not the board's 2 % inset, so it can stand flush on a wall. The stage, dance floor and cocktail area already snapped flush.
- The refusal names the gap that was broken: *"needs 0.05 m clear"* next to a part, the chair gap next to a table.
- The setting is named **Gap between chairs** in the Room size sheet, the venue hall's menu and the floor hints, because a walkway is a different thing. Below 0.6 m it reads **Chairs in**. The venue hall's − / + use the same `stepWalkway`.
- 🔒 `the-room-size-sheet-holds-the-walkway.test.ts` (the 0.1 floor and default, the part gap at every call site, the flush booth) · `lib/seating-oracle.test.ts` (a part's own gap, and parts touching but never overlapping).

SPEC IMPACT: None — walkways as their own drawn part are not built here. A new booth still starts 4 % in from its wall (`clampBoothToPerimeter`'s `WALL_INSET`, also used by Auto arrange); only a dragged booth goes flush.
