## 2026-12-27 · fix(bookings): a confirmed booking holds its day

- When a payment is confirmed, the booking's day is held in the supplier's calendar.
- A confirmed booking that never held its day gets it the next time the shop opens Today or the booking. On a day that is already full or closed nothing is held or cancelled: the shop reads why, with a button to that day.
- Taking a booking back gives the day back to the supplier, whoever on the couple's side did it.
- "Your date is held" is shown only when it is.
- Only a host is offered "Record payment"; a coordinator reads who can.
- "Cancel booking" is offered only where it goes through; where a payment is logged, the reason stands in its place.
- Migration `20271415938604_the_server_may_hold_a_day.sql` applies before the app.
- A date check that failed slowly is not asked again, so the answer comes sooner.

SPEC IMPACT: None.
