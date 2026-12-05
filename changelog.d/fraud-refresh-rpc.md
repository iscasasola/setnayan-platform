## 2026-12-05 · fix(admin/fraud): the ban-and-wipe refresh calls callable functions and reads { error }

The ban-and-wipe action refreshed stats through `admin.rpc('refresh_vendor_review_stats')` and
`admin.rpc('refresh_vendor_completed_events_stats')` — both `RETURNS trigger` functions that PostgREST cannot call, so
neither refresh ever ran. The failure was invisible: `.rpc()` returns `{ error }` instead of throwing, and the code only
had a try/catch. The wipe now calls `refresh_vendor_completed_events_stats_now()` (#8753) and
`booking_fee_top_up_refresh_stars()` (trusted stars), plus `refresh_vendor_fraud_scores()`, and reports each returned
error to Sentry with the rpc name — still fail-soft, the ban is never undone. The dismiss action's refresh reads
`{ error }` the same way. Guard: `lib/no-rpc-calls-a-trigger-function.test.ts` (no `.rpc()` file names a trigger
function, derived from the migrations; the fraud action reads `{ error }` from every refresh), with a negative fixture.

Not fixed (needs a migration): the raw `vendor_review_stats` matview has no callable refresh, so after a wipe it waits
for the next `vendor_reviews` write.

SPEC IMPACT: None
