## 2026-12-26 · test(db): the papers' due day is counted in working days

- The test expected seven calendar days, which is only true for papers sent on a weekday. It now counts the five working days themselves, so it passes on any day. No app or database change.

SPEC IMPACT: None.
