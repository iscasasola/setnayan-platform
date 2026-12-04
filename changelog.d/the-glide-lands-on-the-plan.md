## 2026-12-04 · fix(seat plan): the 2D ↔ 3D glide lands exactly on the 2D plan

Live walk of the glide (#8739) on setnayan.com: on the way back to 2D, the 3D room's top view came down about 25 % bigger than the 2D plan's room box, so the cross-fade visibly jumped. The top view was a guess that fitted the room to the canvas. The 2D plan fits it with its own margins and zoom.

- The top view is now measured off the 2D plan's room box on screen (`[data-seat-room-wall]`). Its width gives the scale and its centre the offset, so the 2D plan's own zoom and pan are matched too. The canvas fit remains only as a fallback when no box is on screen.
- On the way back the camera re-aims each frame, because the 2D plan re-reads and may settle a frame later.

Held by `the-room-glides-between-2d-and-3d.test.ts`.

SPEC IMPACT: None
