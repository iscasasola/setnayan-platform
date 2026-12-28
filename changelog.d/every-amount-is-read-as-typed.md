## 2026-12-27 · fix(money boxes): an amount is read as it is typed

- The shared amount row reads an amount as written. 2,500.50 stays 2,500.50 on quotes, counter-offers, payment plans, payments, refunds, receipts and agreed prices. A row that holds whole pesos says "Whole pesos only, please.", and an amount that could mean two things, like 2.500, is asked for again.
- A row that is only opened and left writes nothing.
- The budget, the tour, the onboarding budget, the claim screens and the price boxes of the makers read the same way.
