## 2026-12-25 · fix(money): a price change re-splits only the money still open

A first payment on an accepted quote names no instalment, and the four functions that re-split a plan when its price moves knew a paid instalment by that name alone. A ₱7,000 first payment, paid and confirmed, became ₱9,000 when the price rose from ₱35,000 to ₱45,000; a plan part-paid by ₱3,000 went on asking ₱7,000 after the price fell to ₱5,000; a counter could take the price under what was paid.

`plan_replot_for_booking`, `change_ask_paid_seqs`, `apply_dropped_offer` and `quote_follow_guest_count` now read the shared settlement fold, and so do their previews in the app (`planMoney` and `quotePlanMoney` in `lib/plan-payments.ts`). A covered instalment keeps its amount, a part-paid one never goes under what it holds, and only the open part moves. With nothing paid, every split is what it was.

Migration `20271395100597`; guard `tests/db/a-price-change-reads-the-money.db.test.ts` (each function on paid in full, part-paid, unnamed and refused; the old bodies shown to fail; the preview equal to the result). The payday test gained the proof that it fails on the old functions.

SPEC IMPACT: None
