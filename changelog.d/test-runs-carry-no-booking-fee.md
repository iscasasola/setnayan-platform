## 2026-11-30 · fix(booking-fee): a test run carries no booking fee

Owner, 30 Nov: "yes waive all fees on test run". A booking made between test accounts billed the test shop a booking fee. Until it was paid, the couple saw the supplier as "not finished confirming" and could not record payments, so every end-to-end test stalled. Test fees had to be deleted by one-off migrations twice (16 Nov).

- **The marker:** a new column, `users.is_test_account`. It means "no booking fee" and nothing else.
  - It opens no paywall. The testnayan accounts stay `is_internal = false`, so they still test the paywalls.
  - Only an admin or a migration can set it. `guard_users_privilege_columns` now pins it like `is_internal`.
  - The migration flags testnayan1–5 by exact email. Any count but 5 rolls back (0 is allowed on an empty database).
  - An email domain never decides money (controller ruling).
- **The one rule:** `public.booking_fee_is_test_run(event, shop)`.
  - TRUE only when the event has a couple, every couple account is a test or internal account, and the shop's owner is too.
  - One real account anywhere means billed as usual.
  - TS twin: `lib/booking-fee-test-run.ts` `isTestRunBooking`. Shared cases: `lib/booking-fee-test-run-cases.ts`.
- **Every mint path asks it:**
  - `booking_fee_open_lock_charge` gives a test run the ₱0 `waived_import` charge, above every other arm. It is settled at once, with no bill, no receipt, no launch place and no place in Setnayan's count.
  - The dormant `booking_fee_open_charge` asks the same rule.
  - `booking_fee_rederive_lock_fee` never tops up a test run.
  - `decideLockFee` gains the `test_run` arm.
  - The render-time catch-up (`maybeCatchUpHandshakesWithoutFee`) goes through the lock RPC, so it can no longer re-bill a test booking.
- **Backfill:** every still-pending fee on a test run becomes the ₱0 waived charge. Its bill is cancelled and its pending payment rejected (`booking_fee_upsert_vendor_order`), and the date is held. A charge involving a real account rolls the migration back. Prod today has exactly one such fee: ₱500 on test-w1-date-rule-off.
- **Tests:**
  - `lib/booking-fee-test-run.test.ts`: the rule, the twin arm, and a built-in sabotage.
  - `tests/db/test-runs-carry-no-booking-fee.db.test.ts`:
    - SQL and TS agree.
    - The mint, and the real-account controls.
    - Every function that inserts a `booking_fee_charges` row must call the rule.
    - A signed-in person cannot flag themselves.
    - The flag block's count refusal.
    - The backfill.
- **Migration:** `20271370485360_test_runs_carry_no_booking_fee.sql`. DO-NOT-AUTO-MERGE. No email, no server action, no UI.

SPEC IMPACT: New owner ruling 30 Nov, "yes waive all fees on test run". The test-account flag and the test-run rule are recorded as a DECISION_LOG row in the specs corpus.
