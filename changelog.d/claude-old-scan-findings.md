## 2026-12-26 · chore(ci): the full-history secret scan knows the old findings

Since the full checks on `main` run on a schedule (PR #9378), the secret scan there reads the whole history instead of the newest commits, and fails on 23 old findings. Each was read: product codes, taxonomy and tour keys, a column name, made-up test and lab tokens, and four values that were redacted in May 2026 and replaced since. They are listed in `.gitleaksignore` by commit, file and line, so anything new still fails.

SPEC IMPACT: None.
