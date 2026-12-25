## 2026-12-25 · fix(ci): the saved test database and the real replay share one clock

- Some migrations seed a row only while its time is still to come, so two replays minutes apart could differ by one row and fail the comparison.
- The saved copy now records the clock it was replayed on, and the replay it is compared with runs on the same one. The comparison itself is unchanged.

**No migration.**

SPEC IMPACT: None.
