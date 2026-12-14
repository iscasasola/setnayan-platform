## 2026-12-14 · fix(papic): after a shot, the camera's work leaves the page's thread

Owner, on an iPhone, 14 Dec: after the FIRST photo every button stopped answering "for a moment". Measured in Chromium with the lab camera (`/dev/papic-camera-lab`, a 1440×2560 fake camera, CPU throttled 4×): the mode_a face pass was ONE page-thread task of 2–6 s (face-api's first real read builds the landmark and recognition nets' WebGL programs; the blank-frame prime does not cover them), and every shot also paid a full-frame read-back, encodes and MediaPipe on the page.

- **Face pass → a Web Worker** (`lib/face-embed.worker.ts`). Same face-api.js build and weights from `NEXT_PUBLIC_FACE_MODEL_URL`, same `detectAllFaces().withFaceLandmarks().withFaceDescriptors()` read, same 128-d vectors and subject centre. TF.js runs on WebGL in the worker where the browser allows it, else on its CPU backend. The prime and the camera's model download (`warmFaceEmbedOffThread`) go there too. The page reads faces only where the worker cannot (no OffscreenCanvas), and then only after the guest has left the page untouched for 3 s. mode_b still never computes a vector.
- **Develop → the develop worker** (`developShotOffThread`). The frame goes over as an ImageBitmap. The worker makes the person outline (MediaPipe in the worker; its plain rules now live in `lib/papic-person-mask.ts`, no 'use client'), the mode_a clean copy (only when asked, under the Mode-A gate), the look, Retro's stamp, the full JPEG and the small copy. Qualities and sizes are unchanged. The page no longer does a full-frame `getImageData`, `putImageData` or `toBlob`, and the capture canvas is no longer `willReadFrequently`.
- **Upload copies → a copy-maker worker** (`lib/papic-upload/pieces.worker.ts`). Same thumb, tile and display sizes, qualities and mark (one painter, `paintMarkArt`). The original is never sent there.
- **Fallbacks:** every worker path keeps the page-thread code it replaced, for browsers without OffscreenCanvas in a worker.
- **Tests:** new guard `lib/papic-upload/the-shot-leaves-the-page.test.ts`. The face-mode gate and selfie-is-quick pins are updated to the new path.
- **Not verified:** iOS Safari itself. Measured in Chromium only.

SPEC IMPACT: None. A performance fix: the same photo, copies, vectors and privacy line; only the thread changes.
