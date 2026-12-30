## 2026-12-30 · fix(suppliers): a Shop Manager opens and pays the shop's booking fee

- A Shop Manager opens the booking fee of the shop they manage and pays it the way its owner does: BDO receipt or Maya.
  The bill stays billed to the owner, and only the owner may dispute it or use a code on it.
- One bill, one payment: while one of them has sent a receipt or opened a Maya payment, the other reads who and when, and
  has nothing to pay. The server refuses it too, also when both press at the same moment.
- The owner gets one notice, in the app, when a Shop Manager sent the payment. Setnayan's note on a receipt goes to its
  sender alone.

Database: one migration (`20271416650410`), one added read rule. It changes no data, and it goes in before the app.

SPEC IMPACT: None.
