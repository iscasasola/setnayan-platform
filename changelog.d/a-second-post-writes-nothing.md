## 2026-12-30 · fix(money): a payment or an order sent twice is written once

- A first payment to a supplier sent twice at the same moment is recorded once. The second one reads that it is saved, or which amount is already there, and the held date stays held.
- A supplier payout marked paid twice at the same moment is paid once, with one notice.
- A shop that presses twice to buy a seat, an add-on, a branch renewal, a Papic pack or gifts lands on the same unpaid bill. A bill with a receipt, a reference or a code on it is never reused.
- A booking cancelled twice at the same moment tells the shop once.

SPEC IMPACT: None
