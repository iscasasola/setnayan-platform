## 2026-12-24 · fix(payments): a payment the supplier confirmed keeps its amount in the database too

The app refuses to change or remove a confirmed payment (owner, 3 Dec 2026). The database did not: on a local copy, as the couple and straight through the API, a confirmed ₱7,000 became a confirmed ₱30,000, and the row could be deleted.

Migration `20271392884131`: a trigger on `event_vendor_payments` that refuses a session's change to the amount, the day or the booking of a confirmed payment, and its removal. The supplier's and Setnayan's own functions, the server, cascades and an admin's session are not stopped. No data is changed.

Test: `apps/web/tests/db/a-confirmed-payment-keeps-its-amount.db.test.ts`.

SPEC IMPACT: None.
