## 2026-12-21 · feat(makers): the Shoe Maker gets its shop side — the Toolkit tool, the chat's ＋ tiles, the invite card

Owner, 21 Dec 2026: *"make ring maker and other makers live"*. Step S3 of the Shoe Maker plan (specs SHOE_MAKER_PLAN_2026-12-12): the shell the Cake and Gown Makers already have, copied for a shoemaker.

- **Toolkit:** `shoe_tool` joins `PAID_STORE_TOOLS` and `MAKER_STORE_TOOLS` (paid by the month or the year, Pro or Ultra). It is shown to, and served by, a shop with a `custom_made_shoes` card only (`SHOE_KINDS` in `lib/shoe-maker.ts`, the one list, like `CAKE_KINDS` and `GOWN_KINDS`). Its guide, icon and "what it adds" lines are in.
- **Shop › Your widgets › Shoe Maker:** a panel that says whether it is on. Locked: the shared lock words and the Toolkit door. On: how clients reach it, and "See what clients see" (the designer in preview; nothing is sent).
- **The chat:** the client's ＋ › Design shoes (full width, at the end of Ask) and the shop's ＋ › For your service › Ask for a shoe design, which posts the invite card "Design your shoes with us". Both are drawn only when the shop's Shoe Maker is open (`shoeAction` op `status`); a failed read draws neither.
- **Server:** `app/_components/shoe-maker/shoe-actions.ts` rides the existing `supplierScan` dispatcher (no new action). The invite asks the ＋ plan gate before it posts. The gate is the one maker door (`readShopMakerOpen`, `lib/shoe-maker.server.ts`).
- **Branding:** the designer's drawing carries the shared corner mark (the shop's logo, or the Setnayan line). The shoe is a flat drawing, so there is no floor print.
- **Still dark:** `MAKERS` keeps `tool: null` and the two stored price rows stay off, so no shop holds the Shoe Maker yet and no tile shows. Step S6 switches it on. Sending a design (S4) and fit, build sheet and quote lines (S5) come next.
- **Money:** none. No price is typed, read differently or changed.
- **Guards:** `lib/the-shoe-maker-has-a-shop-side.test.ts` (new, mutation-checked); updated the Toolkit, trial, widgets and ＋ tile guards for the new tool.
