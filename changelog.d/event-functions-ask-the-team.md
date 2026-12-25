## 2026-12-25 · fix(events): event functions ask who is calling

- Functions that work on one event now ask the same question the event's own pages ask: a host or coordinator of it, the supplier the row belongs to, or an admin. What they do is unchanged.
- Moving the programme follows the rule the app already states: the host, someone given schedule editing, the booked coordinator, or an admin.
- A review's receipt is worked out by the review itself, the same way for every writer.
- Two lookups with no signed-out caller are no longer open signed out.
- New database test runs each function as every kind of person on an event; a new function that opens on membership alone fails it.
- Migration `20271397536124`. The app works the same before and after it.

SPEC IMPACT: None.
