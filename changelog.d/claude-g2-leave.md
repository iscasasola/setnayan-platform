### fix(team): leaving a shop ends the event-day access that shop gave

- When a person's place on a shop's team ends, the event days that shop switched on for them and the crew passes it allowed end in the same step. This holds for a removal, a team vote and a person who takes themselves off.
- What another shop gave, and what the hosts gave, stays. A seat paused by the plan keeps its days for when it comes back.
- Coming back to the team does not switch the days on again; the shop does that per event. Rows that already exist are not changed.
- One migration. Test: `tests/db/leaving-a-shop-ends-its-event-day-access.db.test.ts`.

SPEC IMPACT: None.
