## 2026-11-30 · feat(admin): Setnayan admins open every maker any time — one registry, one rule (Studio › Makers)

Owner: *"allow admin account to access these makers anytime. Cake maker, Gown maker, shoe maker"* · *"setnayan Admin
accounts. not supplier admin accounts. suppliers need to purchase these"* · *"and all future makers"*.

- **One registry, one rule** — `lib/makers.ts`: `MAKERS` (cake · gown · shoe) and `canOpenMaker(viewer, maker)`. A
  Setnayan admin opens every maker built in the app, always; anyone else only when the shop holds it; a prototype opens
  for nobody. A maker added to `MAKERS` is admin-open with no other change.
- **One door for the shop side** — `lib/makers.server.ts` `readShopMakerOpen` reads the Toolkit hold and asks
  `canOpenMaker`. `readShopCakeToolOpen` and `readShopGownToolOpen` now go through it (same result as before: the
  `cake_tool` / `attire_tool` purchase).
- **Admin › Studio › Makers** (`/admin/studio?tab=makers`, behind `requireAdmin()`): one row per `MAKERS` entry.
  - Cake Maker: the shipped `CakeDesigner` on a "Sample shop" (`cakeShopTemplate()`, no cake card so no invented price)
    in the new `preview` mode — Send is replaced by a disabled "Preview: sending is off" and never calls `cakeAction`.
  - Gown Maker (the Toolkit's Attire Maker): the shipped `GownDesigner` without `send`. First production door to the
    bride-side designer.
  - Shoe Maker: prototype only (owner: "a plan, prototype only, not to build yet"); the row says so, no button.
- Nothing is granted to any shop; suppliers still buy the makers. Neither maker was behind a `NEXT_PUBLIC_*` flag.
- Guard: `app/admin/studio/makers-open-for-admins-only.test.ts` (7 tests, incl. "no maker gate is read around the
  shared rule"); `lib/gown-maker.server.test.ts` § 5 follows the gown gate to its new door.

SPEC IMPACT: None (an admin review door and an internal refactor of the makers' gate; no product rule changes).
