## 2026-12-14 · feat(papic): snippet "Lift-off": the logo on the red button, a timer tag above the shutter, a red frame while recording

The owner approved this on 14 Dec 2026: Fable board `fable-snippet.html`, concept 1, "Lift-off". It is stacked on #9076 (one shutter for every event).

- **Ready** (logo events). The solid red record circle (`.pc-dot`) carries the logo big, as a one-colour white silhouette: 55 %, about 92 % of the circle.
  - The logo is a component (a mark, an inline drawing or a framed monogram), not one image URL that `mask-image` could take. So the silhouette is a static `filter: brightness(0) invert(1)`, with the logo's light plates made clear first.
  - Free events keep the clip length, exactly as before.
- **Recording.**
  - The silhouette lifts out (up, smaller, gone).
  - The circle morphs into the STOP square: today's v13 morph, unchanged. The red ring fills as today.
  - A red timer tag rises just above the shutter, over the PHOTO · SNIPPET strip, which fades out while recording. The tag shows the elapsed time `0:04` in tabular figures. On a logo event it has a small full-colour logo coin; on a free event it keeps the blinking dot instead.
  - A thin red line frames the picture.
  - The tag replaces the old REC pill over the picture.
  - The tag and the line are on every event.
- **Last 3 s** (today's `data-ending`). The tag grows and reads "3 s left", counting down. The red line thickens. Everything beats once a second (`--sn-m-cam-second`).
- **Done.** The tag turns green "Saved" (`--pc-ok`) only when the clip has landed on the phone (`justSaved`), then fades on its own (`--sn-m-celebrate`). The silhouette drops back. A failed save never says Saved: the tag just fades.
- **Motion.** Transform and opacity only, on house tokens. Reduced motion gives instant states (the camera's own reduced-motion block). The elapsed time reads the existing `recElapsed`; no new timer and no per-frame React.
- **Tests.** New `app/papic/guest/the-snippet-lifts-off.test.ts`. `the-camera-tab-is-the-camera.test.ts` test 3 counts the silhouette and the coin. `the-shutter-is-an-aperture.test.ts` narrows its "logo instead of the aperture" check to the photo face.
- **Proof.** 375 px screenshots of the five states, logo and free, are in `build-sessions/papic-snippet-lift-off/`.

SPEC IMPACT: The owner's approval of 14 Dec 2026 of snippet concept "Lift-off" (Fable `fable-snippet.html` concept 1) needs a row in the corpus DECISION_LOG.
