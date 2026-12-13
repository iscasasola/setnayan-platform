## 2026-12-13 · fix(suppliers): the couple's Approve books a supplier they added by hand, paid or not (migration)

The owner approves first and pays later. Before this, a hand-added supplier approved with no payment recorded stayed
`considering` for good, and every server read of a booking refused them: the day-of room (arm 4), the scanner
(`supplier_scan_service_booked`), the guest's stub, the brief, and the fee made at the `claim_approved` door.

- **Migration `20271386296117_an_approved_claim_is_booked`:** `answer_claim_access_request` is the 20271313372071 body
  verbatim, with ONE condition removed. Arm "a" books a hand-added record (no shop yet, `considering`/`shortlisted`) at
  Approve with or without a payment. It is the same safe point as before (before the bond), in the same sub-block. A
  record already bonded to a shop, a record past `shortlisted`, and every Decline are unchanged. No fee rule changes:
  the app's Approve already mints the fee when the answer says booked, so the shipped fee rules (and any per-event
  waiver) apply as they are.
- **Lead holds can't drop an approved claimer's unlock:** proved harmless, nothing to fix. The only creator of lead
  holds (`unlock_vendor_event`) and all three releases (`release_lead_token_hold`, `release_event_lead_holds`,
  `sweep_ghosted_lead_holds`) were dropped in Sept 2026, and no live function deletes `vendor_event_unlocks`.
- `build-sessions/supplier-invite-howto-2026-12-13.md`: "record a payment before Approve" is gone. Approve is enough.
- Guards: `tests/db/a-self-added-supplier-scans-on-the-day.db.test.ts`. Case 6: approved first and never paid, the
  record is booked, bonded and admitted, and it scans; a Decline books nothing. Case 7: no live function deletes
  unlocks; the retired lead-hold functions stay gone. Every #9022 refusal case still passes.

SPEC IMPACT: amends DECISION_LOG 2026-10-20 "A CLAIMED SUPPLIER ARRIVES BOOKED IF PAID…". A hand-added supplier is now booked at the couple's Approve, paid or not (controller, 13 Dec 2026, for the owner's 16/18 Dec events). The controller adds the DECISION_LOG row; this builder session has no write access to the specs corpus.
