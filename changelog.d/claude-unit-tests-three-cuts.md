## 2026-12-26 · perf(ci): the unit tests stop doing the same slow work thousands of times

- `lib/strip-comments.ts` is rewritten for speed: about 8× faster with byte-identical output, compared over every ts/js/css/json/sql file in the repo and millions of random strings. Over half the unit test files call it, many over the whole codebase. On two samples of the suite it cut processor time by about 20%.
- `lib/opens-with-directive.ts` is the one linear check for a leading `'use client'` / `'use server'`. Seven guards carried a regex that backtracked for about 24 seconds on `lib/hub-draft.ts` alone, and got worse with every comment added to that file.
- The two Papic credit-metering tests moved from `lib/` to `tests/db/`, where they open a copy of the saved database instead of replaying every migration themselves.
- No test was removed or weakened.

SPEC IMPACT: None.
