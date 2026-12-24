## 2026-12-24 · fix(admin): Focus calls an item overdue by its own age, and the header count fits a phone

Found walking the admin side at 390 px.

- **Header count (every admin page):** it read "10 …" on a phone, because "overdue" did not fit. A phone now shows the warning sign and the number; the word is still there on a wider screen and in what a screen reader says.
- **Focus:** when one item in a list was late, every item in it said "Overdue", a message 22 minutes old included. Each item now goes by its own age against the same clock. An item that is not late can again be put off to tomorrow.
- **Focus row titles** run to two lines, so a payment's amount is no longer cut off ("… sent ₱2,0…").
- **Suppliers to verify:** the clock starts when the shop sends its papers, not when it uploaded the first one.
- A correction card reads "wants to change its HQ address" (it said "hQ address").
- Guards: `focus-urgency.test.ts`, `focus-opens-in-place.test.ts`, `the-sla-pill-lands-on-its-queues.test.ts`, `request-cards-say-it-plainly.test.ts`.

SPEC IMPACT: None.
