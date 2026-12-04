## 2026-12-01 · feat(supplier): five tabs — the nav, and the new Service cards tab

Owner 2026-12-01, *"yes to all"* on the five-tab drawing (corpus `prototypes/supplier_five_tabs_2026-12-01/`, brief
`SUPPLIER_DASHBOARD_SIMPLER_BRIEF_2026-12-01.md` § 4.4 · § 5 · § 11). Scope A of four (nav + Service cards).

- **Bar and rail:** Today · Clients · Service cards · Shop · Portfolio. Today wears `ListChecks`. Service cards is seen
  where Shop is (owner/admin, Shop Manager, Marketing); helpers keep Today · Clients.
- **Removed:** the top bar's "+ Create service card", the rail's Plan row, the Page ▾ menu, and every avatar row but
  Settings (My Home and Sign out stay). The ✉ shows no number; the Clients cell keeps the only unread count.
- **Service cards tab** (`/vendor-dashboard/services`): the shop's cards as one list (photo · name · From ₱ · the
  Online/Offline switch, the shipped `toggleVendorServiceActive` and its go-live gate) and one "Add a service card"
  (the shipped maker). Its ⚙ opens Bundles · Offers · Card forms · Payment plans · Categories · Trade requests · Tools,
  each a door to its shipped page or maker. Built from `VendorServicesManager` (`face="list"`) and the shipped card row.
- **Routes:** `/vendor-dashboard/services` no longer forwards to `/shop`; `routes.vendorDashboard.services()` returns
  it. A card's maker and editor go back to Service cards, and saves come back to it. No page is deleted.

SPEC IMPACT: DECISION_LOG 2026-12-01 "SUPPLIER DASHBOARD IS FIVE TABS" (names the eight retired rulings).
