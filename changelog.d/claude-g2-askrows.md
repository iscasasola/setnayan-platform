## 2026-12-25 · fix(supplier): a verified shop can ask for a missing detail

- On a verified shop, a detail that was never filled in (owner, start year, phone, email, address, logo) showed an ordinary box that could not save. The row now reads "Ask to add", and Setnayan adds it, the same way a filled one is changed.
- An ask for a phone number, an email or a year says at once if what was typed cannot be one.
- "In business since" and the start date no longer take a date still to come.

Guard: `lib/a-verified-shop-asks-for-a-blank-detail.test.ts`.

SPEC IMPACT: None.
