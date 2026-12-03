## 2026-12-04 · feat(seat plan): the plan opens readable near the stage, and tables keep their chairs zoomed out

Seat plan BUILD-PLAN § 4 row 7 (DECISION_LOG 2026-12-02 "THE SEAT PLAN IS ONE ROOM IN THREE STEPS", ruling (8)), plus the owner's 3 Dec report: *"the tables and chairs do not show. i just see circles and squares on the seat 2d"*.

- **Opens readable, near the stage.** Every way the plan opens goes through one opener (`openView` → `openRoom` in `lib/seat-plan-engine/rows.ts`, next to `fitRoom`): each step, a phone, an iPad, a desktop, a shop's Spaces.
  - Readable is measured on the screen, from the drawing: a table's number at 13 px and its "6 of 10" at 9 px (drawn in metres as the drawing draws them, 0.62 m and 0.42 m), and the smallest table at least 44 px across. Whichever needs the most pixels a metre sets the scale (`readablePpm`).
  - It centres halfway from the stage to the table nearest it, so the stage's edge and the front row show together. With no stage (a hall's Spaces) it centres on the tables. It never shows more than a 16 px margin past a wall.
  - A room that already reads whole, or has no tables, opens fitted, exactly as Fit draws it. It never opens closer than readable. It lands at once, with no animation.
  - Each step keeps the view the person left it on, for the visit (not across reloads).
- **Fit** is unchanged: it still shows the whole room (`fitRoom`, now reading the same `roomFrame` as the opener).
- **Chairs show while a chair can be drawn.** The fixed 0.72 puck zoom is gone. A table keeps its real shape and chairs whenever a chair's seat is at least 1 CSS px on screen (`chairsShowAt`, `CHAIR_MIN_PX`). Below that, a table is a puck. Names still print only from the names zoom (`DETAIL_AT`).
  - Until the names print, each table's chairs are ONE SVG (no per-chair buttons), so a 40-table room pans and pinches as one transform.
  - The number and the count sit in the middle of the drawn table, at the drawing's size. The ring that fills is kept for the puck.
- `CHAIR_BOX_M` moved from `seating-context-dock.tsx` into `lib/seat-plan-engine/geometry.ts`, beside `CHAIR_M`.
- **Lab:** `&joins=1` takes `&room=WxD`, `&more=N` (N more round tables of 10) and `&few=1` (the round table alone), for the normal hall, the 40-table room and the small room. Still lab data only, with every write stood in.
- **Guard:** `lib/seat-plan-engine/the-plan-opens-readable.test.ts`. `the-floor-fits-the-room` and `the-seat-plan-on-the-phone` were updated for the new shape.
- No new server action. No migration.

SPEC IMPACT: None. This builds the approved drawing's Zoom row (BUILD-PLAN § 2 / § 4 row 7) and the owner's 3 Dec chairs report.
