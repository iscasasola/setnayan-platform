## 2027-01-01 · fix(schedule): with only a month known, the Schedule says the month

- While an event has a month and no day, the Schedule heads its moments with the month. The first moment asks for its date; a later one starts on the day the others stand on.
- Chapters whose time is not set stay in the list while the event has no day.

SPEC IMPACT: None.
