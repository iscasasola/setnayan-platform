## 2026-12-31 · fix(vendors): a supplier the hosts added themselves keeps the changes of both hosts

- Two hosts can have the same supplier's record open. A save now writes only what was changed on that sheet; everything else stays as the other host left it.
- When both changed the same thing, the later save stands and one line says what it replaced.
- The payment plan is saved whole. A payment with money on it is never changed by a sheet that was opened before that money was logged.
- When the price moved while a plan was being typed, both stay, and the sheet says the payments no longer add up.
- The workspace's costs, service details and contact card follow the same rule. Adding an amount from a chat or a quote no longer touches the crew.

SPEC IMPACT: None
