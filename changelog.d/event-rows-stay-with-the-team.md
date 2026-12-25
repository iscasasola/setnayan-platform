## 2026-12-25 · chore(events): an event row is read by its team

- A person's own session reads an event row when they are on its team. What invited people and samahan members see of an event already comes from the server.
- Hosts, coordinators, delegates, booked suppliers and admins keep everything they have. No page changes.

**Migration:** `20271396690412_event_rows_stay_with_the_team.sql`. It goes live after the app version that reads those rows on the server.

SPEC IMPACT: None.
