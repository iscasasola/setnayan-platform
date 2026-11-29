## 2026-11-29 · fix(seats): the room's wall grips sit on the walls; the seat counts never paint a number they are not (walkthrough 27 Nov, item 12)

Guests › Seats › 2D, two faults from the controller's walkthrough.

- **The wall grips sit on the walls.** "Drag to change the room length" painted a 40 × 44 grey block over the "Has room" legend.
  - It was drawn at the canvas edge (screen space), while the room's wall lives in the world layer, which pans and zooms. So the grip sat wherever the canvas ended, not on the wall.
  - The house touch floor (`button { min-height: 44px }`) had stretched its 10 px bar into a 44 px block.
- **What changed:** all three grips (width, length, corner) now live in the world layer, centred on their wall.
  - The button paints nothing; a thin bar (or the corner square) inside it marks the wall.
  - Each grip is scaled back by the zoom the layer now publishes (`--seat-zoom`), so it stays a 44 px press at any zoom.
  - A grip drag reads the finger at the current zoom, so the wall follows the finger.
- **The seat counts land at once.** The pinned "35 seated · 0 · 9 tables" first painted "6 · 0 · 2". Those were frames of the house count-up (`<Count>`, 0 → value on load) and read as wrong facts.
  - `Count` gains `atOnceOnLoad`: the true value on load, while a later real change still moves.
  - The three seat doors use it. No other count changes.
- **Guards:** `lib/the-wall-grips-sit-on-the-walls.test.ts` and `lib/the-seat-counts-never-paint-a-number-they-are-not.test.ts`, each seen red on a sabotage (a painted grip box; a door without the option).

SPEC IMPACT: None.
