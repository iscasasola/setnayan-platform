## 2026-12-23 · perf(ci): the database tests build the database once, not 750 times

The owner asked to cut the automated checks and said "Build cut 1".

- Every `tests/db/*.db.test.ts` file replayed all ~2,130 migrations into its own database. That was about two thirds of all CI minutes (measured 21–22 Dec 2026).
- `test:db:ci` now replays them once per shard, for real, and each file opens its own private copy. On a laptop: about 26 s to replay, about 1 s to open a copy.
- The real replay still runs first in every shard, so a migration that cannot apply is still red. Calls with options (`only`, `auditSkips`, …) still replay for real.
- A missing or out-of-date copy is an error, never a quiet rebuild. `a-copied-database-is-the-real-one.db.test.ts` compares the copy with a real replay: settings, roles, grants, RLS, functions, triggers, constraints, sequences and row counts.
- Opening a copy left a Postgres "startup is still going" timer repeating, so a test file that never closed its database passed and then never exited. The timer is now off for every test database, and a test fails if an open copy ever keeps a process alive again.
- DB replay goes from 10 shards to 4. No test was removed, and the required checks keep their names.
- Running one db test by hand is unchanged.

SPEC IMPACT: None
