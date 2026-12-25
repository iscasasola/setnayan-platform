## 2026-12-25 · feat(fees): a late-confirmed credit comes off the bill the shop already has open

Owner, 25 Dec 2026: "Yes to all three" — "Late fee credit: if you approve a shop's credit late, take it off the bill they
already have open." Amends builder's call 4 of "A PAID BOOKING FEE CARRIES OVER" (24 Dec) for an admin's confirmation only.

- When an admin confirms a booking is off, the paid fee comes off that shop's open, unpaid booking fee bills: the oldest
  due first, then the next, and what is left waits for the next new fee.
- Never a paid bill, nor one with a payment sent, a Maya page open or a dispute being checked. The bill is locked first,
  then looked at. A bill with a code, a gift or a hand-set amount is left alone too, and so is a top-up.
- A bill that reaches zero closes as a new fee does when a credit pays all of it: paid, no cash, the day held.
- The confirm box says which bills it comes off and what is left before the admin presses; the audit row records it.
- The shop's bill says what came off and why; a bill paid in full reads "Paid by credit", not "Cancelled".
- Rates, the minimum and the maximum are unchanged. A refund still takes back only what was not used.

SPEC IMPACT: None.
