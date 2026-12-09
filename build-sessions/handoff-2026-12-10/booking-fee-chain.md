# Booking-fee chain: #8951 · #8955 · #8956 · #8957 (hand-over, 10 Dec 2026, ~01:00 Manila)

Builder session for the controller. Each PR had `origin/main` merged in (merge commit, no rebase, no force-push).
Nothing merged, no labels added, no migration applied anywhere. Titles still start "DO NOT AUTO-MERGE · ".

## Where each one stands

| PR | Head | Migration · blob at that head | CI before this session | What I did | What is left |
|---|---|---|---|---|---|
| #8951 fee gate in SQL | `d155a86879` | `supabase/migrations/20271383915451_the_booking_fee_gates_every_supplier_write_in_sql.sql` · `f8f253d21c3e17a107650c9212ff4b2b2c656ac9` (unchanged by the merge) | red: DB replay, exposure freeze | merged main; checked every function it re-creates "verbatim" is still last defined by the migration it names (yes, all six) | **Ship: accept the exposure** (below) |
| #8955 due 7 days after first payment; overdue stops the yes | `d480000b3b` | `supabase/migrations/20271384044129_the_fee_is_due_a_week_after_the_first_payment.sql` · `b7f90f2dd4e8c278d9c2bec91cdbdfd6a59f1e94` (**changed**: was `9a8e2a05cd…`) | green | merged main; **narrowed the overdue predicate** (risk review below) + one guard line; unit guard 6/6 | CI re-run on the new head |
| #8956 the yes lands on the pay page | `8925022835` | none | red: Ugat screens map stale | merged main; `pnpm ugat:screens` (one line: `/dev/booking-ask-lab` gains `orders`); `ugat:screens:check` passes locally; its test 3/3 | CI re-run |
| #8957 `booking_fee_min_php` setting | `afe3a17d4a` | `supabase/migrations/20271384437958_the_fee_minimum_is_an_admin_setting.sql` · `eb6e822baebdd3ae3906c8602aca8963e95fd377` (unchanged) | red: DB replay, exposure freeze | merged main; checked the five fee functions it re-creates are still last defined by 20271356196197 (yes); its test 3/3; `admin:jobs` regenerates identical except the commit stamp (left as is) | **Ship: accept the exposure** (below) |

Migration order is fine: all three prefixes are above main's newest (`20271383856043`), and none re-creates another's function.

## The two exposure-freeze reds (#8951, #8957): Ship's call, not a builder's

The freeze offers two ways: narrow it, or accept it with `pnpm --filter @setnayan/web exposure:baseline` in the same PR.
Builders never regenerate that baseline (CLAUDE.md § 2), so I left both. Neither can be narrowed without breaking the PR:

- **#8951 `public.caller_shop_fee_open(uuid, uuid)`**, SECURITY DEFINER, EXECUTE to `authenticated`.
  RESTRICTIVE write policies call it, so `authenticated` must be able to execute it. It authorises itself: it answers
  TRUE (says nothing) unless the caller is a member of that shop. A member learns only their own shop's fee state for
  that event. **Recommend accept.**
- **#8957 `platform_settings.booking_fee_min_php`**, `authenticated=S`. `platform_settings` has a table-level SELECT
  for `authenticated` (baseline `tpriv public.platform_settings|authenticated S`). Every sibling fee column is already
  exposed the same way (`booking_fee_cap_php`, `booking_fee_rate_pct`, `booking_fee_tier1_limit_php`, …). A column
  REVOKE cannot override a table grant. **Recommend accept.**

## #8955 risk review: can the overdue trigger block every yes for a shop?

The trigger only ever looks at ONE shop (`NEW.marketplace_vendor_id`), so it can never block other shops.
For one shop, it blocks every new yes while `booking_fee_shop_overdue(shop)` is TRUE. That is the ruling. The risk is a
wrong TRUE. Line numbers are in the migration at `d480000b3b`.

