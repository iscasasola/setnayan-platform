## 2026-12-28 · fix(suppliers): everybody on the shop's team reads the same days

- A day that is booked, held, closed or taken by a booking from outside reads so for every person on the shop's team: on the month, the day, Spaces, the chat's day line, the date check of the QR page and the phone calendar. Before, only the owner read all of them.
- A client of somebody else on the team keeps the day as "Another client", without a page to open.
- A day that could not be read in full says so and is never called free.
- A hall on a day the shop holds is not free any more, on the day and in Spaces.
- Only the owner and a manager open or close a day; everyone else is told it is held or closed, without the control.
- Migration `20271416650350`: three read functions for the shop's days and read rules for its open schedules. Safe to run twice; the pages read the tables as before until it is in.

SPEC IMPACT: None.
