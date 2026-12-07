## 2026-12-05 · feat(supplier offline): part B — the doors say a held day

#8284, split in three (owner, 5 Dec): A the database and the server engine · **B** the doors (this PR) · C the phone.

- Expo mode (owner 2026-11-24, team-clash rule 1 — "only the holder can book them"): when the database refuses a booking on a day a teammate holds (`date_held`, from part A), every door says so instead of "try again". The couple reads the closed-day sentence at every booking door (never who or why: `couplesWordsForBookingRefusal`); the supplier's yes reads "A teammate is holding this date for expo mode…", and the calendar reads "Held by a teammate for expo mode".

SPEC IMPACT: None. Builds the 24 Nov expo-mode ruling; no product decision changed.
