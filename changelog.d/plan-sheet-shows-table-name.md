## 2026-12-13 · fix(guests): the Plan's open table is titled with the name the table shows

A live walk of F (#9013) on the test event found that tapping a table in the Plan's view opened a sheet titled
"Table 1", while the plan and the guest list call the same table "Barkada". The sheet read the raw row label
(`lookTableUnit.label`); every other word that names a table reads `nameOf`. The sheet now uses the same rule
as the list's table cards: one table → `nameOf(lead)`; a joined unit → its unit label. Held by a new assertion
in `apps/web/lib/the-plan-opens-to-look.test.ts`.

SPEC IMPACT: None
