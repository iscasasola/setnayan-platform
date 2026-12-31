## 2026-12-31 · fix(admin): the revenue total reads every order and what was really paid

- Money: "Revenue, all time" reads orders, booking fees, refunds and receipts to their end. When one doesn't reach its end, the page says so instead of showing a sum.
- A paid order counts what was really paid: an admin's price, or the price less a discount code, as its receipt does.
- A booking fee given back counts once, also when its own charge still stands at paid.
- App performance: a partly refunded order counts what was kept. A chart that got fewer rows than there are now says so.

SPEC IMPACT: None
