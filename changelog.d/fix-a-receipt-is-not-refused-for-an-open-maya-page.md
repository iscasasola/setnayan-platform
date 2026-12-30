## 2026-12-30 · fix(pay): a bank receipt is never refused because of an open Maya page

A shop's booking fee can be paid by its owner or by a Shop Manager. A receipt says the money has left the bank already; an
open Maya page says nothing was paid yet.

- A receipt gives way only to another receipt. It is taken while the other person has a Maya page open, and it stays when
  the two are sent in the same moment. The Maya page keeps giving way to a receipt.
- The page still warns about an open Maya payment, and adds "Already paid by bank? Send your receipt".
- If the Maya payment arrives after that, it is kept beside the receipt and Setnayan's team decides which one stands.
- Whether a bill is one of the shop's is asked for that one bill, not looked up in a list that could be cut short.

Held by `lib/one-fee-one-payment.test.ts` and `lib/maya-settle.test.ts`.

SPEC IMPACT: None.
