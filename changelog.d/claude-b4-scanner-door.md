### Fixed: a supplier can turn the scanner on (B4, live walk 9 Dec 2026)

- Toolkit › Scanner › Open, and Where it works › On its own, looped back to the Toolkit: both went to
  `/vendor-dashboard/shop?tool=scanner#tools`, and Shop's old `#tools` anchor lands on the Toolkit. No shop could
  reach the Scanner's lines, so `supplier_scan_settings` had no rows in production and no claim stub could be scanned.
- Both doors now open `?maker=scanner` (`widgetOwnHref`, `routes.vendorDashboard.shop.maker('scanner')`). Shop mounts
  the shipped maker over its face (`ShopMakerOver`) and the panel opens on arrival with one shipped
  `ServiceScannerPick` per service (Off · Once · Ordered → Received · Unlimited · Group session · Roaming, plus the
  stub line). Closing clears the address.
- The lines are read on the server (`readShopScannerLines`: the shop's services and their saved settings, both reads
  at once, under the shop's own session). A refused read is null and the panel says "Couldn't load", never a list of
  Offs. Before this, the only mount passed `scanners={null}`.
- Saves use the existing `supplierScan` ops and the table's existing RLS (owner and admin team members). No migration.
- Guards: `app/vendor-dashboard/shop/the-scanner-door-opens-the-scanner.test.ts` (door, mount, real read, panel) and
  `tests/db/a-shop-turns-its-scanner-on.db.test.ts` (owner and admin save; an agent and another shop cannot).
- Other widgets' Open still uses `?tool=<key>#tools`; not changed here.

SPEC IMPACT: None
