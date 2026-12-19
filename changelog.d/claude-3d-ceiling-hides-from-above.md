## 2026-12-17 · fix(seat plan 3D): the room is never covered by its own ceiling or fog

Owner, 17 Dec 2026: *"the 3d still has the black ceiling? remove it if the view is covering the 3d plan. but when on
perspective it should show"*.

- **The overview's haze follows the camera.** Build mode's fog was fixed to the room's depth (`room.d × 1.4 → 3.2`),
  while the room view pulls the camera back by the room's width on a narrow phone. A wide ballroom on a phone stood
  wholly inside the fog and drew as a black screen with a faint floor grid. The haze now starts past the room's
  farthest corner from wherever the camera is (`overviewFogRange`, `OverviewFog`), so no zoom fogs the tables out.
  Play keeps its golden-hour fog.
- **The ceiling shows only from inside the room.** The four shells with a flat ceiling (banquet, restaurant, heritage,
  civic) draw it through one `RoomCeiling`, which writes nothing unless the drawing camera stands inside the room's box
  under the roof line (`ceilingShows`): a seat's eye or a walk sees it; the overview, a low orbit and the 2D → 3D glide
  never get a dark lid over the tables.
- Guard: `lib/the-3d-ceiling-is-seen-from-inside.test.ts` (both rules run with numbers; sabotaging either fails it).

SPEC IMPACT: None.
