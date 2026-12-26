## 2026-12-26 · fix(payment options): the primary option changes in one step

- Making another option primary checks it first and moves the mark in one database step. A failure leaves the old one primary. An option clients can't see can't be primary, and the page says so.
- Removing the primary option asks which one takes its place, or says plainly that none is left.
- A new account number takes numbers, spaces and dashes only, and the page says why it refuses. Saved numbers are not touched, and a long one is refused, never cut.
- When clients can no longer see the primary option, its card says so in one line, with the switch beside it. Nothing is picked for the shop.
- A refused save shows plain words, and a long account name wraps.

SPEC IMPACT: None.
