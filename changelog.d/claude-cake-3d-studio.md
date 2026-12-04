## 2026-12-01 · feat(cake-maker): the approved 3D cake studio drives the Cake Maker's 3D view

The Cake Maker's live cake (the designer's stage and the design card's still) is now the approved v2 3D cake
(Setnayan-specs `prototypes/cake_3d_detail_2026-11-28/cake_3d_detail_fable.html` at 584f5389 + the batch-3 fixes),
ported as `apps/web/lib/cake-3d/engine.ts` and mounted by `app/_components/plan3d/kit/cake-figure-3d.tsx`:

- a full picture set per finish (colour, bumps, shine) tinted to the couple's first colour; a second colour tints the ribbon and petals;
- one RGBE studio map through PMREM, ACES tone mapping;
- lathe tiers with a small rounded lip, stacked flat, with only a thin contact line where a tier sits;
- every accent modelled from the tier's own outline, per tier; the flowing accent across its tier range; toppers, plaque, cupcakes;
- the same `CakeFigureSpec` the 2D picture draws (1–10 tiers, a shape and height per tier, the cut tier marked by the knife).

Honest states: a ring with the real share of pictures fetched; a plain reason + Try again + Show 2D if they fail; the
shared `ContextLostNotice` when a phone takes WebGL away. It turns once into place, then draws only when something
changes. three.js and the pictures (`public/cake-3d/`, fetched per finish) load only when a cake opens in 3D.

Who may open it is unchanged: Admin › Studio › Makers (preview, Send off) through `canOpenMaker`; shops only when they
hold the Cake Maker, through `readShopMakerOpen`. Guard: `lib/cake-3d/the-3d-cake-stays-behind-the-maker-gate.test.ts`.
No migration, no price, no new action.

SPEC IMPACT: None — builds the approved prototype as drawn; the corpus prototype stays the reference.
