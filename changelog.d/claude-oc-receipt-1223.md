## 2026-12-23 · fix(receipts): a receipt dated after today's Manila day is flagged — no future slack

Owner decision, 23 Dec 2026: "yes to all" (the receipt-window recommendation).

- **What changed:** `receiptPaidOnToLog` (`lib/payment-receipt-read.ts`) no longer allows one day of future slack. Since 20 Dec the window is measured from Manila's day, so the slack that covered Manila vs UTC had nothing left to cover. A receipt dated after today's Manila day is now treated as a misread and not stored as `paid_at` (the caller keeps today).
- **Unchanged:** the 60-day age window, every amount, fee, status and approval rule.
- **Guards:** `lib/a-payment-is-dated-the-manila-day.test.ts` now expects tomorrow's date to be flagged, and has a new test for the edge just before and after Manila midnight plus a source check that the slack term is gone. `lib/the-receipt-is-read-not-typed.test.ts` updated the same way.
- **Server actions:** no new export. No migration. No email.

SPEC IMPACT: DECISION_LOG 2026-12-23 row (owner "yes to all").
