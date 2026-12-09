## 2026-12-09 · fix(widgets): every widget's "Open" lands on its own home, never back on the Toolkit

The rest of the widget Open loop (after the Cake Maker, Attire Maker and Song bank). Toolkit › <widget> › Open, and the item page's Where it works › On its own, still went to `/vendor-dashboard/shop?tool=<key>#tools` for 16 widgets:
- the on-the-day ones (Song Desk, Emcee script, Floor Command, Run of show, Headcount, Live Watch, Live reviews, Papic camera);
- the client-page ones (Production sheet, Hand over, Seat plan);
- Shot list and Issues log;
- Spaces, Papic challenge and 3D plan.

Shop's `#tools` anchor sends that address to the Toolkit, so Open went round in a circle.

- `lib/supplier-store.ts`: each widget's home is now read from its own door (`SPECIALIZED_TOOLS`), not a list kept by hand.
  - **Over Shop** (`?maker=<key>`): the Scanner, the Cake and Attire Makers, and every widget that runs on booked events.
  - **A `page` widget:** its own page.
  - **Shot list and Issues log:** On the day. Their item page shows one row for it.
- `shop-maker-over.tsx`: for a booked-events widget, Shop reads the shop's booked days still ahead. It uses the same read and the same one-row-per-day rule as On the day (`fetchVendorRoomEventsDetailed` → `collapseToPickerDays`). Before this, nothing passed `booked`, so the panel could only say "Couldn't load". A read that didn't finish and found nothing stays "Couldn't load", never "no events".
- 🔒 `each-widget-opens-its-own-maker.test.ts` has one test per widget: its Open is a real page, not forwarded away, and opens that widget. A further test checks that the booked days reach the panel.
- Re-aimed: `the-scanner-door-opens-the-scanner.test.ts`, `the-shop-tab-is-v113.test.ts`, `lib/supplier-store.test.ts`.

SPEC IMPACT: None.
