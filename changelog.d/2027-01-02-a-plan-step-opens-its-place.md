## 2027-01-02 · fix(event): a step of the plan opens its place, and the day after reads as the day after

- Today's plan rows carry a button to the place where the step is done ("Open Budget", "Open Guests", "Find suppliers"). A step done outside the app says what to do. A helper gets a button only for a part open to them; the others keep the plan's own address.
- An event whose hosts know only the month ("Aug 2027") says so in Schedule, and its plan is counted back from the first day of that month. Weddings still count from their day.
- The budget step is "Set your budget": it is open only while no budget is set, so it says nothing of an estimate.
- After the celebration the guest list no longer asks to send invitations or to nudge. Requests to join still wait for an answer.
- Home after the day counts every booked supplier, a hand-added and paid one included.

SPEC IMPACT: None
