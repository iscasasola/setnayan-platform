## 2027-01-01 · fix(bookings): only a host cancels a booking

- A coordinator neither books nor pays (owner, 21 Nov 2026). Cancelling a booking is the same kind of act, so "Cancel booking" and "Change pick" are drawn for the hosts alone, and the server and the database refuse it for anybody else: "Only the couple can cancel a booking.", in the event's own word.
- A coordinator still adds suppliers to the shortlist, takes them off it, and changes a booked supplier's details.

SPEC IMPACT: None
