## 2026-12-25 · fix(quotes): a cancelled booking's quote says "Cancelled", and the couple can ask that shop again

- After a couple cancelled a booking its quote still said "Accepted · not booked yet", with nothing to press. Both sides now read "Cancelled", in the chat and on the quote's own page.
- The couple gets "Ask this shop again". It is the existing ask: the same conversation, the same Suppliers list, and one message that names no price. Pressing twice does not post twice.
- The old accepted price cannot become a new booking. Cancelling retires the accepted quote, so the deposit, the payment plan and the Book button no longer read it, and the shop sends a new quote. It is also retired when a shop comes back onto the event, which covers bookings cancelled before this.
- Accepted and not booked yet is not cancelled: while a pick of that shop is still on the event the quote stands, also when the same shop is added again or one of its two picks is taken off. A quote accepted after a booking was undone is a new one.
- A booking that still stands, or one being asked for, is never touched. A quote replaced by a newer one still says "Replaced by a newer quote".

**Where:** `lib/cancelled-quote.ts`, `lib/cancelled-quote.server.ts`; guard `a-cancelled-booking-says-so-on-its-quote.test.ts`. No new server action and no migration.

SPEC IMPACT: owner 25 Dec 2026, choice 3 of 4.
