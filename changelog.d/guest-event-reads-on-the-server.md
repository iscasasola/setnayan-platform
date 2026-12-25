## 2026-12-25 · chore(events): event reads for guests go through the server

- The account pages that show an event to somebody who is invited (My Home, the account switcher, Photos, Profile, Your Story, Alerts, receipts, samahan pages, the data export) now read it on the server, with only the columns each screen draws.
- The person's own session still decides which events are theirs. The screens show the same as before.
- The data export reads a person's own day requests and colour changes on the server too, so they stay in it after a seat changes.
- The alert bell asks one small route for its event names. The date wording moved to `lib/event-date-words.ts`, so browser components no longer import the event readers.

**No migration.**

SPEC IMPACT: None.
