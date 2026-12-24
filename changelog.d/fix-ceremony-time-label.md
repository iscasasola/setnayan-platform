## 2026-12-24 · fix(event-settings): the Ceremony time box follows the event type

Event settings showed a "Ceremony time" box under the Date for every event type, and Event Details a "Ceremony" row. The box writes the Schedule's ceremony block, so for a type whose program has no ceremony it would add a "Ceremony" item that program never had.

- **No ceremony in the program, no box:** debut, birthday, gender reveal, corporate, graduation, reunion, travel and the other generic types. If the host has put a ceremony in that Schedule themselves, the box comes back for it (an anniversary with a renewal of vows reads "Renewal of vows time").
- **A ceremony in the program, in its own words:** a christening's box reads "Baptism time", a wake's "Funeral service time", a tournament's "Opening ceremony time". The Event Details row says "Baptism", "Funeral service"…
- **Weddings:** unchanged ("Ceremony time"), and so is a row from before `event_type` was filled.

One rule decides it (`lib/ceremony-time-label.ts`), and its test checks the list against each type's seeded program, so a new program with a ceremony can't be missed. The dev home lab's typed Event settings (`?type=`) asks the same rule.

SPEC IMPACT: None.
