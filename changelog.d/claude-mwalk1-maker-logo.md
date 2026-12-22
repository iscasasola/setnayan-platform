## 2026-12-22 · fix(makers): every maker draws the shop's logo by one rule — an uploaded logo too

- **One rule for all five makers.** The Shoe Maker signed a shop's uploaded logo and showed it; the Bag, Cake, Gown (Attire) and Jewellery makers took only a pasted https link, so a shop that uploaded its logo — the usual way — saw it in the Shoe Maker and the plain Setnayan line in the other four.
- Now every maker's open read goes through `makerShopLogoForOpen` (`lib/maker-brand.server.ts`): a pasted https link as it is, an uploaded logo signed by the public-bucket-only signer (the storage key never reaches the browser), anything else none. A logo that can't be loaded still falls back to the Setnayan mark on the floor.

Guard: `lib/the-makers-draw-the-shops-own-logo.test.ts` (2 and 6; sabotage-checked), `lib/the-shoe-maker-has-a-shop-side.test.ts`.

SPEC IMPACT: None — the ONE maker branding (owner 1–2 Dec 2026) now reaches shops with uploaded logos in every maker.
