## 2026-11-29 · fix(maker): the camera drawing shows the event's own credits left (C3 follow-up)

C3 (#8554) took the hand-typed "150 credits left" off the Maker's camera drawing. The Maker read no Papic pool,
so the chip said "Credits left" with no number. It now shows the event's own count:
- The Maker page reads the pool in its `late` panels block with `readEventPoolStatus`. That is the same reader and
  rule Event services uses: a failed read is null, and an event with no pool is 0. The read starts with the block
  and is awaited at its end, so it adds no trip to the panels and none to the first screen.
- `MakerLate.papicCreditsLeft` carries it to the shell, the Maker context, the camera page, and then `CameraFace`.
- Until the panels arrive, or when the read fails, the chip still says "Credits left" with no number, never 0.

Held by `lib/event-services-says-credits.test.ts`. `the-day-toolbar-is-the-prototypes.test.ts` pins the new prop.

SPEC IMPACT: None. The owner's 22 Sep "credits" ruling and C3 (29 Nov) already cover the word. This shows the real
count where the approved camera prototype draws one.
