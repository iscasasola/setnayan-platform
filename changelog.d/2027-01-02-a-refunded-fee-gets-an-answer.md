## 2027-01-02 · feat(booking-fee): a refunded booking fee is forgiven or billed again

- When an admin gives a whole booking fee back while the booking goes on, the refund box asks "Forgive it" or "Bill it again". "Bill it again" makes one new bill for what was given back, due in 7 days.
- A part refund leaves the fee paid. Over the two-admin amount, the second admin reads the choice in words and approves it together with the refund.
- Fees owed lists the refunded fees. An answer can be changed until the new bill is paid, and each change is logged.
- SPEC IMPACT: None
