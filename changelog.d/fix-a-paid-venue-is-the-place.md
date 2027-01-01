## 2027-01-01 · fix(venues): a hand-added venue with a logged payment is the event's place

- The owner's rule of 20 Oct (a supplier the hosts added by hand is booked once a payment is logged) now also answers "where is this event": the event's pages, its maps, the Save the Date, the prints and the reminders, the hosts' Details, and the booked suppliers' pages and lists.
- Worked out at each read, never stored. A payment taken back, or one the supplier says never arrived, brings the typed place back. "Enter your own" still wins.
- The payments come inside the read that is made anyway; no page makes one more.
- Booked suppliers are told when a payment logged, removed or refused changes the place.

SPEC IMPACT: None
