## 2026-12-26 · fix(event-details): the Reception rows follow the event type

Event Details showed two wedding rows on every event: a "Reception" time row, and a "Ceremony venue" + "Reception" pair under Venues.

- **Reception time:** shown only where the type's program has a reception (a wedding; a christening's "Reception / handaan"), or where the host put one in the Schedule. A debut, birthday, gender reveal, corporate event, wake and the rest have no such row.
- **Venues:** a two-person event (a wedding) keeps its Ceremony + Reception pair; every other type shows ONE "Venue" row, the same single venue Event settings already shows (`loadYourEvent`).
- **Weddings:** unchanged.

The rule sits beside the ceremony one (`receptionRowLabel`, lib/ceremony-time-label.ts); its test checks the list against each type's seeded program.

SPEC IMPACT: None.
