## 2026-12-11 · feat(seat plan) part 3: room parts stay inside the room

Seat plan part 3 (controller ruling, 10 Dec, on the owner-approved redesign): a room part dragged or resized into a wall stops at the wall, and into another part stops at that part's edge. Parts may touch; they never overlap.

- The rule: new `lib/room-parts-stay-inside.ts`, pure, in metres on the engine's own shapes (`ShapeM`, `VenueRooms`).
  - `movePartInside`: walls first, then a sweep that stops at the first part touched and slides along its edge. A fast drag never passes through a thin part.
  - `resizePartInside`: grows until a wall or a part stops it, about its centre or from the top-left corner. Shrinking is never refused.
  - `obstaclesFromZones`: the editor's `zonesFor` list in metres, without the moving part, the foyer or a door front.
  - `dragPartPct` and `resizePartPct`: the same rule in the editor's units (percent of the hall).
- Old plans: a part that already overlaps another is never stuck to it and never jumps off it. A part bigger than the room settles centred.
- Wired into the seat plan editor (`seating-editor.tsx`), one path for a finger and a mouse:
  - Drag (`partDragTo` in `onCanvasPointerMove` and `moveVpart`): the stage, dance floor, booths, sized signs and speakers, and standing tables.
  - The truss stays inside the walls but passes over parts, because it hangs overhead.
  - A tunnel's step onto another part is not taken, and when let go it says which part stopped it.
- Resize (`partResizeTo`):
  - the stage and dance floor corner grip (`onRectGripMove`);
  - the ½ m counters on booths, signs and speakers (`resizePart`): a step into a wall or a part is refused, and the notice says which;
  - the round floor's Across (`setAcross`);
  - the typed Stage and Dance sizes (`typeFloorSize`).
- Guard: `lib/room-parts-stay-inside.test.ts` (23 tests).

SPEC IMPACT: None. This implements the controller's 10 Dec ruling for the approved seat plan redesign.
