## 2026-12-01 · feat(gown-maker): the Carmina fabric surfaces, finished (Gown Maker part 3)

Part 2 (#8605) left four follow-ups. This PR builds all four from the Carmina fabrics round (specs `prototypes/gown_maker_2026-11-27/_fabrics.html`, round 3: `surfAO`, `surfStraps`, `surfLegs`, `surfAdopt`, `surfPhotoTile`, `surfStill`).

- **The three quiet effects are on** (`lib/gown/fabric/surf-effects.ts`):
  - **Contact shade:** the fold valleys, the waist, under the bust and where the skirt meets the floor. It is worked out from the cloth's rest shape on a rebuild only, so it never flickers as she swings. It is measured against the cloth's own spacing, so thin, default and severe bodies shade alike.
  - **Strap shade:** a soft shade on the bodice where each strap is sewn on.
  - **Leg through thin cloth:** with thin, single, unlined cloth her leg shows as a faint shadow. A lining or a petticoat stops it.
  - All three live in the cloth's own shader: no light, no shadow map, no pass.
- **Battery saver caps the surface detail.** The quality setting now reaches the stage's body. Battery saver draws at most the lighter surface (one projection, one plain look-up), even in the weave close-up (`gownSurfMaxLevel`).
- **The design card's still is sharper.** `GownStill` draws at up to 2 pixels a point (supersampled on a computer). The surface measures its fade and level in the stage's own pixels, so no detail pops in or out (`gownStillDpr`). Battery saver keeps the stage's ratio.
- **Photo relief tile** (`lib/gown/fabric/surf-photo.ts`):
  - A fabric photo at its true size (cm) is printed on the gown, and its fine detail becomes the relief and shine in place of the stock weave.
  - The stage takes it as `fabricPhoto`. No page passes a shop photo yet; the lab shows it with a sample photo.
- **The other cloths take the surface:** the veil, the illusion tulle, sheer sleeves, the overlay, a sheer cape and accent straps. Each keeps its own light and compiles its own program, and all follow the level of detail.
- Lab: `/dev/gown-maker-lab?view=surface&fx=effects|saver|still|others|photo|time`.

SPEC IMPACT: None. It builds the approved Carmina fabrics round (CARMINA-FABRICS-REPORT); no price, no migration.
