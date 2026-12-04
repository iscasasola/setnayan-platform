## 2026-12-01 · feat(gown-maker): the Carmina fabric surfaces on the 3D gown

The fabrics round of the Carmina prototype (specs `prototypes/gown_maker_2026-11-27/_fabrics.html`, round 3, PR #11 "Gown Carmina: fabrics first"), built into the shipped Design step. The 18 fabrics, their sheen, drape and weight, and the colour families were already on the step; this adds the cloth's surface up close.

- **Every fabric has its weave** (`lib/gown/fabric/surf.ts`): satin, mikado, taffeta, crepe, chiffon, tulle, organza, lace, sequin, velvet and the rest map to 18 weave families, each a seamless tile of relief and shine drawn in code at real thread scale (no photos, no downloads).
  - A tile is drawn the first time a fabric needs it, in idle time, never on the tap that picked it, and kept for the visit (`app/_components/plan3d/kit/gown-surf.ts`).
  - The colour she picks stays the cloth's own: the shade between threads deepens it, never greys it, and the average stays v213's.
- **In the light** (`lib/gown/fabric/surf-shader.ts`, after the v207 feel shader): the satins' lustre band, mikado's broad sheen, taffeta's tinted glints, sequin discs that flash one at a time, velvet's nap, the sheers' thread and gap, and in Studio the room's even fill in place of part of the hemisphere fill. Same three lights; no shadow map; no extra pass.
- **Lace** shows her picked lace's motifs placed at random over the net (no lace picked: the shoe maker's spray, so gown and shoes match) (`lib/gown/fabric/surf-lace.ts`).
- **Phones stay cool:** three levels of detail chosen each frame from how much cloth one pixel covers. From afar the weave code is not compiled in at all; half-body reads one projection; close up the full surface. Each level compiles once.
- **The weave close-up:** tapping a fabric turns her a little and frames about 12 cm of the skirt front, a fifth of the way from the waist to the hem, where its folds begin, so satin shows its bands down each fold (the fitted bodice has none). The orbit may come that near while the close-up is on (`lib/gown/stage/focus.ts`, `weave`).
- The sequin sparks coarsen from afar (`feel-shader.ts`), and lace and sequins no longer draw the older weave texture under the new surface (`weave.ts`).
- **Not in this PR** (follow-ups): the contact shade, the strap shade and the leg seen through thin cloth are wired but off; Battery saver's cap on surface detail; the photo relief tile; the veil, illusion, sleeves and accent materials taking the surface.

SPEC IMPACT: None. It builds the approved Carmina fabrics round (CARMINA-FABRICS-REPORT); no price, no migration.
