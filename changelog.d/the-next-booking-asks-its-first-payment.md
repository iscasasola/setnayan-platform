## 2026-12-27 · fix(payments): the next booking asks for its first payment

- After "Not received", a supplier who is booked again asks for a first payment again. The earlier payment stays in the list.
- An event with only a payment that was not received can be deleted without waiting for that supplier.

SPEC IMPACT: None
