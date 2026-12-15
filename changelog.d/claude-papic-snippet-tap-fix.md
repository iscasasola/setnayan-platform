## 2026-12-14 · fix(papic): a Snippet press records at once, and a clip is never empty

Owner, 14 Dec 2026, on an iPhone (a wedding uses this camera on 18 Dec): "When I go to Snippet and press the shutter
… it still takes a photo momentarily and does not shift to snippet right away", and "That recording came back empty —
try again".

- **A tap in Snippet is a tap.** Snippet used the photo shutter's 260 ms tap/hold line, so an ordinary tap often
  counted as a hold and its own release stopped the clip it had just started: before the mic answered (the take was
  dropped, the button flicked to STOP and back) or a few frames after (iOS hands back an empty clip). Only a press held
  600 ms (`SNIPPET_HOLD_MS`) now stops on letting go.
- **iOS's own prompts no longer drop the take.** A pointercancel (the microphone "Allow" sheet takes the finger) used
  to stop a Snippet take mid-start; now a clip a tap started keeps running.
- **No photo in Snippet, by any path.** The press reads the mode at the press (`modeRef`, set the instant the guest
  picks it) and keeps it to the release; `capture()` refuses in Snippet; the keyboard "Take a photo" is off there; the
  digital 2× no longer scales the Snippet preview (a clip is the whole frame, so the picture no longer jumps when the
  press starts recording).
- **The recorder:** each take keeps its own pieces and start (a new take used to empty the clip still closing), MP4
  first, data in 1 s slices, `requestData()` before `stop()`, no clip under 1 s (`MIN_CLIP_MS`: an earlier stop keeps
  REC and lands at 1 s), a late final slice is waited for (400 ms) before the honest "came back empty" error, and the
  camera never reopens under a recorder that has not closed. Rules in `lib/papic-snippet-take.ts`.
- Guard `app/papic/guest/a-snippet-press-records.test.ts`; `the-camera-tab-is-the-camera.test.ts` 8 reads `pressMode`.

Not verified on a real iPhone (Chromium with a fake camera only).

SPEC IMPACT: None. The Snippet gesture is as approved (tap starts, tap stops, or hold and let go); the hold now needs
600 ms and a clip is at least 1 s.
