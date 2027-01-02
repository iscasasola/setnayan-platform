## 2027-01-02 · fix(event-hub): a rehearsal's time is never the guests' arrival

- A part planned for an earlier day (a rehearsal, portraits the evening before) led the programme, so its time was printed under the event's own date on the cover and as the arrival on the ticket, the reminder email, Me, "doors open" and the hosts' own rows. All of them now read the programme from the event's day on (`fromTheDay`, `lib/guests-arrive.ts`).
- Setting the guests' time in the Mood Board no longer moves the rehearsal.
- Nothing changes when the event has no known day, or no part on or after it yet.

SPEC IMPACT: None.
