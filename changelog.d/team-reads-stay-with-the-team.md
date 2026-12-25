## 2026-12-25 · chore(events): the event team's tables share one team rule

- The remaining working tables of an event now ask one shared "on the event's team" helper.
- Hosts, coordinators, booked suppliers, delegates and admins keep everything they have. No page changes.
- A notice and an order stay on the event the server wrote them for; a person still marks a notice read and cancels their order.

**Migrations:** `20271395699583_event_team_reads_stay_with_the_team.sql`, `20271396681229_own_rows_keep_their_event.sql`.

SPEC IMPACT: None.
