## 2026-12-30 · fix(admin): an order that was given back comes to zero in the revenue total

- Admin › Money, "Revenue, all time": a refund was taken off while the sale it gave back was not counted. The sale is counted now, so a full refund comes to ₱0 and a part refund to what was kept.
- Refunded orders are counted apart ("1 paid order · 1 refunded") and no receipt is missed for them.

SPEC IMPACT: None
