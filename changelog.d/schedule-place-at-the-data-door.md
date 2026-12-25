## 2026-12-25 · chore(schedule): a part's place is not on the public read

- The place typed on a schedule part is hidden until a guest replies. The pages already did this; the public read of the schedule now leaves the place columns out too.
- Hosts, coordinators and booked suppliers read places as before, and a guest who replied still sees them on the event page.
- Apply only after the change in `live-schedule-reads-on-the-server.md` is live.

**Migration:** `20271395100841_schedule_places_are_not_on_the_public_read.sql`.

SPEC IMPACT: None. Finishes the "hidden until a reply" choice of 25 Dec 2026.
