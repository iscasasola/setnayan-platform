## 2026-12-09 · fix(widgets): the Cake Maker, Attire Maker and Song bank "Open" land on their own maker

The same loop as B4 (the Scanner, #8936), for three paid widgets. Toolkit › <widget> › Open, and the item page's Where it works › On its own, went to `/vendor-dashboard/shop?tool=<key>#tools`. Shop's old `#tools` anchor lands back on the Toolkit, and the Shop face no longer draws Your widgets, so Open went round in a circle.

- `lib/supplier-store.ts` holds one list, `WIDGETS_OPEN_OVER_SHOP` (Scanner · Cake Maker · Attire Maker), with `opensOverShop`. `widgetOwnHref` uses that list:
  - the Cake Maker opens `?maker=cake_tool` and the Attire Maker opens `?maker=attire_tool` (`routes.vendorDashboard.shop.maker`);
  - the Song bank opens its own page, Your songs (`/vendor-dashboard/repertoire`).
- `shop-maker-over.tsx`: `SHOP_MAKER_KEYS` spreads that list, so Shop mounts the shipped maker over its face for each.
- `shop-makers.tsx`: the asked widget's own panel (`CakeMakerPanel`, `GownMakerPanel`) opens on arrival, and closing clears the address.
- 🔒 `app/vendor-dashboard/shop/each-widget-opens-its-own-maker.test.ts`: one test per widget. Each Open is a route that exists, is not forwarded away, and opens that widget.
- Re-aimed: `the-scanner-door-opens-the-scanner.test.ts` and `lib/supplier-store.test.ts`.
- Not changed: the other widgets (the on-the-day and client-page ones) still open `?tool=<key>#tools`.

SPEC IMPACT: None.
