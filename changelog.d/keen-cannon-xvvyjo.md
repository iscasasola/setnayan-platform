## 2026-12-04 · fix(papic): the camera keeps cool while it is open

The owner reported the phone overheating with the Papic camera open (4 Dec 2026). The owner chose three safe fixes, and photo quality stays the same:

- **≤30 fps live view.** The shared camera hook (`usePapicCamera`) now asks for `frameRate: { ideal: 30, max: 30 }` and keeps the 2560×1440 `ideal`. A camera that refuses the `max` (OverconstrainedError) is asked once more with the `ideal` alone (`openPapicStream`, `lib/papic-camera-stream.ts`).
- **The camera rests while the page is hidden.** On `visibilitychange` → hidden, or `pagehide`, a clip that is recording is stopped the way its time cap stops it, so it is saved. Once the clip has closed (its poster is the last live frame), the stream's tracks stop. The camera opens again through the hook's own path when the page is visible, with the same facing, lens, zoom and tapped focus point, and there is only ever one stream. The upload queue keeps sending meanwhile. Both the guest camera and the supplier camera use this. No new screen or words: the page shows its shipped "starting" state on the way back.
- **The plain look (ORIG) draws no live filter.** The live `<video>` reads the new `liveViewFilter`, which is `none` for ORIG. The saved photo still runs the exact ORIG pass (`applyPapicStyle`), and the other looks keep their preview. This also fixes the "zero CPU" comment.

Held by `lib/papic-camera-stream.test.ts`. The heat drop was not measured on a real phone.

SPEC IMPACT: None
