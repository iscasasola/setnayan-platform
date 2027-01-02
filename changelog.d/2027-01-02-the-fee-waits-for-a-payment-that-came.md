## 2027-01-02 · fix(booking-fee): the due date waits while the first payment has not arrived

- When a shop says for the first time that the hosts' first payment never arrived, the booking fee has no due date.
- It is due 7 days after the hosts record the payment again, or after Setnayan decides that it arrived. When the shop says itself that it arrived after all, it has the days that were left, at least 2.
- A second answer on the same booking moves nothing until Setnayan decides. The amount never changes.

SPEC IMPACT: None
