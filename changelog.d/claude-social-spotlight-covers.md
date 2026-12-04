## 2026-11-30 · fix(social): the Spotlight video posts go out with their cover as the photo [migration]

Owner, 30 Nov 2026: "Post the Spotlight cover images as photos". The "Cool Feature Spotlight" posts of the planned library are video posts (spotlight.mp4 with cover.png as its poster, no images). The flush has no video path, so they would have gone out as the branded card.

- `lib/social/library-import.ts`: `overlayVideoPosters` gives a video row its "Video thumbnail" as its one image. A video with no thumbnail is left alone, never given a guessed photo.
- `scripts/social/library-photos.ts --video-posters` keeps only those rows, writes the guarded UPDATE and, with `--upload`, puts the covers in the public media bucket.
- `20271370853725_social_spotlight_video_posters.sql`: 13 posts get their cover.png. The guard is the same as the photo back-fill's: only a row still `scheduled` with no media changes, so the 6 Dec "Plan any event free" post, already with Facebook, is left alone.
- Left out, not guessed: "Open your shop in three answers" (16 Dec). Its folder `batch-2/posts/2026-12-13-open-a-shop-in-three-answers/` is not in the handover. The nearest folder is "open-a-shop-two-steps", which has different copy.
- Tests: `lib/social/library-import.test.ts` (the overlay) and `tests/db/the-spotlight-videos-post-their-cover.db.test.ts` (each UPDATE lands, the guard holds, a second run changes nothing).

SPEC IMPACT: None
