## 2026-12-13 · feat(booking-fee): an event can carry no booking fee; Cale-Ice is waived

Owner, 13 Dec, verbatim (through the controller): "All suppliers for Cale-Ice will have no booking fee for that event."

- **Migration `20271386054196_event_booking_fee_waiver.sql`:**
  - **`booking_fee_event_waivers`:** one row per waived event. Service role only: no browser role can read or write it, so a host can never waive their own event.
  - **`booking_fee_event_is_waived(event)`:** the one SQL reader.
  - **`booking_fee_is_test_run`** (verbatim plus the waiver): every function that makes a fee charge gives a waived event the ₱0 settled `waived_import` charge. That covers the lock mint, the dormant send fee and the amendment re-derive.
  - **`vendor_event_fee_gate_stage_for_shop`** (verbatim plus one early return): a waived event is open, even for a booked shop with no charge yet. The RLS door `caller_shop_fee_open` and every gated RPC follow.
  - **`booking_fee_event_waive(event, by, reason)`:** records the waiver. Every unpaid (`pending`/`failed`) charge on the event becomes ₱0 `waived_import`, its open bill is closed and the date is held.
  - **`booking_fee_event_unwaive(event)`:** new bookings are charged again; a fee already waived stays waived.
  - **`cale-ice`:** waived through `booking_fee_event_waive`, found by its slug. No such event (the replay, a branch) changes nothing.
- **App:**
  - **The gate's TS twin** (`readEventFeeCharges`) reads the waiver beside the charges and answers "settled" for a waived event. This covers the day-of page, the scanner, the Papic desk and every fee-gated action.
  - **The fee line before the yes** reads "No booking fee for this event. Setnayan is not charging a booking fee on this event. Nothing to pay." (`event_waived`).
- **Admin:** `/admin/events/<event>` → **Booking fee** → "Waive the fee for this event" / "Charge the fee again". It is an intent on the event action, gated Prices & promos · escalated (like the other fee settings), and audited.
- **Tests:**
  - `tests/db/an-event-can-carry-no-booking-fee.db.test.ts`: 5/5, gate on. It walks the slug seed; a priced existing shop on an event made for someone else (₱0 and open, while the same booking on a plain event is billed and shut); no charge; an already-pending charge waived by the switch; and a host refused at the table and the function.
  - `lib/an-event-can-carry-no-booking-fee.test.ts`: 3/3, sabotaged once and restored.

SPEC IMPACT: New owner ruling (13 Dec 2026). The specs DECISION_LOG needs the row; the controller adds it (this session cannot write the corpus).
