## 2026-12-28 · fix(bookings): an agreed price changes only when both sides say yes

- From the shop's yes on, or once a payment is confirmed, the price of a booking with a shop on Setnayan is drawn as fixed on the hosts' page, with "Ask for a change" beside it. The other costs (transport, food, crew) still save.
- The database holds the same rule for a signed-in session, up and down. A booking with no price yet can still get its first one; suppliers the hosts typed themselves are not affected.
- A booking the hosts took back is booked again by a new yes of the shop.
- Migration `20271416650259_an_agreed_price_is_not_moved_from_the_browser.sql`: two triggers on `event_vendors`, no data changed.

SPEC IMPACT: None
