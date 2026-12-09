## 2026-12-06 · feat(countdown video): the renderer — Polaroid collage, Fraunces clock, three screen shapes, 5 minutes (Event Ultra, PR 2 of 3)

The owner approved the Event Ultra countdown video on 7 Dec 2026 (planning session, every rule final). This PR is its renderer only, on the shipped engine. PR 1 holds the page and schema; PR 3 holds the upload, the send to the supplier and the deletion.

- **The timeline:** `lib/countdown-video.ts`, pure, no imports.
  - 60 photos land, each photo once: the first few are dealt at the start, then one swap every 5 s, always replacing the oldest print.
  - The clock reads 5:00 down to 0:11. In the last 10 s the photos dim away over 1 s and a numeral counts 10…1. At 0:00 the names show and hold for 5 s.
  - Three shapes: 16:9 is 1920×1080 with 5 prints; 4:3 is 1440×1080 with 4 prints; 9:16 is 1080×1920 with 3 prints.
  - The tilt is −4°…+4°, the same rule as the shipped polaroid wall.
  - The look's colours live as data in `COUNTDOWN_LOOK`.
- **The painter:** `lib/countdown-video-painter.ts`, browser only.
  - White instant prints on the event's motif colour, falling back to ivory.
  - The clock top-right in Fraunces Light: digits in fixed cells (tabular), espresso digits, an atelier-gold colon, a gold hairline that empties over the 5 minutes.
  - The couple's optional line in Fraunces italic, deep gold. There is no default text.
  - The last 10 s: an ivory numeral with a short gold rule on espresso, the same look as the event page's Big number.
  - At 0:00: the names in italic with a gold ampersand.
  - Fonts load through `document.fonts.load` before the first frame.
  - Memory: only the prints on the board, plus the next one to land, are decoded, each cropped square at print size.
- **The engine:** `lib/reel-render.ts`.
  - New `renderPaintedVideo` + `canPaintMp4`: WebCodecs H.264 → mp4-muxer at the caller's size and length, under the caller's own cap.
  - No MediaRecorder or webm fallback: a browser without H.264 gets `PaintedVideoUnsupportedError`, "Open this on a laptop in Chrome."
  - `renderReel` is unchanged. `pickAvcConfig` takes the size, and its defaults are the reel's own 1080×1920 / 30 fps / 6 Mb/s, held as `REEL_OUTPUT`.
- **Dev lab:** `/dev/countdown-video-lab` draws any frame (`?shape=` `?t=` `?caption=` `?motif=`) and encodes the real MP4.
  - Measured in headless Chromium, full 5:05 file: 16:9 23 MB in 69 s; 4:3 22 MB in 51 s.
- **Guard:** `lib/countdown-video.test.ts`.
  - It holds 60 × 5 s, the oldest-print rule, the last-10-s switch, the at-0 frame, the shapes, the 30-photo repeat rule, and the reel output staying unchanged.
  - Sabotaged red three ways (swap 4 s, floor in place of ceil on the clock, reel height 1080), then restored.
  - `lib/reel-render.test.ts` is untouched and green.

SPEC IMPACT: new product rule set by the owner 7 Dec 2026 (Event Ultra countdown video). The corpus has no row for it yet: PR 1 carries the drafted DECISION_LOG row for the controller to land in `iscasasola/Setnayan-specs`.
