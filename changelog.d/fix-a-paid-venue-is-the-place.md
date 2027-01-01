## 2027-01-01 · fix(venues): a hand-added venue with a logged payment is the event's place

- The owner's rule of 20 Oct (a supplier the hosts added by hand is booked once a payment is logged) now also answers "where is this event": the event's pages, its maps, the Save the Date, the prints and the reminders, the hosts' Details, and the booked suppliers' pages and lists.
- Worked out at each read, never stored. A payment taken back, or one the supplier says never arrived, brings the typed place back. "Enter your own" still wins.
- A paid venue without an address or a pin does not push out a typed place that has one: guests keep the way there, and the hosts' Details says so. With nothing typed to find, its name is shown. A confirmed venue stands before one that only a payment books.
- A page asks for payments only where the hosts added a venue by hand and nobody is booked for that place yet. For every other event the guest page sends as many requests as before.
- A supplier who joined after being added by hand: when that booking ended (both agreed, Setnayan ended it, or a new date released it), the payment that stays on record no longer makes it read as booked, on any page.
- Booked suppliers are told when a payment logged, removed or refused changes the place.

SPEC IMPACT: None
