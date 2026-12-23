## 2026-12-24 · fix(papic): the last card of "Add from your phone" says what really happened

A 360 px walk of a guest adding phone photos after the day, on a local copy with a photo store told to fail.

- **"1 added to … Memories"** was said the moment a photo joined the phone's queue, over the camera's own "Not sent · 1 on this phone". It now says the photos are **going to** Memories; the line under it still says they show as each one sends.
- When nothing could be kept, it says **"Nothing was added."**, not "0 added".
- A **photo** that failed was called a video that "couldn't be cut". Photos and videos are counted apart.
- The queue, the retry, the prices and the 30-day rule did not change.
- 🔒 `app/papic/guest/_components/the-phone-sheet-says-what-was-sent.test.ts`

SPEC IMPACT: None.
