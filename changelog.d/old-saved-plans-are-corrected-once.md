## 2026-12-24 · fix(money): saved payment plans an earlier guest-list rise left behind are corrected, once

Owner, 25 Dec 2026: "Yes to all three". A one-time migration, for bookings whose price rose with the guest list before the saved plan
followed it (20271395237883).

- Corrects only a live, booked, accepted per-guest quote whose price the guest list moved and whose saved, uncleared
  plan adds up to less than the agreed total. Plans above the total, cleared plans, finished jobs, archived bookings and
  packages are left alone.
- Uses `plan_follow_quote_for_booking`: paid instalments keep their amounts, and the replaced plan is kept in the history.
- Nobody is notified. The deploy log gets counts only. Safe to run twice; one failing booking never stops the others.
- Guard: `apps/web/tests/db/old-saved-plans-are-corrected-once.db.test.ts`.

SPEC IMPACT: None
