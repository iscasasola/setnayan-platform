## 2027-01-01 · fix(bookings): an ended booking stays ended when a payment is logged

- A booking that ended keeps its payments on record. One more payment written down later no longer books that supplier again; a real yes does.
- Nothing more is asked for on a booking that ended: its coming payments are left out of Today, the reminders, the calendar file, the finished rows on Today and "Remaining" on the supplier's page. The payment dates stay on record.
- A coordinator reads on the supplier's row how a supplier answered a new date. The hosts ask, answer and change the date; a coordinator is told so in the event's own words.
- The app and the database name what ends a booking with the same words, and a test holds the two lists together.

SPEC IMPACT: None
