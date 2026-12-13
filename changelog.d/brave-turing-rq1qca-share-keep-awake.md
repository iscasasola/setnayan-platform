## 2026-12-07 · feat(countdown video): keep the screen on, and pause when the page is left (Event Ultra)

The owner approved both on 7 Dec 2026 ("Yes, add both"). The countdown MP4 is made in the couple's browser, so a phone that locked or a tab that was left used to stall the make silently: a failure that looked exactly like "still working". Now:

- **Keep awake** (`lib/screen-wake-lock.ts`, `keepScreenAwake`).
  - While the video is made and saved, the page holds `navigator.wakeLock.request('screen')`.
  - The browser drops the lock when the page is hidden, so it is taken again on `visibilitychange` → visible.
  - It is let go on done, failure or Stop. A lock that lands after that is let go at once.
  - It is feature-detected. Only a lock the browser holds reads "Your screen stays on until it's done." Missing, refused, pending or dropped reads "Keep your screen on until this finishes." The page never claims a screen is on when it isn't.
- **Pause and resume** (`lib/countdown-video-stay.ts`; `renderPaintedVideo({ holdFrame })` in `lib/reel-render.ts`).
  - When the page is hidden, the frame loop holds at the next frame boundary. Nothing is painted or encoded, and progress does not move. The page reads "Paused — come back to finish your video", with the % reached on the ring.
  - On return, the make carries on from the same frame with the same encoder, if the browser kept it (`encoder.state === 'configured'`, no error raised).
  - If the browser closed or reclaimed the encoder while the couple was away, or it raised an error, the page reads "Your browser stopped the video while you were away" with one tap, "Start this shape again". The photos and choices stay, and a file already made stays. It never stalls: every encoder death (state, error callback, a throwing encode, a rejecting flush) becomes `PaintedVideoEncoderLostError`.
  - An encoder that dies while the couple never left reads the plain failure line, never "while you were away".
  - The make is **not** resumed mid-stream with a fresh encoder: that would need an identical avcC and a keyframe at the join, which this path does not prove. The shape starts again from its first frame.
- **Guards** (each sabotaged red once, then restored):
  - `lib/countdown-video-stay.test.ts`: the frame loop (`runPaintedFrames`, now apart from the browser objects) and the phase reducer. Nothing is encoded while hidden and progress holds; it resumes on the same frame with every frame encoded once; a reclaimed encoder reaches the restart state within 2 s (a hang fails the test); "while you were away" only after a hide; Stop while paused leaves nothing waiting.
  - `lib/screen-wake-lock.test.ts`: acquire, the drop on hidden, re-acquire on visible, release, a late landing, unavailable and refused.

SPEC IMPACT: none beyond the owner's rule already written in DECISION_LOG 2026-12-07 "COUNTDOWN VIDEO" → "Staying on the page" (keep the screen on, pause when the page is left, restart the shape if the browser stopped it).
