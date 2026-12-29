## 2026-12-29 · ci(auto-merge): the hold label always wins over arming

**A PR created with `do-not-auto-merge` could still be armed.** `gh pr create --label` fires `opened` (its payload may
not carry the label yet) and `labeled` together, so the arming and disarming jobs raced. On PR 9648 the disarm found
nothing to disarm and the arming landed in the same second. The arming job now reads the PR's live label, title and
draft state just before arming and again just after, and disarms if a hold is there. If the PR cannot be read, it is
never left armed. `lib/hold-label-actually-disarms.test.ts` runs the shipped script against a fake `gh`.

SPEC IMPACT: None. CI only.
