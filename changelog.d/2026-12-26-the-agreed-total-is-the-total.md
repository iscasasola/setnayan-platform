## 2026-12-26 · fix(budget): a booked supplier reads the total you agreed

A booked shop with an agreed total could show the starting price on its own card instead, and what was still owed followed that. For a shop with no listed price, one small line of the hosts' own could become the whole price. The agreed total now stands in both cases, with any agreed change on top.

- Decided once, in `buildVendorPricingLookup`, for the Budget ledger, the event snapshot and the supplier's own page.
- On such a booking, "Add an extra" now says what it does: "Break down this price". If the lines add up to more than the agreed total, the page says so.
- A supplier still being considered, a supplier the hosts typed by hand, package bookings and bookings with no agreed total are unchanged.

SPEC IMPACT: None
