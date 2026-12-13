## 2026-12-13 · fix(scanner): the donut truck scans every guest once, approve-then-pay included; a paused seat stops scanning

Walked for the first real event (18 Dec, Event Hub `cale-ice`): a supplier the couple added by hand joins from their
link, turns its scanner on (Once), and its staff scan each guest's QR on the day. New PGlite walk
`tests/db/a-donut-truck-scans-every-guest-once.db.test.ts` (10 cases: approve-first, staff, paused seat, day-of
helper and revoke, two suppliers, a replayed offline scan, another event's QR, a rotated QR, a removed guest, who
reads the count).

- **Approve first, pay after.** The couple's screens read a hand-added supplier with a payment as Booked
  (`lib/booked-by-payment.ts`), but the stored status caught up only inside the couple's Approve. A couple who approved
  the truck and then logged the payment saw Booked while the truck's scanner said "You aren't booked", the day-of room
  stayed shut and guests had no stub. Migration `20271386057593` adds the same catch-up when the payment lands
  (trigger `event_vendor_booked_by_payment_catch_up` on `event_vendor_payments`), only for a row the Approve already
  bonded to the shop that still carries the couple's own card. A Setnayan-found shop is never booked by a payment.
- **A paused seat** (`vendor_team_members.deactivated_at`) is not in the shop anywhere else, but the scanner still let
  it scan and list services. `supplier_scan_shop_for` and `supplier_scan_services` now ask `deactivated_at IS NULL`.
- **Two dead ends got a door:** the day-of Scanner view's "No scanner on your service" now opens Shop › Scanner
  (`widgetOwnHref('scanner')`), and the Scanner panel's "Add a service first" opens Your services.
- How-to for the couple: `build-sessions/day-of-stubs-howto-2026-12-13.md`.

SPEC IMPACT: None. Applies the owner's 2026-10-20 ruling ("if the manual input has payment already, it is technically booked already") at the second moment it can happen; no new rule.
