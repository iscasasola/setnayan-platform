## 2026-11-30 · feat(admin): Setnayan admins open the Cake, Gown and Shoe makers any time (Studio › Makers)

Owner: *"allow admin account to access these makers anytime. Cake maker, Gown maker, shoe maker"* · *"setnayan Admin
accounts. not supplier admin accounts. suppliers need to purchase these"*.

- New wired Studio tab `/admin/studio?tab=makers` (behind `requireAdmin()`): three rows.
  - **Cake Maker**: Open → the shipped `CakeDesigner`, seeded with `cakeShopTemplate()` on a "Sample shop", in the new
    `preview` mode (Send replaced by a disabled "Preview: sending is off"; a press never calls `cakeAction`). No cake
    card, so no invented price.
  - **Gown Maker** (the Toolkit's Attire Maker): Open → the shipped `GownDesigner` on the starting design and the stock
    fabrics, without `send` (its last step is Done). This is the first production door to the bride-side designer.
  - **Shoe Maker**: prototype only in the specs repo (owner: "a plan, prototype only, not to build yet"); the row says
    so and has no button.
- Nothing is granted to any shop: suppliers still buy the makers in the Toolkit (`PAID_STORE_TOOLS`,
  `readShopSpecialToolOpen` untouched). Neither maker was behind a `NEXT_PUBLIC_*` flag.
- Guard: `app/admin/studio/makers-open-for-admins-only.test.ts`.

SPEC IMPACT: None (an admin review door; no product rule changes).
