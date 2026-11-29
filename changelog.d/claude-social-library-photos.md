## 2026-11-29 · fix(social): restart Facebook from post 1 on 1 Dec, every planned post carries its photos

Owner, 29 Nov 2026: everything that went out on Facebook that day was deleted there; restart from the first post of
the opening series, with the planned multi-photo carousels. Controller's default restart day: Tue 1 Dec 2026.

- `20271368532360_facebook_restart_1_dec.sql` (data only): inserts post 1, "What is Setnayan? 1 of 5 · Introducing
  Setnayan" (never in the library CSV; `librarySourceRef('2026-11-27', 'morning')`, 9 slides), pulls the 30 Nov
  Bonifacio Day greeting (its day is gone), and resets + re-times 13 rows: posts 1→5 at 08:00 on 1–5 Dec, the planned
  08:00 post of 2–5 Dec to 14:00 the same day, the three evening posts of 28–30 Nov to 14:00 on 6, 7, 8 Dec, the
  "First public post" announcement to 1 Dec 14:00. The reset is withdrawFromFacebook's shape (status `scheduled`,
  `facebook_post_id` NULL, the withdrawn Facebook leg). A sent row is reset only if it went out on 29 Nov (all deleted
  on Facebook by the owner); a site auto-post on a target slot gives way as in `slotClashLosers`; a slot held by a
  planned or sent post is never taken. Does nothing after 1 Dec 07:50 Manila. Idempotent.
- `20271369013241_social_library_photos_from_27_nov.sql` replaces the unmerged, never-applied
  `20271368089090_social_library_photos.sql`: the same guarded UPDATE, now generated `--from 2026-11-27` (816 posts,
  1,497 images) and sorted after the restart, so its `status = 'scheduled'` guard matches the reset rows.
- `lib/social/library-import.ts`: `LIBRARY_EXTRA_POSTS` / `extraPostImageUrls` (post 1's photos, shared by the
  migration test and the upload). `scripts/social/library-photos.ts` uploads them with the CSV's; `--upload` still
  sends only files not already in the bucket at the same size.
- Tests: `tests/db/facebook-restarts-from-post-1.db.test.ts` (the 1–8 Dec schedule, reset fields, photo counts,
  one post per slot, idempotence, the 1 Dec cut-off); `the-planned-posts-carry-their-photos.db.test.ts` follows the
  new file.

SPEC IMPACT: None
