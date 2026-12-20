## 2026-12-20 · feat(makers): the Shoe Maker's designer is in the app, open to a Setnayan admin, not on sale

Owner, 20 Dec 2026: *"gown, cake, shoemaker, ring maker, bag maker"* (the makers to build). This is the first of two parts: the designer and its lab. The shop side (the Toolkit sale, the chat tile, the design card, the saved design) is the second part and is not in this PR.

- **What an admin can do now:** Admin › Studio › Makers has an Open button on the Shoe Maker row. It opens the designer on the sample shop. Nothing is sent or saved; the last button is Done.
- **The designer** (`app/_components/shoe-maker/shoe-designer.tsx`) wears the Cake Maker's frame (its CSS module is reused, so the makers stay one look). Five steps:
  - For: bride, groom, entourage, flower girl, ring bearer; then the type (heels · pumps, sandals, flats, wedge, block heel; oxford, loafer, derby, monk strap; Mary Jane, loafer).
  - Shape: heel height, toe shape, strap. Only what the type can take is offered.
  - Look: material (satin, lace, leather, suede, glitter, velvet), colour (the event's Mood Board colours first when handed in, then a house list), embellishment, sole colour.
  - Size: PH, US or EU on a small guide chart, and the width. The size is optional and the chart says it is a guide.
  - Notes: free text, and the design in words.
- **The drawing** (`shoe-figure.tsx`) is one flat 2D side view in SVG layers: foot outline, heel, sole, upper, material, strap, embellishment. It reads `ShoeFigureSpec` only.
- **The rules** are in `lib/shoe-config.ts` (the catalog, `fitShoeConfig`, `sanitizeShoeConfig`, which refuses and never repairs) and `lib/shoe-maker.ts` (the design's words).
- **Registry:** `MAKERS` shoe row is now `built: 'app'`, still `tool: null`. So `readShopMakerOpen` answers false for every shop: nothing is sold, nothing is unlocked.
- **Money:** none. No price is shown, read or changed. The stored Shoe Maker price rows stay off.
- **Lab:** `/dev/shoe-maker-lab` (`?view=designer|send|mood|figures`), dev only.
- **Guards:** `lib/shoe-maker.test.ts` (9 tests), `app/dev/shoe-maker-lab/the-lab-never-ships.test.ts`; `app/admin/studio/makers-open-for-admins-only.test.ts` test 5 now holds "in the app for an admin, not on sale".
- **Not in this part:** reference photos, saving a design, sending it to a shoemaker, the Toolkit sale and renewals. They need a migration and the price switch, which wait for the owner.
- **Server actions:** none. No migration. No email.

SPEC IMPACT: Yes, for the owner and controller to record (the corpus is not edited by this PR). `SHOE_MAKER_PLAN_2026-12-12.md` holds the app build behind the Carmina gate (S2), puts men's shoes after V1, and draws the shoe in 3D. This PR builds a 2D designer now, with men's and children's types, on the owner's 20 Dec word. It is admin-only and not on sale, so the plan's S6 price switch and S4 migration GO are untouched.
