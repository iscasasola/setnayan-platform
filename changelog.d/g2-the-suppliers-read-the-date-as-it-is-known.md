### The suppliers read the date as it is known

- With only a month picked, a supplier reads "July 2027" on their client page, chats, contracts, billing, invitations and notices, never the first of the month.
- The first of the month no longer counts as a day somebody asks for, and no "tomorrow" email goes out for it.
- API (events, vendor leads, vendor bookings): `event_date` may now be empty, it is a chosen day or null; the new `event_month` ("2027-07") says the month.

SPEC IMPACT: None
