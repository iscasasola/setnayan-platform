## 2026-12-14 · fix(papic): the guest camera's picture fills the screen; tap-to-focus only where a tap can focus

Owner, 14 Dec 2026, on an iPhone: "The preview is cropped small and doesn't take up the whole page like the Apple
camera" and "No tap to focus".

- **Full-bleed.** The picture is the whole stage: the top bar and the two rows under it float over it on one flat
  translucent bar (`--pc-bar`, the camera ink at 70 %, no gradient; its small words at 88 %). The photo is still the ONE frame, 9:16
  (`lib/papic-viewfinder-crop.ts`, unchanged): the 9:16 box is now as large as the SCREEN allows (the full width of a
  phone) instead of the space left between the bars. What the box shows is still exactly what the shutter keeps, so no
  photo changes shape. Zoom, the challenge banner, the corners, Kwento and the Lift-off red line keep to the part
  between the bars (measured into `--pc-top-h` / `--pc-low-h`, safe areas included). The supplier scanner keeps its
  stacked layout.
- **Why 9:16, not the screen's shape.** A crop to the screen's own shape (about 9:19.5 on an iPhone) would make every
  phone's photos a different shape and break the 9:16 photo the wall, Memories and recap are laid out for; the 9:16 box
  at the full width already fills a phone edge to edge apart from the strips under the bars.
- **Tap-to-focus, honestly.** Offered only where a tap can change the focus: the track reports a `single-shot` or
  `continuous` focus mode (Chrome on Android). The tap asks for single-shot focus at the point (`pointsOfInterest`
  where the browser takes it) and exposure at the same point where it reports exposure modes (`focusPlan` in
  `lib/papic-camera-steps.ts`). A camera with only a manual distance no longer draws a square. **iPhone: no
  tap-to-focus exists for a web page.** WebKit (every iOS browser) reports no focusMode and no exposureMode and takes no
  pointsOfInterest (its capabilities are size, frame rate, facing, a read-only minimum focusDistance, white balance,
  zoom, torch); the iPhone keeps its own continuous autofocus, and no square is drawn there.
- The focus square uses the camera token (`--color-cam-scan`, was a typed hex), settles in, then rests at 55 %.
- Guards: `app/papic/the-camera-is-full-bleed.test.ts`, `lib/papic-camera-steps.test.ts` (focus plan).

Not verified on a real iPhone (Chromium with a fake camera, at iPhone 13 and iPhone SE sizes).

SPEC IMPACT: the viewfinder is full-bleed (owner 14 Dec 2026): the picture runs under the top bar and the controls,
which float over it on a translucent bar; the photo stays the one 9:16 frame. Tap-to-focus: none on iPhone (WebKit
offers none). The corpus DECISION_LOG row is for the controller to add (this session cannot reach the corpus repo).
