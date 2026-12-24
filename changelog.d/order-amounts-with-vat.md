## 2026-12-25 · fix(budget, documents): a Setnayan order shows the same VAT-included amount everywhere

- Orders showed a couple's Setnayan order with VAT (₱1,120) while Budget and Documents showed it without (₱1,000).
- Every page where a couple reads a Setnayan order amount now uses one function, `orderTotalShown`, which is the figure Orders has always printed: Budget (rows, Agreed, Paid, Still owed and its export), Documents, Details, the event's Today, recent activity, renewals, and the list shown before deleting an event.
- Display only. Prices, what is charged, stored amounts, receipts and tax records are unchanged. Supplier amounts are not Setnayan orders and are not touched.
- The rate is the one in the platform settings. While it is 0, both figures are the same.

**Where:** `orderTotalShown` in `lib/orders.ts`; guard `a-setnayan-order-reads-the-same-everywhere.test.ts`.

SPEC IMPACT: owner 25 Dec 2026, choice 4 of 4.
