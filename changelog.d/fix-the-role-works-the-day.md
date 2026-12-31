## 2026-12-31 · fix(suppliers): the team role decides who changes the day's lists

- A Helper sees the event day as it is and changes nothing there, unless the shop switched them on for that event: no ticks, counts, scores, sets, issues, updates or notes. One line says who makes the changes, and no switch or button stands there that can't be used. Event Crew keep changing the lists of the events they are given.
- Account Managers and Branch Managers choose which tools are on for their own clients' events. Everybody else on the team sees which are on.
- Somebody who also sits on the event's own side keeps what that seat gives.
- A set that didn't change says so.
- Database: migration `20271417500464_the_role_works_the_day.sql`; row rules, four helper functions, and one line of the function that starts the next part. No row changes. The app works before it.

SPEC IMPACT: None.
