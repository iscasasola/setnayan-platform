### fix(booking): a finished event keeps its date when a booking code is claimed

- A booked QR carries the date agreed with the supplier and sets it on the event. Once the event is over, a code for another day is now refused in plain words: nothing is booked, the event's date stays, and the code stays unused.
- A code for the event's own day, and any code on an event still ahead or still running, works as before. The hosts can still change the date themselves on their own page.
- On an event of several days, a code dated after its last day is refused in plain words too: nothing is booked and the dates stay.
- The claim page says which of the hosts' events are over and does not offer them for a code with another date.
- "Over" is the clock the rest of the app uses: 06:00 at the venue on the morning after the last day. An event dated only to a month or a year is over once that month or year has passed.
- No price, fee or grant changes. Test: `tests/db/a-finished-event-keeps-its-date.db.test.ts`.

SPEC IMPACT: None.
