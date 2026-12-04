## 2026-12-03 · fix(event-hub): a guest abroad reads the venue's time, with their own as a named second line

A guest in California read Kale & Ice's Event Hub schedule as "Ceremony · 10:30 PM". The list had switched every time to the phone's clock and said so only with "Times shown in your time".

- The Event Hub schedule (all three styles) now always shows the VENUE's time.
- When the viewer's clock differs, each moment gets a small second line: "10:30 PM your time · the day before" (or "the next day").
- The note names both zones: "Times in Philippine Standard Time · your phone is on Pacific Time".
- New readers in `lib/schedule.ts`: `viewerTimeLine`, `viewerDayShift`, `zoneName`. Guard: `lib/the-guest-abroad-reads-the-venue-time.test.ts`.

SPEC IMPACT: Event Hub schedule shows venue time first for guests abroad (owner 2026-12-03, "name it to the time zone").
