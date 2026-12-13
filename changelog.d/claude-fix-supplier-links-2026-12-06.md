## 2026-12-06 · fix(supplier): links land where they say

Consolidation audit § 2.9 (supplier). Every live door that hopped through a forwarding stub now reaches its page in one hop. The stubs stay, so old emails, notifications and bookmarks still land.

- **The ghost-booking email's "open the chat" link** opens that booking's Chat page (`routes.vendorDashboard.clients.chat`), no longer the client list.
- **`/verify` doors** (`routes.vendorDashboard.verify`, `chat-plus.ts`, `vendor-dayof-frame.ts`, `shop-badges.ts`, the verification notification, manpower) go straight to Your details › Your documents (`/profile#docs`).
- **`/clients` doors** (the client page's fallbacks and "Invite →", challenge photos, the storage fix link) go to My Customers' client list. New builders: `customersList`, `customersBookings`, `customersPayday`, `customersQuotes`.
- **Notifications** that pointed at `/earnings`, `/proposals` and `/bookings` (payouts, re-book requests, quote answers, flags, "marked you as booked") land on the fold.
- **The five chains:**
  - a QR code page with no web address goes to Promote's My QRs (`MY_QRS_HOME`);
  - a calendar action returns to the day's sheet (`daySheetHref`);
  - the quote actions return to the quotes fold;
  - manpower goes to Your documents;
  - `/funnel` forwards straight to the Shop's Business screen.
- **Retired:**
  - the 10 unused stub builders in `lib/routes.ts`;
  - the 11 stub slots in `lib/nav-registry-defaults.ts`;
  - the stubs' `loading.tsx`, which flashed a skeleton before the redirect. `clients/loading.tsx` stays because `clients/[eventId]` uses it.
- **Manpower gigs** left the specialist-tools catalog (`lib/vendor-service-tools.ts`). The owner ruled on 9 Nov that it has no door.

Already gone: the "booking fee" sentence on the public shop's not-yet-verified line was not found on `main` (`lib/not-yet-verified-markings.ts` names no fee). Nothing to remove.

Left for later: `/vendor-dashboard/help` and `/services/requests/new` still hop. The help door is pinned by three tests, and the request door translates its params, so both are left for a later pass.

SPEC IMPACT: None. The fixes follow the existing rulings: five tabs (1 Dec), manpower with no door (9 Nov) and the brand rules.
