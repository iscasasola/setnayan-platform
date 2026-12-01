## 2026-12-01 · feat(supplier five tabs D): the Shop tab is the shop's own page, edited in place

Owner, 1 Dec (five-tab supplier dashboard; drawing `prototypes/supplier_five_tabs_2026-12-01/`, frames shop · shop-new · shop-fail · shop-business · shop-settings).

- **The face.** Cover with Change cover (the shipped `CoverPhotoMenu`), logo (the picker, then `LogoPhotoMenu`), name ✎, the Setnayan Verified seal (status only), category · city · Since ✎, short About ✎. Each ✎ opens the shipped /profile editor (`ProfileChecklistEditor`) in the shared Sheet; About saves through Your page's own action. Gaps from `businessProfileChecklist` show as dashed "Add …" slots and vanish once filled.
- **Three numbers:** views this week · inquiries this week (the carousel's own funnel reader, `fetchVendorFunnelTotalsResult`) · cards live (`shopServiceRows`). A refused read says "Couldn't read", never 0.
- **One main button**, View my page, and a quiet Share (the shipped share sheet).
- **Six tiles:** Business (the analytics carousel as its own screen, `/vendor-dashboard/shop/business`, with Track record) · Promote (My QRs first, with the booked one-use codes) · Toolkit · Badges · Plan (`/subscription`, with storage) · Settings.
- **Settings** now holds Your page · Papers · Getting paid · Notifications (one push switch) · Team · More tools · Help · Account.
- **Left the face:** the analytics carousel, badge row, storage bar and plan chip, the Toolkit/Promote row, Your widgets, Templates, the services list and bundles, the cover ⚙ and the fair-name notice. The photos couples shared still land under the tiles (`#couple-photos`) and draw nothing when none wait. Your page lost its duplicate View/Share row and its About, Your details, Where you work and Awards and badges folds.
- **Old addresses land:** `/performance` and `/demand` → Business; `/shop/qrs` → Promote › My QRs; the Toolkit badges shelf → Badges; `?gear=1`, `?open=`, `?sheet=`, `?maker=` and the old `#analytics`, `#makers`, `#tools` anchors each go to the job's new home.
- **Setup lock (DECISION_LOG 080ed37c, own commit):** the Shop tab always opens; only going public waits for the basics.
- `?maker=offers|forms|templates` (the Service cards ⚙ rows) open the shipped maker over Shop, the maker alone.
- The fair-name sweep reads through the one `readFairSweep` (shared with Today).
- The unmounted Supplier hero part is retired; a sample photo never passes as a shop's cover.
- The bundles read moved, unchanged, into `shop/_components/shop-bundles-read.server.ts` for the Service cards tab to mount.

Guard tests that pinned the old Shop were re-aimed to the new homes; no coverage was dropped.

SPEC IMPACT: None. The drawing, the brief and DECISION_LOG 080ed37c are already in the corpus.
