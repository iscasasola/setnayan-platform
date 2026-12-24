## 2026-12-24 · fix(money): a payment sent again is counted once

- A supplier says a payment never arrived; the couple sends it again and the supplier confirms the new one. The first stayed in the admin queue, and "The payment stands" on it confirmed both: ₱7,000 counted as ₱14,000 and ran into the next instalment (proved by a DB test on the old function).
- The database now refuses that ruling when the payment was sent again (same amount after the refusal, or the same instalment when it cannot hold both), confirmed or still waiting. It changes nothing and answers `paid_again`. "It did not arrive" still closes the first one.
- The queue says which later payment took its place and hides "The payment stands". The couple is no longer told to send again a payment they already sent again.
- Not changed: who may settle, the supplier's own confirm (if both truly arrived they confirm the first themselves), the first-payment dispute, prices, fees.

Migration `20271394152610`. Guards: `tests/db/a-payment-sent-again-is-counted-once.db.test.ts`, `lib/admin/payment-sent-again.test.ts`.

SPEC IMPACT: None.
