## 2026-12-24 · feat(fees): a paid booking fee carries over when its booking is cancelled

- A booking fee a supplier paid on a booking that is cancelled now comes off that shop's next booking fee; anything left goes to the one after. It is never refunded as cash.
- Before the couple has paid the supplier it carries over by itself. Once the couple has paid, it waits until an admin confirms the booking is off (Admin › Fees owed › Paid fees). Once the event day has come nothing carries by itself.
- The couple's cancel deletes the booking row, which used to delete the paid fee record with it. The record is now kept.
- A payment already sent when the booking ends is no longer rejected: approved, it carries over; refused, the bill closes.
- A cash refund takes the unused carry back, so the same money is never given twice.
- Cancelling by deleting a booking now also re-opens the day its settled fee was holding on the supplier's calendar.
- Suppliers see it on the fees list, on the bill, and before they agree. Hosts and guests see nothing.
- Retired `resetBenchArrangement`: nothing called it, and saving an empty arrangement does the same. It frees the server-action slot the admin confirm needs (ceiling stays 1,252).
- Unchanged: the rates, the ₱50 minimum, the ₱100,000 maximum. No new emails.
- Migration `20271393921031_a_paid_fee_carries_over.sql`. Tests: `tests/db/a-paid-fee-carries-over.db.test.ts`, `lib/a-paid-fee-carries-over.test.ts`.

SPEC IMPACT: DECISION_LOG row for 24 Dec 2026 (carry-over: automatic before the couple pays, admin-confirmed after), implementing 9 Dec 2026 decision 6.
