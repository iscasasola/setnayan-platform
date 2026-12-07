## 2026-12-06 · fix(ci): DB tests stop hard-coding an event on 2026-12-12

Follows #8794. Every `tests/db/*.db.test.ts` that created its event on a fixed `DATE '2026-12-12'` now floats it with
the clock — `(NOW() AT TIME ZONE 'Asia/Manila')::date + 60` — so no test's event turns into a past date on
2026-12-13, and no clock-relative row (a quote's `valid_until`, a deadline) can land after it. In
`the-deals-end-is-said-in-the-chat` the schedule and call times are built on the event's stored day, so the crew
card's exact `firstArrival` assertions still hold.

The `2026-12-12` strings left behind are each commented with why the date cannot matter: `every-change-keeps-its-history`
asserts the logged values and the formatted line exactly; `weddings-easier-series` pins `public.now()`; the two
schedule-seed tests only read labels (one never writes a row, the other's events have no date); one is chat text.

Proven, not guessed: the files were run with the process clock shifted (JS `Date` and PGlite's `NOW()` both
follow it) to +10, +60 and +400 days. Test-only.

SPEC IMPACT: None
