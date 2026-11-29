## 2026-11-29 · refactor(booked): the last 35 copies of the booked set read the one reader (C2 follow-up)

C2 (#8554) moved the eight copies the 27 Nov walkthrough named to `lib/booked-status.ts`. Its guard found 35 more
copies of the same four statuses (`contracted · deposit_paid · delivered · complete`) and held them in a list that
could only shrink. All 35 now read the leaf:
- exported names (`COUPLE_SIDE_BOOKED_STATUSES`, `CONFIRMED_LOCK_STATUSES`, `CONFIRMED_BOOKING_STATUSES`,
  `IMPACT_LOCKED_STATUSES`, `FAVORITE_BOOKED_STATUSES`, `SUPPLIER_BOOKED_STATUSES`, `WHERE_BOOKED_STATUSES`,
  `COMMITTED_BOOKING_STATUSES`, `GIG_BOOKED_STATUSES`) keep their names and are built from `BOOKED_EVENT_VENDOR_STATUSES`;
- private sets are `new Set<string>(BOOKED_EVENT_VENDOR_STATUSES)`;
- inline `.in('status', […])` filters spread the leaf;
- inline `[…].includes(x)` tests, and the emcee script gate in `script-actions.ts`, ask `isBookedStatus`.

None differed: every copy held the same four statuses and meant "a real booking". Nothing a person sees changes.
The guard `lib/booked-is-one-set.test.ts` drops its list of exceptions and now fails on any copy outside the leaf.

SPEC IMPACT: None. This is an internal one-reader cleanup (CLAUDE.md §4, "Booked = `BOOKED_EVENT_VENDOR_STATUSES`").
