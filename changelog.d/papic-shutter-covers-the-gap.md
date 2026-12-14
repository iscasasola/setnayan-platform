## 2026-12-14 · fix(papic): the shutter's aperture covers the busy gap after a photo, and one shutter for every event

After each photo the page thread stays busy for about 0.2–0.5 s while React re-renders the camera (measured in #9074). The aperture was meant to hide that gap, but it was drawn by `requestAnimationFrame` and React state every frame, so it froze in exactly that gap. Owner, 14 Dec 2026: the shutter's own motion runs for about 0.5 s and covers it, and the camera never looks frozen.

- **Compositor only.** `app/papic/guest/_components/shutter-iris.tsx` draws the cream disc, the dark hexagon and the six blade lines once. The moving parts are HTML wrappers around those static drawings, moved by the Web Animations API on `transform` and `opacity` only:
  - the hole scales from 1 to 0.4/12 and turns 30°;
  - the open and shut blade drawings turn 30° and cross-fade.

  There is no `requestAnimationFrame`, no per-frame state and no re-render per photo (the `irisShut` state is gone). iOS Safari runs this on the compositor; it does not composite SVG attributes.
- **Timing.** `IRIS_MS` goes from 460 to 500, an owner-ruled mechanical motion. The prototype's split stays: close 0–35 % (Settle), hold 35–50 %, spring open 50–100 % (Spring).
- **Tied to the finger.** The press (`onShutterDown`) hands the whole close → hold → open to the compositor at once.
  - A release before `CLIP_HOLD_MS` (260) is the photo, so the shot always lands in the hold.
  - A hold that becomes a clip, or a cancelled press, finds the lens open again in the same 0.5 s.
  - Why not open on the release: a new animation needs one main-thread frame to reach the compositor, so an open started at the release would wait out the gap it hides. Chromium showed this: the lens sat shut through a 400 ms block.
- **Bursts and reduced motion.** A quick burst still shoots: each press restarts the motion from the lens's live pose, and the aperture never holds the shutter back. Under reduced motion it does not move.
- **One shutter for every event.** The owner chose option B on 14 Dec 2026 (mockup `iris4.html`). A paid event's logo no longer replaces the aperture; on Cale-Ice it overlapped the shutter. Instead, the logo is the shutter's background, on its own white backing.
  - The six blades are frosted glass. Each is a rigid piece with a fixed clip-path, turned about its own pivot on the rim, so that its leading edge lands on the open blade line.
  - Each blade holds a copy of the logo blurred once (a static `filter: blur` inside the moving layer, never a live `backdrop-filter`) under a light white tint.
  - The edge lines and the hexagon outline are thin and dark, at 45 %.
  - At rest the logo shows clear through the open hole. Shut, the whole face is glass; opening reveals the logo again.
  - Free events keep the cream blades on the dark hole. Both shutters wear the same cream ring.
- **Snippet mode** is unchanged in this PR: the logo look for the record button is still being drawn.
- **Tests.** `the-shutter-is-an-aperture.test.ts` now pins:
  - no per-frame JavaScript (no `requestAnimationFrame`, state, effects or timers in the aperture);
  - transform and opacity poses only;
  - the press wiring;
  - the 500 ms split;
  - the logo under glass blades, with no `backdrop-filter`.

  `the-camera-tab-is-the-camera.test.ts` test 3 now expects the logo inside the aperture: the clear copy and one frosted copy in each of the 7 blade pieces (piece 5 is drawn twice to close the overlap cycle).
- **Proof.** Screenshots are in `build-sessions/papic-shutter-covers-the-gap/`: frames at 0–500 ms, and a 400 ms main-thread block in Chromium during which the whole close → hold → open kept moving.

SPEC IMPACT: Owner rulings of 14 Dec 2026, for the corpus DECISION_LOG (Papic camera):
- the aperture motion is 500 ms, compositor-only, and starts on the press;
- one shutter for every event: a paid event's logo is the aperture's background under six frosted-glass blades (option B, `iris4.html`), instead of replacing it.

The approved drawing `papic_challenges_fun_2026-12-05_fable.html` v11 is unchanged otherwise.
