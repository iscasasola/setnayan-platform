## 2026-12-10 · feat(seat plan) part 3A: room parts stay inside the room (rule + tests)

The rule for seat plan part 3 (controller ruling, 10 Dec, on the owner-approved redesign): a room part dragged or resized into a wall stops at the wall, and into another part stops at that part's edge. Parts may touch; they never overlap.

- New `lib/room-parts-stay-inside.ts`, pure, in metres on the engine's own shapes (`ShapeM`, `VenueRooms`): `movePartInside` (walls first, then a sweep that stops at the first part touched and slides along its edge; a fast drag never passes through a thin part), `resizePartInside` (grows until a wall or a part stops it; about its centre or from the top-left corner; shrinking is never refused), `obstaclesFromZones` (the editor's `zonesFor` list in metres, without the moving part, the foyer or a door front).
- Old plans: a part that already overlaps another is never stuck to it and never jumps off it. A part bigger than the room settles centred.
- Not wired yet. Phase B plugs it into the editor's drag and resize once the Guests seating work (part 2a) lands in the same file.
- Guard: `lib/room-parts-stay-inside.test.ts` (20 tests).

SPEC IMPACT: None. This implements the controller's 10 Dec ruling for the approved seat plan redesign; no product behaviour changes until phase B wires it.
