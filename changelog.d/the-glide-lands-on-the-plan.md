## 2026-12-04 · fix(seat plan): the 2D ↔ 3D glide lands exactly on the 2D plan

Live walk of the glide (#8739) on setnayan.com: on the way back to 2D, the 3D room's top view came down about 25 % bigger than the 2D plan's room box, so the cross-fade visibly jumped. The top view was a guess that fitted the room to the canvas. The 2D plan fits it with its own margins and zoom.

- The top view is now measured off the 2D plan's room box on screen (`[data-seat-room-wall]`). Its width gives the scale and its centre the offset, so the 2D plan's own zoom and pan are matched too. The canvas fit remains only as a fallback when no box is on screen.
- On the way back the camera re-aims each frame, because the 2D plan re-reads and may settle a frame later.

- **The room view is steeper** (owner, 4 Dec: "Yes, steeper angle"). It rests at the approved drawing's ~41° overview (`ROOM_VIEW_TILT`), pulled back until the near wall fits the screen, instead of ~9° from straight down, so the room rising out of the floor shows. 3D is for looking and the 2D plan places things, so the old precise-placement angle no longer earns its place. The orbit's limit moved with it.

Held by `the-room-glides-between-2d-and-3d.test.ts`.

SPEC IMPACT: None
