# Booking fee, 9 Dec rulings: build hand-over (builder session, 9 Dec 2026)

Three PRs, one per piece, all titled "DO NOT AUTO-MERGE · …", no labels. Each has a changelog fragment. None merged.

| # | PR | Branch | Migration (path · blob) |
|---|---|---|---|
| 1 | #8955 due 7 days after the first payment; an overdue fee stops the next yes | `claude/booking-fee-due-after-first-payment` @ c74d54639c | `supabase/migrations/20271384044129_the_fee_is_due_a_week_after_the_first_payment.sql` · blob 9a8e2a05cd9c1fdc27a18056442509a0f4cf536e |
| 2 | #8956 the yes lands on the fee's pay page, with Pay later | `claude/booking-fee-yes-lands-on-pay` @ a4312ffd08 | none |
| 3 | #8957 the minimum fee is an admin setting | `claude/booking-fee-min-is-a-setting` @ e1bd696ff1 | `supabase/migrations/20271384437958_the_fee_minimum_is_an_admin_setting.sql` · blob eb6e822baebdd3ae3906c8602aca8963e95fd377 |

## What each migration changes
- **20271384044129** adds no table and no column. It adds:
  - the function `booking_fee_due_at(event_vendor)`: noon Manila, 7 days after the earlier of `deposit_acknowledged_at` and the first unrefused `event_vendor_payments.created_at`;
  - a BEFORE INSERT trigger that stamps `expires_at` on pending primary charges;
  - triggers that stamp it again when a payment is added, deleted or refused, or when the supplier confirms a payment;
  - a back-fill of pending charges;
  - `booking_fee_shop_overdue(shop)` (service_role only);
  - the trigger `event_vendors_refuse_yes_while_fee_overdue`, which raises P0001 `booking_fee_overdue` only on the `lock_agreed_at` NULL → set flip.
- **20271384437958**:
  - adds `platform_settings.booking_fee_min_php`, NUMERIC NOT NULL DEFAULT 50, CHECK > 0;
  - re-creates `booking_fee_centavos`, `booking_fee_flat_centavos`, `booking_fee_schedule_summary`, `booking_fee_basis_now` (+ `min_php`) and `booking_fee_centavos_on_basis` to floor at the setting. A basis with no `min_php` floors at 50 as before;
  - leaves ACLs unchanged.
  - ⚠ Deploy order: the code selects `booking_fee_min_php`. If the code goes live before the migration, the `/admin/pricing` fee block shows "Couldn't read" and `getBookingFeeSchedule` falls back to the code schedule. Apply the migration first, or in the same release.

## For Ship
- PR 2: `lib/ugat/screens.generated.json` goes stale. On `/dev/booking-ask-lab`, `nodes` gains `TYPE-ORDERS` and `tables` gains `orders`, because `vendorAgreeToLock` now reads `orders.reference_code`. I did not regenerate it.
- PR 3: I regenerated `lib/admin-map/admin-jobs.generated.ts` with `pnpm admin:jobs` (it is a generated map, not a baseline). It gains one field, `booking_fee_min_php`.
- PRs 1 and 2 both edit `vendorAgreeToLock` in `app/vendor-dashboard/clients/[eventId]/actions.ts`, in hunks apart from each other.

## Not built, and why
- **Couple hears the yes at once** (decision 4, second half). It is not built: `tellCoupleTheBookingIsConfirmed` is still held while the fee is unpaid, and that hold is guarded by `the-couple-sees-booked-when-settled.test.ts`. Changing it means changing that guard on purpose. It needs its own PR.
- **The card still shows Agree while a fee is overdue.** The refusal comes after the press, with words and a door. Swapping the button before the press needs a drawing (top-ups already swap).
- **A payment on a covered package row** (not the anchor `event_vendor_id`) does not start the due clock. Plan to widen `booking_fee_due_at` to the package's rows.
- **No browser walk and no screenshots** for PRs 2 and 3. The machine was at load 35–40.

## For the new account: the later pieces
- **Q6, a paid fee carried to the shop's next fee.** No credit exists today. The amendment/credit paths are `booking_fee_rederive_lock_fee` and the `amendment_credit` kind (20271356196197). `grantVendorPapicCreditsForBookingFee` still writes Papic credits, although the pool was retired by the 24 Nov ruling. That needs a decision before carry-over is built.
- **Q7, a verified shop's own booking is always free.** Today `booking_fee_attribution_for` + `SUPPLIER_BROUGHT_SOURCES` (`lib/booking-fee-gate.ts`) free it only inside the new-client window (`booking_fee_new_client_window_covers`) or for the first imported supplier. `waived_import` is the status. Import door: `importExternalClient` / `import_external_client`. Change the attribution rule in SQL and its TS twin `bookingFeeAttributionFromFacts`. Keep unverified shops billed.
- **Q8/Q9, bookings lift a card in Find.** Trust ordering is `compareTrust` in `lib/trust-rank.ts`, fed by `fetchTrustSearchSteps` / `shop_trust_counts`, used by `readFindGrid` (`lib/find-grid.server.ts`) and `category-search.ts`. The step strength is the `trust_search_step` platform setting. The plan: a bookings count (recent + coming, window in `platform_settings`), sorted before trust, blank until the owner sets the strength. It needs a Ugat node for the new reader. `vendor_event_proof_route` / `service_card_records` already count completed bookings.
- **Plan § 8 items 1, 3, 4, 5, 6** (the Maya-route words and the "What booking here gets you" panel) are not built.
- **The fee lock switch has no admin writer.** `platform_settings.fee_unlocks_event_enforced` can only be set in SQL.
