## 2026-12-13 · fix(claim): a claim files its scanner service from the couple's record, so an approved truck scans with no setup but Once

From the 18 Dec walk (#9046, row B7). A shop that joined from a couple's link got a coverage only when it answered the
claim door's optional "Which one?". The coverage is the row the scanner, the guests' stub and the Explore listing hang
off. Skipped, Shop › Scanner said "Add a service first", and the supplier the couple approved could not scan.

- The claim action now files one coverage for each of the couple's services the supplier answered no "Which one?" for.
  It goes through the shipped `insertCoverage`. The leaf comes from the couple's record (`recordServiceLeaf`,
  `lib/open-shop-service-vocab.ts`), first match wins:
  1. the tile, when it is its own leaf;
  2. the tile's only leaf;
  3. the tile's `<tile>_generic` leaf (Food Carts → `food_cart_generic`);
  4. the coarse category, when it is a leaf.

  With none of these, nothing is guessed, and the #9036 door to Your services stays. First-party SKUs and hidden or
  retired leaves are never filed: the rule reads the claim picker's own tree.
- `getCoverageTaxonomy` and `getOpenShopServiceTree` keep their behaviour. Their rules moved, unchanged, into pure
  `coverageTreeFromRows` and `pickerTreeFrom`, so the db test runs them on the replayed taxonomy.
- New PGlite walk `tests/db/a-claim-files-its-scanner-service.db.test.ts`: claim with no "Which one?" → approve →
  `supplier_scan_services` lists the one service, and a guest's scan is #1. Plus a wiring test
  `app/open-shop/the-claim-files-its-scanner-service.test.ts`.

SPEC IMPACT: None. No migration. A claimed shop now starts with the couple's service on its listing, as a shop that answered "Which one?" already did.
