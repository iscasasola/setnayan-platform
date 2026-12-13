## 2026-12-11 · fix(security): a re-booking quote is priced or declined only by the shop it is addressed to

The supplier's re-price and decline actions for Reusable Locked Bookings now take the acting shop from the caller's own shop (`fetchOwnVendorProfile`), require a managing role there (`canManageVendor`: owner or admin), and require the request to be addressed to that same shop. They no longer take the shop from the request row, which other parties to the request can also read. The supplier's inbox of re-booking requests is scoped the same way. New: `apps/web/lib/reusable-bookings-vendor-gate.ts`, with unit tests in `lib/reusable-bookings-vendor-gate.test.ts`. The feature still ships dark behind `NEXT_PUBLIC_REUSABLE_BOOKINGS_ENABLED`.

SPEC IMPACT: None. Access rule only; no product behaviour change for the shop's own owner or admin.
