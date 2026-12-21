## 2026-12-21 · feat(makers): the Ring Maker is in the app (RING_MAKER_PLAN R2 + R3, admin-only until R5)

Owner, verbatim: *"make ring maker and other makers live"*.

- **The Ring (Jewellery) Maker** is built into the app from the approved R0 prototype: the 3D ring studio (`lib/ring-3d/`, three.js, loaded only when the maker opens), six starting sets, each piece's band, stones, setting and metal, the fit of a stack in 3D, engraving, and each partner's finger size in mm.
- **In a chat with a jeweller** (when the jeweller has it): the couple's ＋ › *Design a ring*, the jeweller's ＋ › For your service › *Ask for a ring design* (an invite card), and the sent design as its own card. The couple's card shows the design and "The jeweller prices this design in the chat" — **never a cost**. The jeweller's card has *Make a quote*, prefilled from **their own library prices**; anything unpriced is said, never guessed.
- **Sizes** are stored in mm. The jeweller picks the scale (ISO, or their own chart); no size table is invented.
- **Admin › Studio › Makers** has a *Ring Maker* row that opens it in preview (sending off). It is **not on sale yet** (`tool: null`), so no shop holds it and no couple sees its doors until the R5 switch-on.
- Rides the existing `supplierScan` dispatcher (`op: 'ring_tool'`): zero new server actions.
- Migration `ring_maker_shop_and_designs`: `vendor_ring_makers` (the jeweller's library; shop members read) and `ring_designs` (a sent design; thread members read). RLS as the Cake Maker's tables; only the server writes. No price column.
- Data export: `ring_designs_sent` (the couple's own sent designs).
- 🔒 `lib/ring-3d/the-3d-ring-stays-behind-the-maker-gate.test.ts`, `lib/ring-maker.test.ts`; registry tests updated.

SPEC IMPACT: RING_MAKER_PLAN_2026-12-12 R2 and R3 done.
