## 2026-12-27 · fix(budget): a package is counted once

A payment that was logged on a line of a booked package now counts on the package's main line, where the price is. Budget, Home, the supplier's page and the shop's page say the same "paid" and "still owed". The payment itself stays where it was logged. Without such a payment every figure is as before.

SPEC IMPACT: None