| Case | Where | Fails safe? |
|---|---|---|
| The TS pre-check read fails (booking row or RPC) | `apps/web/lib/booking-fee-overdue.server.ts` `bookingShopHasOverdueFee`: `return false` on `rowErr` and on the RPC `error` | **Yes, open.** The supplier then reaches the RPC; only the trigger can refuse. |
| Code live before the migration | same reader: the RPC is missing, so it errors, so `false` | **Yes, open.** The trigger doesn't exist yet. |
| No fee row at all | `booking_fee_shop_overdue`: `EXISTS (…)` is false | **Yes, open.** |
| Fee row with no payment yet | `booking_fee_due_at` returns NULL; the predicate requires `c.expires_at IS NOT NULL` | **Yes, open.** |
| Booking row has no shop | `refuse_yes_while_fee_overdue`: `IF NEW.marketplace_vendor_id IS NULL … RETURN NEW` | **Yes, open.** |
| Fee under dispute | the predicate's `NOT EXISTS (… booking_fee_disputes … 'under_review')` | **Yes, open.** |
| **A legacy send-path primary charge** (proposal anchor, `event_vendor_id` NULL). The insert trigger and the back-fill both skip it, so it kept the old `NOW() + 7 days`. | was the predicate's primary branch | **Was NOT safe:** 7 days after the yes it read as overdue with no payment ever made, and stopped every new yes of that shop. **Fixed in `d480000b3b`:** the predicate adds `AND c.event_vendor_id IS NOT NULL`, with a guard line in `lib/the-fee-is-due-after-the-first-payment.test.ts` test 4. |
| A database error inside the trigger (timeout, lock) | `refuse_yes_while_fee_overdue` has no EXCEPTION block | **Closed, for that one press only.** The UPDATE fails and the supplier reads `lock_agree=error`. The flip already fails loudly on other errors (`vendor_agree_to_lock` 20271352068061 re-raises anything but check/unique violations), so this adds no new kind of failure. A SQL-language predicate is parsed at CREATE, so a missing table fails the migration, not every yes. |
| No off switch | the trigger ignores `fee_unlocks_event_enforced` / `booking_fee_minting_live` | **Risk to know:** if it ever misfires, only a migration turns it off. It can't fire without a qualifying fee row. |
| The back-fill makes existing fees overdue at once | migration § 4 + § 5 | **This is the ruling, but it lands at deploy.** Any pending primary fee whose booking's first payment was more than 7 days ago, and any unsettled top-up past its event day, blocks that shop as soon as the migration runs. Run the prod SELECTs below before the GO. |
| A `failed` primary charge | the predicate counts primary `pending` only | Open the other way: a shop whose Maya attempt failed is never "overdue". A gap, not a block risk. Product call. |

`lock_agreed_at` goes NULL → set in only one place, `vendor_agree_to_lock`
(`20271352068061_a_booking_takes_its_pieces_all_or_nothing.sql`, "THE FLIP"). No migration sets it back to NULL, so an
agreed booking is never re-checked. The trigger's P0001 is neither `check_violation` nor `unique_violation`, so it
reaches `vendorAgreeToLock`'s `/booking_fee_overdue/` → `fee_overdue` mapping.

**Verdict:** it fails open on every read the app makes, on a missing or empty fee row, and on a shop-less booking.
The one real misread, a legacy send-path charge, is fixed at `d480000b3b`. Before the GO, run these SELECTs on prod
(read-only):

```sql
-- would read overdue the moment the migration lands (primary)
SELECT c.vendor_profile_id, count(*) FROM booking_fee_charges c
 WHERE c.kind='primary' AND c.status='pending' AND c.amount_charged_centavos>0 AND c.event_vendor_id IS NOT NULL
   AND LEAST((SELECT ev.deposit_acknowledged_at FROM event_vendors ev WHERE ev.vendor_id=c.event_vendor_id),
             (SELECT MIN(p.created_at) FROM event_vendor_payments p WHERE p.vendor_id=c.event_vendor_id AND p.payment_refused_at IS NULL))
       < NOW() - INTERVAL '7 days'
 GROUP BY 1;
-- unsettled top-ups past their event day (already count today)
SELECT vendor_profile_id, count(*) FROM booking_fee_charges
 WHERE kind='amendment_delta' AND status IN ('pending','failed') AND amount_charged_centavos>0
   AND expires_at IS NOT NULL AND NOT booking_fee_top_up_is_held(kind,status,expires_at) GROUP BY 1;
```

## Against the owner's rulings (Setnayan-specs DECISION_LOG, 2026-12-09)

- **"ALL NINE APPROVED"**:
  - #2 (the minimum is an admin setting at `/admin/pricing`) = #8957. ✔
  - #4 (made at the yes, due at the first payment; the couple's own record starts the clock) = #8955. ✔
    Its half "the couple hears the yes at once" is **not built**: `tellCoupleTheBookingIsConfirmed` is still held
    behind `the-couple-sees-booked-when-settled.test.ts`. That needs its own PR.
  - #5 (the yes lands on the pay page, with "Pay later") = #8956. ✔
  - #3 (the supplier pays) is untouched. ✔
  - #6–#9 are not in these PRs.
- **"PAY LATER HAS A DEADLINE AND A STOP"**:
  - (a) due 7 days after the first payment = #8955 `booking_fee_due_at`. ✔
  - (b) an overdue fee stops new yeses; existing bookings keep working; refused server-side in `vendorAgreeToLock`
    and its SQL door = #8955. ✔
  - "Warnings stay: soon at 3 days, last day, overdue": the words are in #8955. Not re-checked by me.
- **#8951** is not one of the nine. It closes the SQL side of the 20 Sep "the booking fee unlocks the event" ruling
  (#8949). It is a no-op while `fee_unlocks_event_enforced` is off, and it fails open.

## Merge notes for Ship

- #8955 and #8956 both edit `vendorAgreeToLock` (separate hunks). Whichever lands second: re-run `pnpm ugat:screens`.
- #8957's code selects `booking_fee_min_php`. Apply its migration first or in the same release, or `/admin/pricing`
  shows "Couldn't read".
- No browser walk was done this session. The builder's own note says none was done for #8956 and #8957 either.
- Not run locally: full preflight, tsc, the DB replay. CI is the proof for those.
