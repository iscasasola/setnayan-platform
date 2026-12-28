## 2026-12-28 · fix(booking fees): a rejected payment leaves the booking fee bill open to pay again

- When a payment for a booking fee is rejected, its bill stays open. Before, the bill was closed although the fee was still owed, and there was no page left to pay it on. Customers' orders close as before, and a bill of a booking that already ended closes as before.
- The shop reads the reason on Today, on the bill and on the payment page, and the whole amount is to pay again.
- The admin's Reject says which of the two happens.

SPEC IMPACT: None
