## 2026-12-26 · perf(ci): the full checks run on main every two hours, not on every merge

The owner asked to cut the automated checks and said "Build cut 2".

- Every merge started a full `ci` and `e2e` run on `main` and cancelled the one before it. On 25 Dec 2026: 68 merges, 54 `ci` runs cancelled part-way, about 5,800 job-minutes.
- A new workflow, `main-checks.yml`, runs for a few seconds on each merge and starts the full checks only when the last ones began two hours ago or more. They are no longer cancelled, so each one gives an answer.
- It goes red, once, when a full run on `main` failed. Those runs belong to a bot, so GitHub would otherwise email nobody.
- An hourly schedule is the backstop for the last merges of a day. It is not the clock, because GitHub runs schedules hours late.
- Pull requests are checked exactly as before. The required checks do not change.

SPEC IMPACT: None
