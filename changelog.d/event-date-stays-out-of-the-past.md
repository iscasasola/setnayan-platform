## 2026-12-12 · fix(events): an event with a shop booking keeps its date out of the past

The date door in the app already refuses a day that has gone by. The same rule now holds in SQL for an event with a booking with a shop, because the review rule reads the event date.

- Only a move INTO the past is refused. An earlier date that is still ahead passes, and so do admins and the server.
- "Past" follows the date's precision: a month after its last day, a year after 31 December.
- With a booked shop, an exact date is not widened to only a year that is already under way.
- The refusal says why in plain words, and the date form shows it.
- Test: `tests/db/an-event-with-a-shop-keeps-its-date-out-of-the-past.db.test.ts`.

SPEC IMPACT: None. Same rule as `eventDateRefusal` (lib/events.ts).
