## 2026-12-24 · feat(privacy): a job to move older guest selfies to the private bucket

- Adds an owner-run job that moves guest selfies stored before 2026-12-23 to the same private storage new ones use: `apps/web/scripts/migrate-guest-selfies-to-private.ts`, with its rules in `apps/web/lib/guest-selfie-private-move.ts`.
- Each file is copied, checked, repointed, and only then removed from its old place. A stop at any step leaves the selfie showing, and the job can be run again.
- The default is a dry run that prints counts only. Files no guest record names are counted, never deleted.
- The job has not been run. No migration and no change to any screen.

SPEC IMPACT: None. It finishes the storage change made on 2026-12-23.
