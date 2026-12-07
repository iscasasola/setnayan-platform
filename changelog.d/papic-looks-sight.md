## 2026-12-05 · feat(papic): the camera hands the look what it saw — the person outline and Retro's trail

Part 2 of 3 of the owner-approved "PAPIC LOOKS PLAY THEIR TRUE ROLES" (specs DECISION_LOG 2026-12-05,
choices 3 + 5). Stacked on part 1 (the engine).

- `lib/papic-look-sight.ts` (new): MediaPipe's selfie segmenter, lazily loaded from the same CDN pair the face
  check already uses (CSP unchanged), reads the OUTLINE of people from the clean frame on a 256 px copy,
  upsampled to a 0..1 mask. Shape only — no face model, nothing stored, nothing sent; the mask is dropped once
  the photo is developed. Downloads while the camera opens (`warmLookSight`).
- Retro's shutter drag: in a dark room only (raw brightness < 100), the next live frames (≤ 8, ≤ 0.36 s) are
  drawn at half size with `lighten` and read back once (`shutterTrail`). Fewer than 3 frames → no trail → Retro
  develops sharp. A clock ends the trail, so a stalled stream can never hang the develop chain.
- `papic-guest-capture.tsx`: the outline and trail ride into `developCanvas` with a per-shot seed. The shutter
  is unchanged — all of it runs in the existing develop chain, after the press.
- Guard: `lib/papic-look-sight.test.ts` (outline read before the look · lazy import · Retro-only, dark-only
  trail · the clock · shape only).

Not measured on a real phone yet: segmenter time per shot, outline quality on a group several metres away,
frames per dark second.

SPEC IMPACT: None (the privacy-page line ships in part 3).
