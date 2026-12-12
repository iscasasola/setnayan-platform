## 2026-12-12 · fix(reviews): the review screens open a review exactly when the database takes it

`reviewState` (`lib/completion-handshake.ts`) counted "30 days after the event date" for every booking. The review rule in SQL counts it for a booking with a shop only once the supplier took part (said yes, brought the booking, sent a hand-over, or had a quote accepted). The screens could offer a review that was then refused.

- `CompletionFields.supplier_took_part` is now required, filled by one shared read, `withSupplierPart` (`lib/supplier-took-part.ts`). It costs no query until the event is 30 days past.
- Used by the review page, the booking workspace, the Suppliers list badges, the printed Reviews code, and the supplier's editorial gate (which answers "couldn't read" when the read is refused).
- A supplier typed by hand that is also booked as a shop: its review page goes to the shop booking's review page.
- Test: `lib/supplier-took-part.test.ts` compares the source list with the newest SQL definition.

SPEC IMPACT: None. The screens now follow the rule already in the database.
