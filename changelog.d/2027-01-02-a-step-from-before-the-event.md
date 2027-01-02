## 2027-01-02 · fix(plan): a step from before the event was made is never overdue

- A plan step whose day, counted back from the event day, fell before the event was made says no date and is never red. It keeps its place in the plan and is counted as a thing to do. Every other step is overdue once its day passes, as before.
- Read in one place, for every event type: Today, Schedule, the events list and the suppliers still to book.

SPEC IMPACT: None
