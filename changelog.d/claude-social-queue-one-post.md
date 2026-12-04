## 2026-11-29 · feat(admin): Social queue shows one post at a time, with a 3-week grid to jump · Autopublish switch never ends on the error page

The owner approved prototype `social-queue-proto`, Option A, on 29 Nov ("OK, build it"). It is built on the shipped surface `app/admin/studio/_surfaces/social-queue-surface.tsx`. No second page.

- **One post is the page.** `social-queue-one-post.tsx` shows a Facebook-style preview: the caption with "See more", and the photos in a CSS scroll-snap reel with an "n/N" counter.
  - ‹ › and the arrow keys step through the posts.
  - The actions sit above the preview and keep the shipped confirm texts: Post now, Edit copy…, Move…, Pull / Remove from Facebook, and Retry on a failed post.
- **The top line** holds:
  - the Autopublish switch, which saves on tap and asks first when turning ON
  - "First in line"
  - four count chips that filter the stepping: queued · held by Facebook · failed · no photo yet.
- **"Next 3 weeks" grid**, used to jump: photo tiles with a carousel count, dashed free slots, amber no-photo tiles, and the failed row on top.
- Published, Announce, Evergreen, Manual and Autopilot settings stay as they were, reached by a link row at the bottom.
- **NEW: Move…** moves a post to a free slot, or swaps it with another post. Rules (`governor.ts` `moveTargetRefusal` / `swapRefusal`, `fb-queue.ts` `movePost`):
  - only real slots
  - never onto a taken slot, except as a swap
  - never before `publish_after` or `hold_until`
  - a post Facebook holds is taken back first, and the next flush hands it over again
  - a slot race (23505) is refused in plain words.
- **NEW: Add photo**, on a post with no photo. It is a presigned upload to the admin-only root `social-posts/<post>/` (`ADMIN_ONLY_UPLOAD_ROOTS`), then `setPostPhoto`.
- **No new server action.** Move goes through `postSocialPostNow` (`op=move|swap`) and Add photo through `updateSocialPostBody` (`op=photo`). The budget stays at 1240 exports.
- **Fix: turning Autopublish OFF saved, then showed "Something on our end didn't work."**
  - `updatePublishSettings` now takes posts back from Facebook within a 20 s budget (`withdrawAllWithin`, which never throws).
  - The flush now runs in `after()`, so it no longer runs inline.
  - The page always redirects with the saved flash. If Facebook did not give some posts back, it adds a line naming them.
  - A refused delete whose Graph message says the object does not exist counts as withdrawn only when a complete Page listing also shows the post is gone (`goneFromFacebook`). `graphCaller` keeps no error code, and the same message is used for permission faults, so the check is conservative.
- Guard: `lib/social/the-queue-shows-one-post-at-a-time.test.ts`. Lab: `/dev/social-queue-lab` (dev only).

SPEC IMPACT: None. This is the admin console only, built to the owner-approved prototype. No schema change.
