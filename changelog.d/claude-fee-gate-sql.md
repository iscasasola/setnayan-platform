## 2026-12-09 · fix(booking-fee): the booking fee gates every supplier write in the database too

- Migration
  `20271383915451_the_booking_fee_gates_every_supplier_write_in_sql`. #8949 made the app refuse a supplier's writes on
  an event while that shop's booking fee is unsettled; the same writes were still open to a direct call. Now the
  database refuses them with the same rule (`vendor_event_fee_gate_stage`): the cocktail room (booths and signs, through
  `_cocktail_vendor_caps`), the booth poster and its studio content, a seat by the guest's QR (crew phone and
  coordinator), Confirm / Lock / Unlock on the schedule and the where-ask. Five tables a supplier writes through RLS get
  a restrictive write policy: event files, story shares, the wrap-up, own times, and sharing the album ON. Seen on the
  schedule, sharing OFF and every delete stay open. Hosts, guests and admins are never touched. Every guard is a no-op
  while `platform_settings.fee_unlocks_event_enforced` is off, and fails open on a read error.
  The rule now lives once, for a named shop (`vendor_event_fee_gate_stage_for_shop`); the caller's door
  (`vendor_event_fee_gate_stage`) keeps its signature and answers.

SPEC IMPACT: None (enforces the owner's 2026-09-20 ruling "the booking fee unlocks the event" in SQL; no new rule).
