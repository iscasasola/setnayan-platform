## 2026-12-30 · feat(bookings): a booking with a confirmed payment ends by two people

- Either side can ask to end a booking that has a confirmed payment, with a reason the other side reads. The other side agrees or not within 3 days; after that, or after a no, Setnayan looks at it. No date is freed and nothing changes before that.
- No step ends a booking by itself, and no screen says that money comes back: what was paid is settled between the two sides.
- After a full refund the shop is asked once whether the booking is over.
- An unpaid booking fee of a booking that ended this way is on hold until an admin says whether the booking is off: then it closes, or it is due again 7 days later. The amount never changes. While it is on hold the pay page, the Maya button and the code box take nothing for it, and when that cannot be checked they ask for nothing; the receipt of a bank transfer already sent is still taken.
- Admin: asks to end a booking stand above the reports on Force majeure; fees on hold have their own section on Booking fees.
- The lists on both sides read "Booking ended" where they read that an ask was taken back.
- An ended booking reads as ended on every list, in the chat and in the Budget, and leads on: find another supplier, ask this shop again, report a problem.
- Migration 20271417500482.

SPEC IMPACT: None
