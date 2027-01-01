## 2026-12-31 · fix(suppliers): the role decides who scans guests and sets the booth

- The guest scanner follows the event-day role: an event's crew, its Account Manager, a Shop Manager and the owner scan; the owner or a Shop Manager can switch one event on for anybody else in the team, under Hub, Crew.
- Whoever only looks reads one line in the camera's place, saying who scans and who can switch it on.
- The booth's poster and its words follow the same rule as the day's lists.
- Nothing changes for guests: a claim stays made, and a second scan still reads that it was claimed.
- A booked coordinator whose hosts haven't opened the event yet reads so where they land, on the chat and on Details; and Details names them as the coordinator.
- Database: migration `20271417500465_the_role_scans_the_guests.sql`; function bodies, no row changes. The app works before it.

SPEC IMPACT: None.
