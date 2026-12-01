## 2026-12-01 · feat(supplier five tabs D2): Shop › Business and Shop › Promote match the drawing

Owner, 1 Dec. Drawing `prototypes/supplier_five_tabs_2026-12-01/` @ bd61aa71, frames shop-business and shop-promote.

- **Business:** under the carousel, the drawn rows Booked ("N events this month") · Portfolio ("N photos opened this week") · Track record.
  - Booked comes from the carousel's funnel reader (`fetchVendorFunnelTotalsResult`), counted from the first Manila day of the month.
  - Portfolio comes from the photo-view ledger the Toolkit graph reads; that read is now one shared `readPhotoViewDays`.
  - A refused read says "Couldn't read".
- **Promote:** the drawn 3-row list: My QRs · Prints · Gifts.
  - Each row raises its existing section in the one full screen.
  - Old `#my-qrs`, `#prints` and `#gifts` links, and a code page's "Print it", still open the right one.
  - Share your work stays under the list.

SPEC IMPACT: None. Builds the approved drawing as drawn.
