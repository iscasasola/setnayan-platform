## 2026-12-20 · fix(supplier): the "service complete" card says what is true, and waits for the event day

Supplier-side walk, round of 20 Dec 2026 (owner: "keep going… you do not ask decisions from me").

- **The card no longer waits for ever.** The supplier's client card said "Waiting on the couple (auto-confirms after 7 days)" with no end: the 7-day confirm is derived from time by `reviewState` and by the database's review gate (cron-free on purpose) and is never written, and the card read only the stored column. The card now reads the same derivation (`lib/supplier-completion-card.ts`): inside 7 days it waits; after 7 days it says the couple didn't answer and their review is open. Nothing new is written.
- **A review that is already open is said.** After the 30-day fallback (PR #9145) the card still said "Mark your service complete … then their review opens". It now says the couple's review is already open, and the notice the couple gets on a late mark no longer says "to unlock your review".
- **Not before the event day** (owner, 20 Dec 2026, "whatever you recommend"). Before the event's Manila day the card shows "You can mark it complete from the event day." with no button, and `vendorMarkServiceComplete` refuses too (`?completed=early`). An event with no date is not held back.
- **"Your next move" after the couple confirmed** said "Awaiting confirmation … (auto-confirms after 7 days)". It says "Delivery confirmed".
- **The lock day is the Manila day on the marketplace path too** (`lib/booking-payment-plan.server.ts`). It used the UTC day, so a lock between midnight and 8am Manila dated the plan a day early. A date boundary only: no amount, share or rule changes.
- **Guard:** `lib/supplier-completion-card.test.ts`.
- **Server actions:** no new export. No migration. No email.

SPEC IMPACT: None. The 7-day confirm and the 30-day fallback are unchanged; only where they are read and said.
