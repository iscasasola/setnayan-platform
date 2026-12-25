## 2026-12-25 · fix(money): a first payment sent again is counted once, and its booking is never stuck

When a supplier said the first payment never arrived and the couple logged the same money again as a separate payment, “The payment stands” on the disputes page confirmed both: ₱7,000 counted as ₱14,000. Closing it as “It did not arrive” instead would have left the booking without its first-payment mark.

Now the later payment becomes the first payment. `/admin/disputes` shows it, offers one button (“Count the later payment”), and the booking carries on exactly as when a payment stands. While the supplier has not answered the later one, the case waits. The supplier can still confirm the first record, before or after the ruling. With no later payment, both rulings are unchanged.

The Setnayan fee does not move: the same charge, amount, status and due day, compared row by row with the old functions. Migration `20271394998510`; guard `tests/db/a-first-payment-sent-again-is-counted-once.db.test.ts`.

SPEC IMPACT: None
