## 2026-12-28 · fix(booking fees): a bill something was already sent for says so everywhere

- Once a shop sent its payment for a booking fee, Today no longer lists the bill as a task, and Clients, Money and the fee list say "Payment sent. We check it within 24 hours." The list's total counts only what is still to pay.
- The locked event screen says the same instead of "Pay". It stays locked until the payment is checked.
- When we ask for a clearer receipt, the bill and the payment page say why, ask for the receipt alone and open where it is uploaded. Before, they asked for the amount again.
- When what was sent could not be read, the lists say so and lead to the bill, not to the payment page.
- A payment page that sends somebody back for their receipt opens on that step.

SPEC IMPACT: None
