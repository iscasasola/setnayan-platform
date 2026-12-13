## 2026-12-08 · fix(ci): the nine reported required checks can no longer be stranded

Measured on #8881 (head 4d33e4f7ec): the merge API said "9 of 13 required status checks are expected" while every check was green. The nine names `scripts/ci-report-checks.mjs` posts (secret scan, migration timestamp guard, bundle size check and the six `lint *` checks) were check runs created through the API. GitHub filed them into the commit's first github-actions check suite (auto-merge.yml's), and a later `labeled` or `ready_for_review` run of that workflow superseded the suite, so branch protection stopped reading them. Only a new commit cured it.

- `scripts/ci-report-checks.mjs` now posts each name as a **commit status** (`POST /statuses/<head sha>`). A status belongs to no check suite, so no later run can strand it, and the newest status for a name wins. Same names, same GitHub Actions app (15368), no branch-protection change.
- `ci.yml`: the `guards` and `build` jobs get `statuses: write` instead of `checks: write` (the gate keeps `checks: write` for its own holds).
- 🔒 Guard: `scripts/lib/ci-shape.mjs` › `strandableCheckProblems`, run by `lint-ci-gate` and `scripts/ci-gate.test.mjs`. It fails any script or workflow that creates check runs through the API, except the `typecheck + lint` holds in `scripts/ci-gate.mjs`, where a real job of that name stands behind every hold. It also fails if the reporter stops posting statuses or a report job loses `statuses: write`.

Not changed: the draft hold and the superseding-run deferral of `typecheck + lint` (#8524, #8252).

SPEC IMPACT: None.
