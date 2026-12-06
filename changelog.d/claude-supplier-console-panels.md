## 2026-12-06 · feat(supplier): the pages behind the five supplier tabs open on top of their tab (preview, do not merge before the owner's OK)

The owner asked for the supplier panels too (6 Dec). The pages behind Today, Clients, Service cards, Shop and Portfolio now open on top of the tab they were tapped from, placed as Fable's part 2 prototype (#8813, `sup-*.mjs`) draws them: 26 pages in all. A short page opens in the shared `Sheet`, at half height on a phone; a full tool (a bundle, one QR, all albums) rises in the shared `RiseScreen`. Back and ✕ return to the tab at the same scroll.

Each panel is the shipped page itself. The tab's own address carries it as `?panel=<address>`, and the console's existing `@rise` slot mounts the page's own module through a static import map (`supplier-panel-pages.ts`, on #8833's shared `app/_components/panels/`). So every button, form, number and save works as before, and no route is added: Vercel caps a deployment at 2048 routes. A press on any existing link to such a page opens it on top. A hard load of the page's own address (a notification, an email, a typed link) still draws the whole page. Creators and Bundles write their own address, so they keep an intercept folder (3 in all). The pages that already rose (Your details, Settings, Plan, Team, Track record, Theft Watch, Your page and the card maker) are reused as they are. No door, row or switcher is added, and nothing is removed: no redirect, flag, migration or schema change.

The pages that stay as they are, each with its reason in `SUPPLIER_PANELS_LEFT_AS_THEY_ARE` (`lib/supplier-panels.ts`): Chats and an open chat, a client's record and its parts, the Hub and its live day, opening a second shop, the forwarding addresses, and Their work and Your requests (held by the 25 Nov ruling that only the card maker rises).

A panel keeps the look of the tab under it, the same rule as the event dashboard (`themeAddress`). A race in the theme provider is fixed: a panel that landed in the same commit as its address turned a dark tab light.

Held by `app/vendor-dashboard/@rise/every-panel-is-the-shipped-page.test.ts`.

SPEC IMPACT: None until the owner approves the preview. Then the supplier half of § 9.4 step 3 of the consolidation plan.
