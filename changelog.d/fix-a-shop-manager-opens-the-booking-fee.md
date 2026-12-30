## 2026-12-30 · fix(suppliers): a Shop Manager opens and pays the shop's booking fee

- A Shop Manager opens the booking fee of the shop they manage and pays it the way its owner does: BDO receipt or Maya.
  The bill stays billed to the owner, and only the owner may dispute it or use a code on it.
- One bill, one payment: while one of them has sent a receipt or opened a Maya payment, the other reads who and when, and
  has nothing to pay. The server refuses it too, also when both press at the same moment.
- The owner gets one notice, in the app, when a Shop Manager sent the payment. Setnayan's note on a receipt goes to its
  sender alone.
- The list of booking fees shows the shop's fees to a Shop Manager, and says so when it could not be read.

A late or second Maya answer: the same payment told twice settles once. A second real payment on a bill that is already
settled is kept as its own payment, settles nothing, and Setnayan's team is told, so a person decides what happens to it.

Held by `lib/one-fee-one-payment.test.ts` and `tests/db/a-shop-manager-opens-the-booking-fee.db.test.ts`.

Database: one migration (`20271416650410`), one added read rule. It changes no data, and it goes in before the app.

SPEC IMPACT: None.
