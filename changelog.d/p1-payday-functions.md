## 2026-12-24 · fix(payments): the payday functions pay a plan down by the money, not by the instalment's number

- **What was wrong.** `vendor_payday_installments` and `clear_vendor_payment_plan` knew a paid instalment only by a confirmed payment that names it. A booking made from an accepted quote logs payments that name none, so the database said ₱0 of a confirmed ₱7,000 had come in. PR 9301 made the app count it; the database still did not.
- **The fold, in SQL.** `settle_plan_installments` is the twin of `settleInstallments`, and `plan_settlement` runs one booking through it. Both payday functions read it. Same columns, same rows, so the app reads them the same before and after the migration.
- **"Mark payment cleared"** opens when confirmed payments cover the plan, also when one payment covered two instalments. A small payment that names an instalment no longer passes for the whole of it in the database either.
- **Admin, Booking fees, "Suppliers to review".** A payment the supplier refused is left out of the payments summed there, and does not by itself make a booking count as booked.
- **Not changed.** The functions that re-split a plan after a price change (`plan_replot_for_booking`, `change_ask_paid_seqs`, `apply_dropped_offer`, `quote_follow_guest_count`) still know a paid instalment by its number. They have previews in the app that must move with them.

Migration `20271394938812`. No data is changed, no price, no fee. Guards: `tests/db/payday-pays-the-plan-down-by-the-money.db.test.ts` (19 named cases and 400 made-up ones, the database against the app) and `lib/admin/suppliers-to-review.test.ts`.

SPEC IMPACT: None.
