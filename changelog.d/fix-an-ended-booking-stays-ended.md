## 2027-01-01 · fix(bookings): an ended booking stays ended when a payment is logged

- A booking that ended keeps its payments on record. One more payment written down later no longer books that supplier again; a real yes does.
- The app and the database name what ends a booking with the same words, and a test holds the two lists together.

SPEC IMPACT: None
