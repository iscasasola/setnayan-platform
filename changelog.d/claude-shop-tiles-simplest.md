## 2026-12-15 · fix(shop): the Shop's tiles in their simplest form — Install stays put, dead rows gone, one name each

Owner, 15 Dec: "how about the function of each page? is it in its simplest optimal form?" A code audit of the six Shop tiles found presses that threw the supplier out of a tile, rows that did nothing, and one thing under two names. Small fixes only; nothing moved between tiles.

- **Toolkit · Install stays in the Toolkit.** Install on a widget or a graph pushed to `/vendor-dashboard/shop?added=…#tools` / `#analytics`. The Shop face has neither anchor any more and nothing read `added=`. The press now stays: the toast says it and the row turns to Installed in place (`StoreOp` without `landTo`).
- **Toolkit · Papic challenge and 3D plan "Open" go to Clients.** Their door was the Plan page, which has no control for either; both are set on a booked event's page (`BOOKED_EVENT_TOOL_HREF` = `routes.vendorDashboard.customersList()`).
- **Promote › My QRs · no dead row.** "Print your QR" linked to `…/promote#prints`, the address already open, so the press did nothing. Each code's own "Print it" and the Prints row stay. The shared panel doors are untouched.
- **Toolkit · no Badges shelf.** The Toolkit front no longer draws a Badges shelf (or its chip): its "See all" opened a page that only forwards to the Badges tile. Badges have one home.
- **One name each.** The Badges tile opens "Badges" (was "Your awards"; the Shop card said "Awards"). Business's carousel is headed "Business" (was "Analytics"). Promote's rows read "Prints · Cards, banners and tarps with your QR" and "Gifts · Buy gifts to put on a quote". Business's row reads "Booked this month · N events since the 1st", apart from the carousel's Booked card (last 30 days / 12 months).
- **Guard:** `app/vendor-dashboard/shop/the-shop-tiles-are-their-simplest.test.ts` (red on main, five tests). Word- and row-pinning guards moved with the change.
- **Not in this change:** taking the pinned "Shop · Promote ▾ · ⚙" row off Promote, and hiding Badges' "Choose what shows on your Shop" (it saves a pick nothing reads). Each removes a control the port baseline holds (`lint:port-controls`), so each needs that baseline redrawn on purpose.
- No migration, no new route, no new server action.

SPEC IMPACT: Small. Renames the 14 Dec screen "Your awards" to "Badges" (as its tile), and changes the 1 Dec drawing's Business row words and Promote row lines. Worth a DECISION_LOG line by the owner.
