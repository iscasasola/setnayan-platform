## 2026-12-15 · fix(guest import): two guests who trade full tables are both moved

Found while building the Cale-Ice seat upload from the venue's chart (223 guests on 228 chairs, most tables full).

- **What broke:** the preview of an uploaded guest list accepts "A to Table 2" and "B to Table 1" when both tables are full, because it counts room after the whole file's moves. The writes then ran one guest at a time into an open chair (`assignGroup` never evicts), so neither could go first. Both were skipped, on every upload of the same file.
- **Fix:** `writeSeatMoves` (`lib/guest-import-seats.ts`) writes the accepted moves in the order that works: an open chair first; when a whole round seats nobody, two waiting guests trade through the seat plan's own one-transaction swap (`swapSeats`). Nobody is taken off a seat to make room. A guest who brings +1s does not trade and is counted as skipped, as before. A refused swap (a locked seat) leaves both where they were.
- **The action** (`app/dashboard/[eventId]/guests/import/actions.ts`) calls it with `assignGroup` and `swapSeats`. It still writes no seat row itself.
- **Guard:** `lib/guest-import-full-tables-trade.test.ts` (red on main: all 6).
- **Not changed:** the upload still sets a guest's table, not their chair.

SPEC IMPACT: none (the import's seat part now does what its preview already says).
