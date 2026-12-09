## 2026-12-09 · feat(booking-fee): the minimum fee is an admin setting beside the other four

Owner, 9 Dec (specs DECISION_LOG cb0e43d2, question 2: "keep the amount, make it a setting beside the other four"; plan PR #8939 § 5). Before this, the minimum was the only fee number not at `/admin/pricing`. It was `BOOKING_FEE.minPhp` in code and a typed floor in the SQL twins.

- **The setting:** `platform_settings.booking_fee_min_php`, NOT NULL, defaulting to the amount the code charged, so no fee moves. It must be more than ₱0.
- **The SQL reads it:**
  - `booking_fee_centavos` and `booking_fee_flat_centavos` floor at it.
  - The bill's sentence `booking_fee_schedule_summary` names it.
  - `booking_fee_basis_now` freezes it on each new charge as `min_php`, and `booking_fee_centavos_on_basis` floors at it. A basis stamped before this has no `min_php` and keeps the old floor, so an old booking's amendment does not move.
- **The app reads it:** `getBookingFeeSchedule` reads the column, falling back to the code default as before. Its cache key moves to v4.
- **The admin writes it:**
  - `/admin/pricing` → Supplier booking fee gets a fourth row, "Minimum fee", with the same live sentence and examples.
  - `saveBookingFeeSchedule` refuses a blank box and a minimum above the lock, writes the minimum and audits it before → after.
  - The line "The ₱… minimum is fixed" is gone.
- `lib/admin-map/admin-jobs.generated.ts` was regenerated (one new field on `saveBookingFeeSchedule`).
- Tests: `lib/the-fee-minimum-is-a-setting.test.ts`, `tests/db/the-fee-minimum-is-a-setting.db.test.ts`.

SPEC IMPACT: None. This builds the 9 Dec ruling as written. The old "🔒 the minimum is not owner-editable" notes in code are replaced.
