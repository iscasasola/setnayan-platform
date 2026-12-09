## 2026-12-09 · feat(booking-fee): due 7 days after the couple's first payment; an overdue fee stops the next yes

Owner, 9 Dec (specs DECISION_LOG cb0e43d2 decision 4, and d6c0c64f "Yes, both"; plan PR #8939). Before this, a fee's `expires_at` was the yes + 7 days and nothing read it: overdue changed only the words, and there was no limit on unpaid fees.

- **When a fee is due:** `booking_fee_due_at(booking)`. Noon Manila, 7 days after the first of:
  - the supplier confirming the couple's payment (`deposit_acknowledged_at`);
  - the couple's own first payment record that was not refused.
  - No payment yet means no due date, so nothing can be overdue. "Pay later" stays unlimited until then.
- **Written onto the charge:**
  - A trigger stamps every new pending primary charge.
  - Triggers on payments (add, delete, refuse) and on the supplier's confirmation stamp it again.
  - Pending charges are back-filled. Production on 9 Dec had none.
  - Top-ups keep their event-day due date.
- **The stop:**
  - `booking_fee_shop_overdue(shop)` is the one answer. It is TRUE when a pending fee is past its due day, or a top-up is past its event day. A fee under dispute does not count.
  - `vendorAgreeToLock` asks it before the RPC and answers `lock_agree=fee_overdue` with plain words and a "Pay the booking fee" door.
  - The trigger `event_vendors_refuse_yes_while_fee_overdue` refuses the same yes in the database. It checks only the write that stamps `lock_agreed_at`.
  - Bookings already agreed are never checked again.
  - Only a fee anchored to a booking can be overdue. A legacy send-path fee (no booking, still dated 7 days from the yes) never stops a yes.
- **Words:**
  - The bill's "when" sentence now says "made when you say yes … due 7 days after your couple's first payment". It used to name the wrong moment (plan § 7.2).
  - A bill with no due date yet drops "due" from its headline.
  - An overdue bill says what it stops.
- **Tests:**
  - `lib/the-fee-is-due-after-the-first-payment.test.ts`: six static guards.
  - `tests/db/the-fee-is-due-after-the-first-payment.db.test.ts`: five cases against the replayed migrations.
- **Migration:** `20271384044129_the_fee_is_due_a_week_after_the_first_payment.sql`. DO NOT AUTO-MERGE. It needs the controller's GO, pinned to its blob.

SPEC IMPACT: None new. It builds the two 9 Dec DECISION_LOG rows (cb0e43d2 #4, d6c0c64f) as written.
