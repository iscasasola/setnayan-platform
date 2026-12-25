## 2026-12-24 · fix(money): a booked price that rises with the guest list takes its payment plan with it

A booked per-guest quote rises as guests are added. The booking's total and the quote rose; the payment plan saved at
booking did not (₱44,000 total, ₱35,000 plan). The couple's payment plan and "next payment", and the supplier's payday,
"to come in" and client page, all read that plan.

- Migration `a_guest_rise_re_plots_the_saved_plan`: `quote_follow_guest_count` now calls the shipped
  `plan_replot_for_booking` for each booking whose total it moves, as the claimed per-guest follow and an accepted change
  already do. Paid instalments keep their amounts; the plan it replaced is kept, and the couple's plan says "Price
  changed ₱35,000 → ₱44,000 · plan updated". A re-plot that fails never undoes the price or refuses the guest list.
- Unchanged, compared with the old body: which quotes follow and when, the new total, the quote and its schedule, the
  chat line, and the Setnayan fee (charges, orders, amounts, due day).
- No booking is changed when this lands. One already out of step is corrected the next time its price moves.
- Guard: `apps/web/tests/db/a-guest-rise-re-plots-the-saved-plan.db.test.ts`.

SPEC IMPACT: None
