## 2026-12-04 · feat(seat plan): 2D ↔ 3D is one glide through the top view

Owner-approved drawing "Seat Plan 2D ↔ 3D" (4 Dec), at the pace he picked ("slow motion x4 is the effect i wanted").

- **Into 3D:** the room starts flat under a straight-down, north-up camera framed like the 2D plan. The 2D plan fades as the camera glides out to the room view (4.4 s). Inside the tilt the room rises in order: floor, walls and fixtures; then tables; then chairs; then guests.
- **Back to 2D:** the camera returns to the top view, turning back to north-up on the way (3.5 s, or 4.3 s if the room was turned). Guests sink first and walls last, and the 2D plan fades in over the last of the descent. The 3D layer stays up until it lands, then hides.
- A tap mid-glide reverses it from where it is. Reduced motion is a cut, as before.
- Timings live in `lib/seat-plan-glide.ts`. The room's `RoomGlide` drives the camera, the four `Rise` layers, the layer's opacity and the backdrop. The editor asks with `requestSeatGlide`.
- The pace is a deliberate exception to the motion standard's 700 ms ceiling (a camera move through a whole room, not a control).

Held by `the-room-glides-between-2d-and-3d.test.ts`. `the-seat-plan-moves-into-details.test.ts` was updated for the new shape of the 3D layer.

SPEC IMPACT: None in the spec files. The motion exception is recorded here and in the test.
