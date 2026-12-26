## 2026-12-26 · fix(budget): a booked supplier reads the total you agreed

A booked shop with an agreed total could show the starting price on its own card instead, and what was still owed followed that. The agreed total now stands, with any agreed change on top. The hosts' own lines draw the total and never add to it or replace it.

- Decided once, in `buildVendorPricingLookup`, for the Budget ledger, the event snapshot and the supplier's own page.
- A supplier still being considered keeps the listed price as an estimate. Package bookings and bookings with no agreed total are unchanged.

SPEC IMPACT: None
