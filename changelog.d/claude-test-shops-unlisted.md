## 2026-12-05 · fix(seo): test shops are never offered to a search engine

Live on 2026-12-05, `/sitemap-vendors.xml` listed exactly three shops and all three were test shops —
`/testw2walkcakes` ("TEST W2 Walk Cakes"), `/testnayanw1lights` and `/setnaprod` — each `index, follow`. The
2026-09-30 data migration that set `is_demo` on SetnaProd (`20271256763663_trial_shops_are_demo_shops.sql`) had been
undone, and the testnayan shops never carried a flag.

Owner, 2026-12-05: "Yes" — a shop owned by a test account or the owner's own account is left out of the sitemap and is
`noindex`. People can still open it, so test walks keep working.

- `lib/test-shops.ts` — who is a test account: `users.is_test_account` OR `users.is_internal`, the booking-fee
  waiver's definition (`lib/booking-fee-test-run.ts`), not a second list.
- `lib/test-shops.server.ts` — service-role read of those two flags only; a refused read is logged and counts as
  "not a test shop", so a real shop never drops out of Google on one failed read.
- `app/sitemap-vendors.xml/route.ts` leaves them out; `app/v/[slug]/page.tsx` marks them `noindex, nofollow`.

🔒 `apps/web/lib/test-shops-stay-out-of-search.test.ts`

SPEC IMPACT: `users.is_test_account` now also means "never offered to a search engine" (its migration comment says
"no booking fee and nothing else"). Logged in DECISION_LOG.
