## 2026-12-30 · fix(schedule): a shop's planning steps are its own

- A supplier's list of planning steps is made of the steps that shop added itself. The hosts' list is as it was.
- Whoever coordinates the event reads its planning steps on their own seat, while that seat is on and has the schedule; a step with an amount follows the same rule as other amounts.
- Database: migration `20271417500480_a_shops_planning_steps_are_its_own.sql`; row rules only, no row changes.

SPEC IMPACT: None.
