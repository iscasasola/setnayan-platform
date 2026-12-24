## 2026-12-24 · fix(admin): Suppliers to verify can be sent back from a phone, and six admin pages fit the screen

Found walking the admin side at 390 px.

- **Suppliers to verify:** pressing Reject, Demote or Founders verification on a phone opened its box off the left of the screen, so no paper could be ticked and no reason typed. The box now opens in the page, full width.
- **Look up › Shops** and **Suppliers to verify** no longer scroll sideways when a shop has a long name. The search box on Shops and Events is full height again (it was 17 px tall).
- **Receiving accounts** no longer runs past the screen: a long page name in the switcher shortens.
- **Subscriptions › Reject** and **Plan contents:** the field sits under its label's own line on a phone, so the two no longer overlap.
- **Papic shots:** the "At set-up" column is on screen again.
- A verification note no longer quotes an internal log.
- Money figures that share one frame (Receipts) printed over each other on a phone; they now stand two to a line there, and a long supplier name no longer widens Payment options.
- Guard: `admin-pages-fit-a-phone.test.ts`.

SPEC IMPACT: None.
