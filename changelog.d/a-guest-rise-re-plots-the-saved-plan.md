## 2026-12-24 · fix(money): a booked price that rises with the guest list takes its payment plan with it

A booked per-guest quote rises as guests are added. The booking's total and the quote rose; the payment plan saved at
booking did not (₱44,000 total, ₱35,000 plan). The couple's payment plan and "next payment", and the supplier's payday,
"to come in" and client page, all read that plan.

- Migration `a_guest_rise_re_plots_the_saved_plan`: `quote_follow_guest_count` now moves the saved plan of each booking
  whose total it moves. The plan reads the quote's own schedule row for row: the rise goes on the same unpaid row (its
  Final balance) or on the new one the quote added. A plan of another shape takes it on its last unpaid instalment; with
  every instalment paid, a new Final balance. Paid instalments keep their amounts; the plan it replaced is kept, and the
  couple's plan says "Price changed ₱35,000 → ₱44,000 · plan updated". A failure here never undoes the price.
- An accepted change keeps its own split (`plan_replot_for_booking` is not touched).
- Unchanged, compared with the old body: which quotes follow and when, the new total, the quote and its schedule, the
  chat line, and the Setnayan fee (charges, orders, amounts, due day).
- No booking is changed when this lands. One already out of step is corrected the next time its price moves.
- Guard: `apps/web/tests/db/a-guest-rise-re-plots-the-saved-plan.db.test.ts`.

SPEC IMPACT: None
