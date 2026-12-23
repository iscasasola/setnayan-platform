## 2026-12-23 · fix(seating): the 3D room holds still — a resize or a re-read never takes the camera back

Owner, in the browser: *"it is vibrating"* · *"i cannot move the camera angle as well"*. Measured live on Seats › 3D:

- **A one-pixel change of the room's box restarted the opening ease** (`CameraRig` depended on the box's aspect), which
  dropped the person's angle and parked the orbit for about two seconds. A re-read of the plan's rows did the same (a
  new `room` object of the same size). Only Build ↔ Play or a room of another size starts it now; on a resize a view the
  person moved is kept, and an untouched one refits at once without parking the orbit (`lib/room-camera-hold.ts`).
- **The opening view stood past the orbit's limit** (83.5 m against 54.2 m on a 43 × 15 m ballroom), so each ease
  drifted out, then snapped in. It now stops at the limit, which is the view it always ended on.
- **While the orbit was parked, a trackpad pinch over the room zoomed the whole page.** The room now always keeps it.

Test: `seating/lab/the-3d-room-holds-still.test.ts` (new).

SPEC IMPACT: None (the 20 Dec "two fingers also slide" ruling is unchanged).
