## 2026-11-30 · fix(social): a post moved onto a slot is handed to Facebook in the same step

On 29 Nov the catch-up migration moved five posts at 05:11 Manila. The hand-off to Facebook is cron-free and runs on a visit, but only admin pages and a filtered supplier view ran it. Nobody opened one until 12:25, so the 10:00 post missed. Owner OK 29 Nov ("yes"), "Go" 30 Nov.

- **The front page `/` runs the social flush** (`app/(hub)/page.tsx`), like its other cron-free jobs. The 10-minute claim keeps it cheap. Guarded in `app/home-carries-the-cron-free-jobs.test.ts`.
- **Move, Add photo, Retry and a new announcement hand over at once.** `handOverNow` in `app/admin/social-queue/actions.ts` clears the throttle and runs the flush right after the response. Post now already flushed in the same request. No new server action.
- **A migration that moves posts is followed by a visit.** `deploy-prod.yml` visits the front page right after `db push`, and the step never fails a deploy. From now on, a migration that moves posts must also clear `social_publish_settings.last_flush_at`.
- Guard: `lib/social/a-moved-post-is-handed-over-in-the-same-step.test.ts`.

Not in this PR:
- Autopublish OFF ending on the error page was already fixed by #8556 (5de6048, live). It is guarded in `the-queue-shows-one-post-at-a-time.test.ts`.
- The post photos were already attached on prod by `20271369013241` (816 of 883 queued planned posts).

SPEC IMPACT: None
