## 2026-12-08 · refactor(addresses): the last stub pages are rows of the one redirect list (consolidation Phase 3, PR B)

Consolidation plan § 3, Phase 3 (owner, 8 Dec 2026). No page, look or data change: every moved address answers exactly
as before (same status, same target, same carried keys).

- **57 stub `page.tsx` files → rows in `lib/legacy-redirects.ts`**, answered by the middleware before any session work:
  36 admin (the 4 the merged-page forward already answers keep that answer), 16 supplier console, 5 host
  (`/dashboard/library`, `/people`, `/samahan`, `[eventId]/progress`, `[eventId]/studio/[addon]`). Folders that hold
  live components keep everything but the page. The four admin `loading.tsx` files beside them went too (a forward draws nothing).
- `legacyRedirect()` returns the row's status: 307 for the moved stubs (a page's `redirect()` answered 307; admin
  forwards stay temporary, D-R2), 308 for the older rows. `legacyRedirectTarget()` is unchanged for its callers.
- **Proof:** `lib/legacy-redirects.stub-answers.json` holds what each old page answered on main (1,630 cases over 68
  addresses: 1,463 page forwards, 98 middleware forwards, 69 not-founds), captured by running the pages themselves
  (`scripts/stub-answers/capture.ts`). `lib/legacy-redirects-moved-stubs.test.ts` holds every case, a trailing slash,
  the 404s, the status and the middleware order.
- Kept as pages, each named with its reason in `STUB_PAGES_KEPT`: the reserved-word folders (`pakanta`, `site-editor`),
  `panood` (a flag read at render), `v/[slug]/dates` (a rewrite target), `vendors/[vendorId]` (#8833), and the supplier
  `clients`, `contracts`, `shop/qrs` (#8843).
- Wiring that named a moved page now reads the list: the admin palette's map (`scan-admin-routes` keeps each retired
  admin address as an alias, aimed where the middleware really sends it), the admin job checklist (unchanged), the
  admin tab map (36 rows left, as `/admin/more` did), the back-link homes, the supplier console's known segments, the
  feature-page evidence, the Ugat declaration of the gone `calendar/[date]` page, and 37 guard tests (each now asks the
  list instead of reading a page file; two moved beside what they guard).
- The Bookings filter links inside the Customers fold (`bookings/surface.tsx`) open
  `routes.vendorDashboard.customers(…)#bookings` directly, the address the old `/vendor-dashboard/bookings` forwarded
  them to; the Root map found them as a door to a retired address.
- `streams-before-deciding.known.ts` shrinks by 57: every moved page was a known offender.
- SITE.md regenerated; ADR 0002 widened.

SPEC IMPACT: Addresses and answers are unchanged. The corpus `FEATURE_REGISTER.md` has 30 pointers to the stub page
files this PR removes; each should point at `apps/web/lib/legacy-redirects.ts` instead (the feature-register check names
them when run against the corpus). Corpus access from this session was read-only, so the corpus edit is the controller's.
