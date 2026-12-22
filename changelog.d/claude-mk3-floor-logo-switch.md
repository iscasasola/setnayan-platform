## 2026-12-22 · feat(makers): every maker has the shop's "Logo on the floor" switch

- **Shops:** the Cake, Shoe and Bag makers now have the same "Logo on the floor" switch the Gown (Attire) and Jewellery makers already had, under Shop branding in each maker's settings. Off means the 3D preview has no floor print; the corner mark ("made with Setnayan") always stays. It is on by default, so nothing changes for a shop until it turns the switch off.
- **Couples:** in those three makers, the floor print now follows the shop's switch, as it already did in Gown and Jewellery.
- **How it is stored:** the same way Gown and Jewellery store it, as `floorLogo: false` in the shop's own maker options (the `options` jsonb row each maker already has). One rule reads it, `makerFloorLogoOn` (lib/maker-brand.ts). There is no new column and no migration.

Guard: `lib/every-maker-has-the-floor-logo-switch.test.ts`. `lib/the-makers-draw-the-shops-own-logo.test.ts` test 3 is repointed from `floor: true` to the switch.

SPEC IMPACT: None. This makes the five makers match the maker-brand rule ("A shop's switch turns it off; the corner stays").
