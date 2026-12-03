## 2026-12-03 · feat(budget): the simplest Budget (owner-approved 3 Dec drawing + nine answers)

- A payment the supplier refused (`payment_refused_at`) no longer counts as Paid (`paidToVendorCentavos`, `computeEventMoney`); a waiting one still counts.
- Hosts may remove a mistaken payment until the supplier confirms it; `deletePayment` re-checks `vendor_confirmed_at` on the server.

SPEC IMPACT: None. Builds `prototypes/budget_simplest_2026-12-03/` and the DECISION_LOG 3 Dec "SIMPLEST BUDGET" row as approved.
