## 2026-12-14 · feat(papic): a Snippet clip is never shorter than 3 seconds — an early stop records on to 3 s

Owner ruling, 14 Dec 2026: "Do not allow stop button until 3 seconds, or when pressed stop, will continue up to 3 seconds?" We took the second: it continues.

- **The rule.** `MIN_CLIP_MS` (`lib/papic-snippet-take.ts`) goes from 1000 to 3000. A stop asked for in the first 3 s is never ignored and never a cancel. The clip keeps recording and stops by itself at 3 s (`clipStopWait`). This covers a tap on stop and a hold (`SNIPPET_HOLD_MS`) let go early. It also covers a photo-mode hold-to-record let go early.
- **A stop before the recorder starts** (the mic is still answering) is now held, not dropped: that take records its 3 s once it starts, then stops. Only the page going to rest (`onRest`, `stopRecording('rest')`) still drops a take that never started.
- **What the guest sees.** A thin cream arc inside the clip ring fills over the clip's first 3 s, then fades. It is one CSS `stroke-dashoffset` animation whose duration comes from `MIN_CLIP_MS`, with no per-frame state. The camera carries `data-floor` ('filling' / 'stopping' / 'asked').
  - An early stop dims the STOP square. The clip ends as the arc completes.
  - After 3 s, stop is instant, as before.
  - The shutter's label reads "Finishing the snippet" while it waits.
  - Reduced motion: no sweep. The clip still stops at 3 s.
- **Credits.** No pricing change. A minimum clip is measured at a little over 3 s, so it rounds up to 4 s and costs 5 credits (the ≤ 6 s band). The 2-credit and 3-credit bands can no longer be reached from the camera.
- **Tests.** `app/papic/guest/a-snippet-press-records.test.ts` pins the 3 s floor, the held early stop and the arc. `the-camera-tab-is-the-camera.test.ts` and `lib/papic-camera-stream.test.ts` follow the new stop timer and `onRest` call.

SPEC IMPACT: The minimum Papic Snippet clip length went from 1 s to 3 s (owner ruling 14 Dec 2026, "continue up to 3 seconds"). An early stop records on to 3 s instead of stopping sooner, and a minimum clip now bills 5 credits. This needs a row in the corpus DECISION_LOG.

Billing: a clip's measured length may run up to 250 ms (`PAPIC_CLIP_MEASURE_GRACE_MS`) past a second mark and still bill as that mark, so the 3 s floor clip bills in the 3-second band, not the 6-second one. Bands and points unchanged.
