## 2026-12-08 · feat(countdown video): a photo the couple already has is caught before it is uploaded (Event Ultra)

The controller's brief of 8 Dec 2026. Every new pick for the countdown video is checked in the browser before anything is sent or any credit is spent.

- **Already in the 60:** "Already added — photo 12". The photo is not added. A photo picked twice in one go is not added twice.
- **Already in the event's Papic library:** "You already have this one". The default is "Use it (free)": the library's own photo joins the countdown, with no upload and no credit. "Upload anyway (1 credit)" reads its price from `countdownPhotoCost()`.
- **A look-alike** (a burst shot, a light crop): "Looks like photo 12", with **Keep both** (the default) or **Remove**. Nothing is removed unless the couple chooses to.
- **A photo that could not be checked** is uploaded like any new one. A failed check never blocks a photo and never calls it a copy.
- **The library could not be read:** the page says so, and never claims there are no matches.

**One hash, both sides.** The pure core of `lib/perceptual-hash.ts` now lives in `lib/perceptual-hash-core.ts`: `phashFromLuma` (32×32 luma → DCT → 63 bits) and `hammingDistance`. It was moved unchanged, and the server file re-exports it, so no server caller moved.
- The server still feeds the core from sharp, and its tests are unchanged and green.
- The browser feeds it from a canvas (`lib/photo-phash-browser.ts`): EXIF applied, halved down to 32×32, with sRGB luminance in linear light (the same grey as sharp's `.grayscale()`).
- The browser and server hashes of the same file are within 0–8 bits: identical for 263 of 438 corpus files, and within 4 bits for 95%. The same 32×32 block always gives the same hash.

**Thresholds, measured.** In `lib/countdown-video-dupes.ts`, in Chromium, on 34 real-stories photos with 10 edits each, burst frames from 16 clips, and 1,225 pairs of different photos:
- `DUPE_SAME_MAX_BITS = 6` together with `DUPE_SAME_MAX_FINE = 4` (‰, from a 64×64 grey block):
  - every re-encode, resize, WebP, 320 px AVIF thumb and EXIF-rotated copy reads as same (34/34 each);
  - burst frames 0.5 s and 1 s apart read as look-alikes (16/16 each); 0.25 s apart, 6 of 16 read as same;
  - +12% brightness: 27 same, 7 look-alike.
- `DUPE_LOOKALIKE_MAX_BITS = 14`:
  - a 3% crop reads as a look-alike for 33 of 34, a 6% crop for 23 of 34;
  - different still photos: 561/561 different;
  - different clip frames: 119/120 different.
- The pHash alone cannot tell a burst shot (≤ 4 bits) from a re-save (≤ 4 bits). The grey block does.

**The library read.** `readCountdownLibrary` reads the event's newest `COUNTDOWN_LIBRARY_CHECKED` (300) Papic photos, as the couple (RLS):
- only photos that are shown, clean and still have their original;
- each is printed from its thumb and drawn from its original.

It is one more read in the page's single `Promise.all`.

**Guards.** `lib/countdown-video-dupes.test.ts` has 6 tests, each sabotaged red once:
- the shared core and the browser grey;
- an exact copy, a resized + re-compressed copy, a turned copy and a hard re-compress are caught;
- different photos are not merged, and a light crop is a look-alike;
- "already added", picked twice, the library, and a failed print that is always new;
- a library match spends 0;
- the named thresholds.

`countdown-video-credits.test.ts` test 4 now pins the upload's own `onAdded` after its record.

SPEC IMPACT: None — this builds the controller's duplicates brief (8 Dec 2026) inside the shipped countdown video. The thresholds and their measurements are in `lib/countdown-video-dupes.ts`.
