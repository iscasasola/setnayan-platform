## 2026-12-25 · fix(quotes): a shop's quote lists say "Cancelled" for older cancelled bookings too

- A booking cancelled before 25 Dec 2026 read "Cancelled" in the chat and on the quote's page, but the shop's own lists (the client's page and Quotes) still said "Accepted". All of them now agree.
- Nothing stored changes. An accepted quote waiting to be booked still reads "Accepted".

**Where:** `lib/cancelled-quote-lists.server.ts`.

SPEC IMPACT: None. Finishes choice 3 of 25 Dec 2026.
