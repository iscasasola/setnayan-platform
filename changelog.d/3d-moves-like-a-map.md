## 2026-12-06 · feat(seats 3D): the room moves like a map

Owner, verbatim: *"single tap drag should move where the center point is like waze. two fingers pinch to change angles and tilt and zoom."*

- Seats › 3D (`seating-lab-3d.tsx`): **one finger moves the centre point** across the floor (a pan along the ground, `screenSpacePanning={false}`). **Two fingers** pinch to zoom and drag to turn and tilt (`TOUCH.DOLLY_ROTATE`). Before this it was the other way round: one finger turned the room, two moved it.
- The mouse matches: drag to move, right-drag to turn and tilt, the wheel zooms. The tilt and distance limits are unchanged.
- 🔒 `seating/lab/the-room-moves-like-a-map.test.ts`.

Not changed: the guests' own 3D views (`plan3d-scene.tsx`, `guest-venue-3d.tsx`), which keep turning only and cannot move.

SPEC IMPACT: None.
