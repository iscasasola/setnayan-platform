## 2026-12-23 · fix(supplier): the chat head and the payment rows keep their dates on a small phone

Supplier walk 4, at 360 px.

- Chat head: the event date and the guest count were sliced ("December 12,", "Planning for ~"). The avatar steps aside under 400 px and a piece too wide for the row wraps.
- Clients › Money: a payment row's due date no longer ends in "…"; the line takes a second row.
- The client card's money meter says "₱0 received of ₱190,000"; it said "received of ₱190,000".
- Clients on a wide screen: beside To collect, Overdue or Schedules the right column said "No clients here yet"; it says "Pick a client from the list to see them here."
- Guards: `lib/the-chat-head-never-cuts-the-name-or-date.test.ts` (updated), `app/vendor-dashboard/customers/a-due-date-is-never-cut.test.ts`.
