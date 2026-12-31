## 2026-12-31 · fix(hub): Event Crew open the days they were given

- The Event Hub, its live page and the lists of the shop's days show a member of the Event Crew the days the shop gave them. In the place of another day stands one line: who can switch it on.
- The database asks the same question for the event brief, the run of show, the shot list, the songs, the tools, the guests' numbers and the chat of the day (migration 20271417500469).
- A tool pressed on a page that was open when the switch went off gives the same line. Today tells "no event day ahead" from "no event day yet".
- When it can't be read, the page says so and shows nothing.
- The owner, its managers, a Helper, Marketing and the hosts see what they saw.
- The app and the migration can go live in either order. App first: a crew member sees the days they were given and the one line for any other. Migration first: the same days, and until the app follows, another day's page may say it couldn't be loaded.

SPEC IMPACT: None.
