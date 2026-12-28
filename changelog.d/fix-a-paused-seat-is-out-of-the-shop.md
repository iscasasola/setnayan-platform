## 2026-12-28 · fix(suppliers): a paused seat is not in the shop until it returns

- The functions that ask which shop a person works for ask one rule, `current_vendor_ids()`, which knows whether their seat is paused. The shop's owner is in every one of them as before, and the seat has everything again when it returns.
- A new function that reads the team has to ask the same rule or give its reason; a test holds it.

SPEC IMPACT: None.
