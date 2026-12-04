## 2026-12-04 · chore(ci): the Maker's first-load budget is 508.5 KB

Owner, verbatim: "Raise to 508.5 KB". Main measured 508.2 KB against the 508 KB ceiling. No single PR crossed it: five PRs each read 507.7–508.0 KB on their own base, and together they landed 0.2 KB over, so "bundle size check" failed on every PR after them. `MAX_MAKER_FIRST_LOAD_GZIP` is now 508.5 KB, with the owner's words beside it.

SPEC IMPACT: `DECISION_LOG.md`: new row "MAKER FIRST-LOAD BUDGET RAISED TO 508.5 KB" (2026-12-04).
