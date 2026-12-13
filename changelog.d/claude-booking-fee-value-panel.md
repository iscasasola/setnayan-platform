## 2026-12-12 · feat(booking-fee): What booking here gets you

Owner 9 Dec (DECISION_LOG "BOOKING FEE — ALL NINE RECOMMENDATIONS APPROVED"; plan #8939 § 8 item 6, drawing B and "A on a computer").

- **The row.** The booking ask on the supplier's customer card (and in chat) gains one row: "What booking here gets you · See what opens with this booking". On a phone it opens the shared `Sheet`.
- **On a computer.** The customer card draws the panel open in a right column beside the ask; no sheet, no row.
- **The words are data** (`lib/what-booking-here-gets-you.ts`):
  - the owner's seven points of 20 Sep, in his order, each with what opens today ("By plan" on Papic and the story);
  - "With the booking itself · No fee needed": a review that counts, the event joins your record;
  - the shipped free rule, read from `FEE_FREE_RULE`.
- **A free booking** reads "Open now", and row 5 leaves out "Add your finished work" (the credits it needs are not granted, plan § 4).
- **Guard:** `lib/what-booking-here-gets-you.test.ts` (five tests; sabotaged once by swapping rows 3 and 4, red, restored).
- **Lab:** `/dev/booking-ask-lab?s=requested&beside=1` draws the computer layout. Screenshots in `build-sessions/booking-fee-value-panel/`.

SPEC IMPACT: None. It builds § 8 item 6 of the approved plan as drawn.
