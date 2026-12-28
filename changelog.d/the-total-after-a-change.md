## 2026-12-28 · fix(bookings): a change to a booking is seen by both sides

After an accepted change order the chat and the payments card count from the total agreed now, on both sides. A change
the couple asks for waits on the supplier's Today and in the chat's Decisions, and the chat keeps a line for the ask and
for the answer. A later payment that waits for the supplier's yes is on Today and on Money.
- Only what a shop was asked and can still answer waits there: not a change or payment of a cancelled booking, and not what a host wrote on their own list before the shop took the booking. An answer on Today that did not go through is said there.
- A price lowered after it was paid reads the same on the shop's page as on the couple's; a quote with no payment days asks for nothing more once it is paid.
- In the week of the event, "Open" on a change in the chat opens its answer. Before, pressing it did nothing.

SPEC IMPACT: None
