## 2026-12-12 · feat(phase 8 · host 3): My Home and the event's Today wait on their own Ghost

Phase 8 · Host 3, from the board `build-sessions/phase8-layouts-2026-12-08/layout-home-dashboard.html` (owner answered all 49, 8 Dec). Only the loading states change. The shipped pages are the drawing.

- **My Home (`/dashboard`)** drew nothing while it read. It now draws `UnihomeGhost`, built from `Unihome`'s own CSS module:
  - the name line, grey;
  - "Yours", at once, with a grey tally;
  - a grey photo at the photo's own 210 px;
  - two grey rows;
  - the floating "Create an event" place, grey.
- **The event's Today (`/dashboard/[eventId]`)** drew the retired briefing strip, stat tiles, journey rail and boards. It now draws:
  - the real cover band;
  - the five-fact panel, with its words known and its figures grey;
  - "Needs you today" and grey rows.

  A child route that inherits the file keeps a grey title and grey rows, with no Today words.
- **"N coming"** on My Home and Today stays on `rosterStats().yes`, the Guests list's own counter. A new guard proves it equals the named reader `headcountForBasis(computeGuestStats(rows), 'attending')` over every kind of row that changes a count.
- **Guards:** `app/dashboard/(launcher)/my-home-waits-on-its-own-ghost.test.ts` and `app/dashboard/[eventId]/today-waits-on-its-own-ghost.test.ts`. Each was checked by breaking it on purpose.
- **Labs:**
  - `/dev/unihome-lab?loading=1`
  - `/dev/home-lab?view=loading` (`&on=child` for a child route)

SPEC IMPACT: None
