## 2026-12-28 · fix(bookings): a shop's yes is given to the price it was shown

- Every place a shop can agree to a booking (Today, chat, client page) sends the price it showed. If the price on the booking is another one by then, nothing is booked: "The price changed to ₱X since you opened this. Please check it and answer again."
- The comparison is made in the database, in the same transaction as the yes. A page that was already open goes on as before.
- Migration `20271416650260_the_yes_is_given_to_the_price_that_was_shown.sql`: one new function, no data changed.

SPEC IMPACT: None
