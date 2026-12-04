## 2026-12-04 · feat(seat plan): the plan opens on the room at the stage end, the phone floor gets its height back, and tables keep their chairs zoomed out

Seat plan BUILD-PLAN § 4 row 7 (DECISION_LOG 2026-12-02 "THE SEAT PLAN IS ONE ROOM IN THREE STEPS", ruling (8)), plus the owner's 3 Dec report: *"the tables and chairs do not show. i just see circles and squares on the seat 2d"*.

- **Opens on the room, stage end first.** Every way the plan opens goes through one opener (`openView` → `openRoom` in `lib/seat-plan-engine/open-room.ts`, beside `fitRoom`; its own module, imported only by the lazy editor, so the Maker's first-load JavaScript does not carry it): each step, a phone, an iPad, a desktop, a shop's Spaces.
  - It fits the room's width to the floor, with the stage's wall at the top (or the foot, for a stage at the far wall), and never cuts off a table: when the tables run deeper than the floor, their depth sets the scale. With no stage (a hall's Spaces) it frames the tables.
  - It never opens closer than the room's width, on any room (Ship, 4 Dec: the 24 × 18 room at 375 cropped a table at each side). The 44 px tap is the drawn table, its chairs and its label together; closer is the person's pinch or +.
  - A room that already fits, or has no tables, opens fitted, exactly as Fit draws it. It lands at once, with no animation.
  - Each step keeps the view the person left it on, for the visit (not across reloads). Until the person moves it, the plan's own view follows the floor as it settles (the room's box, the floor's box, the rows over its foot), so the same room always opens the same way.
- **The floor gets its height back on a phone (Guests › Seats › 2D).** Measured at 375 × 812: the free floor was 123 px; it is now about 399 px.
  - The floor read the pinned row's height twice under the steps strip (104 px lost). It now reads it once.
  - The "To seat" dock shows on the People step only, not on Room or Tables.
  - The legend is one line: Full · Has room · Empty only while tables are rings, and Supplier spots at its end.
  - The steps strip folds the chapter and its status into one line under the pills.
  - The scale bar is hidden on a phone in Guests.
- **Fit** is unchanged: it still shows the whole room (`fitRoom`, now reading the same `roomFrame` as the opener).
- **Chairs show while a chair can be drawn.** The fixed 0.72 puck zoom is gone. A table keeps its real shape and chairs whenever a chair's seat is at least 1 CSS px on screen (`chairsShowAt`, `CHAIR_MIN_PX`). Below that, a table is a puck. Names still print only from the names zoom (`DETAIL_AT`).
  - Until the names print, each table's chairs are ONE SVG (no per-chair buttons), so a 40-table room pans and pinches as one transform.
  - The number and the count are drawn at the drawing's size, never on a chair (`tableLabelPlace`): stacked inside the table top when that clears every chair (a round), on one line inside when that does, else one line just under the chairs (a long table's 0.75 m top). A serpentine's line goes under its whole curve, never across it. The ring that fills is kept for the puck.
- `CHAIR_BOX_M` moved from `seating-context-dock.tsx` into `lib/seat-plan-engine/geometry.ts`, beside `CHAIR_M`.
- **Lab:** `&joins=1` takes `&room=WxD`, `&more=N` (N more round tables of 10) and `&few=1` (the round table alone), for the normal hall, the 40-table room and the small room. Still lab data only, with every write stood in.
- **Guard:** `lib/seat-plan-engine/the-plan-opens-readable.test.ts` (on 375 with the drawing's sample room the opening shows every table, chairs at the opening and at Fit, the Tables step draws no To-seat dock). `the-floor-fits-the-room`, `the-seat-plan-on-the-phone`, `the-seat-plan-drags-on-a-phone` and `the-floor-wears-its-chrome` were updated for the new shape.
- No new server action. No migration.

SPEC IMPACT: None. This builds the approved drawing's Zoom row (BUILD-PLAN § 2 / § 4 row 7) and the owner's 3 Dec chairs report.
