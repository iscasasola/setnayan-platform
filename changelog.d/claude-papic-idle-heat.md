## 2026-12-05 · fix(papic): the idle guest camera holds no mic and blurs nothing over the picture

Owner, 5 Dec: the guest camera "still getting warm" idle in the viewfinder after #8754 (30 fps cap + rest while hidden).
Two idle costs were still running:

- **The mic was open the whole time.** `openPapicStream` always asked for audio, so an idle viewfinder held a live
  microphone. The guest camera now opens its stream with no mic (`usePapicCamera({ soundForClipsOnly: true })`); a clip
  opens the mic for its own length (`openClipSound`, inside `startRecording`) and lets it go in the recorder's `onstop`.
  The press is still claimed at once (REC badge, flag); a stop that lands before the mic answers drops that take. A
  refused mic records without sound, as before. The supplier camera keeps sound on its stream (unchanged).
- **`backdrop-blur` over the live video** (grid / flip / zoom pill, kwento invite, seat save-account line): the GPU
  re-blurs those regions on every camera frame. Removed; the ink behind them is a step deeper so the text stays legible.

Already right and now fenced: the MediaRecorder and the 100 ms tick exist only in `startRecording`; no
requestAnimationFrame loop; the QR detect loop runs only while tagging. Guard:
`apps/web/lib/the-idle-papic-camera-does-nothing-per-frame.test.ts`.

SPEC IMPACT: None
