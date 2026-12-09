## 2026-12-08 · fix(seats 2D): the guest's seat map is drawn to scale in the real room

Owner, on the couple's preview of a big event ("As Mara will see it", about 30 tables in a 42.93 × 14.70 m ballroom): *"i think this is a wrong seat plan guide."* The tables piled on each other, six serpentine pieces had no name, and the dotted path ran straight through other tables.

- **The real room, everywhere.** The guest card's preview and its full screen (`guest-seat-preview.tsx`, read by `seat-view-actions.ts`), the seat pass's two maps (`/[slug]/seat`) and the name search's found table (`find-seat` › `name-search.tsx`) now pass the room's real shape, as "Your seat" already did. They read the same columns (`SEAT_VIEW_AND_ROOM`, new `readRoomShape`). An event with no stage placed keeps the 4:3 map.
- **Tables to scale** (`lib/wayfinding-room.ts` › `wayScale`). In the room's shape each table is drawn from its real top (`tableGeometry` at `M_PER_PX`), grown by ONE factor towards a readable size, never so far that two tables touch. The guest's own table never drops below 44 px. Tables that don't overlap in the room don't overlap on screen, at any width.
- **Names, one rule.** A name is written inside a table only when every table is big enough to hold one; otherwise only the guest's table is named. A joined set (a serpentine run) is drawn as one band under its pieces (`waySetRuns`), so the pieces without the name read as part of it. `wayfindingShapeFor` now draws a `serpentine` piece as a serpentine, not a circle.
- **The path goes around the tables** (`wayRoutedPath`). It first tries the 3D walk's own steering (`steerPath`). Where that line touches a drawn table (it did in a packed hall), it takes the shortest way along the aisles on a 0.2 m grid, pulled straight where it can see past the tables. The stage counts as an obstacle unless the guest sits on it.
- **The YOU pin never hangs past the map's edge** (`youPinSide`).
- 🔒 `lib/the-guest-map-is-drawn-to-scale.test.ts`: a 30-table 43 × 15 m hall and the owner's 25-table hall, from 320 to 1280 px. No two non-target tables overlap, names follow one rule, the walk never crosses a table, and every call site passes the room.
- Lab: `/dev/guests-lab?part=seatview` › "30 tables, 43 × 15 m hall".

Not changed: the 4:3 map (no room) keeps its fixed markers and one-turn path. The 3D walk's `steerPath` itself is unchanged; in a packed hall it can still graze a table in 3D.

SPEC IMPACT: None.
