## 2026-12-29 · perf(papic): the photo safety check and the face blur run about 30 times faster

- The safety check and the face blur now use the WebAssembly engine the app already ships for face matching. On an M1 Pro one check went from 1,434 ms to 45 ms.
- Every photo is still checked as often as before, with the same model and the same limits. 48 of the site's own pictures: the same verdict on both engines, scores equal to 0.000003.
- One shared picker (`lib/tf-server-engine.ts`), so one tool can no longer move the others back to the slow engine. If WebAssembly fails, the old engine takes over.
- Guard: `lib/tf-server-engine.test.ts`.

SPEC IMPACT: None (same rules and verdicts, faster).
