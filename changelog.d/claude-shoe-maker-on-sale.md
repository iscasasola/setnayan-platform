## 2026-12-21 · feat(makers): the Shoe Maker is on sale in the Toolkit

Owner, 21 Dec 2026: *"make ring maker and other makers live"*. Step S6 of the Shoe Maker plan (specs SHOE_MAKER_PLAN_2026-12-12 §8).

- **Migration `20271388628040`:** the two stored Shoe Maker rows (month and year) are switched on, and their description now reads like the Cake Maker's instead of "Not on sale until the Shoe Maker is built". No price is named or changed — the prices the owner set stand. The free week works as for every maker.
- **The app:** the Shoe Maker names its Toolkit tool, so a shop that holds it opens it (an admin still opens it any time). A shop sees it in the Toolkit with its price and the free week, and once held, the Shop panel, the client's ＋ tile, the invite, the designer, the design card and the build sheet open.
- **Left for the owner:** the plan's check with a real shoemaker.
- **Guards:** `makers-open-for-admins-only.test.ts` now says the Shoe Maker is on sale and that switching it on names no price; `shoe-maker.test.ts` test 8 and the two maker price db tests follow. Each was mutation-checked.
