## 2026-12-22 · feat(bouquet-maker): the Bouquet Maker in the app, admin only (plan B1)

Owner, 22 Dec 2026: "keep building the next versions of the makers".

- New maker `bouquet` in the registry (`lib/makers.ts`) with `tool: null`: it is in the app but NOT on sale. A
  Setnayan admin opens it from Admin › Studio › Makers ("Not on sale to shops yet"); no shop can hold it — no Toolkit
  tool, and its two stored price rows stay off. Its four florist services stay recorded for the sale phase.
- The approved prototype (P5) is ported as `lib/bouquet-3d/engine.ts`: seven flowers (rose, peony, ranunculus, tulip,
  calla lily, phalaenopsis, the waling-waling look), baby's breath, a sampaguita garland, eucalyptus and ruscus; six
  shapes from round to boutonniere; satin, lace or twine wrap with a bow and pearl pins; on the stand in its gold
  holder, held in a hand, or every entourage copy side by side. The prototype's levels of detail and its
  shadow-on-change rule are kept for phones.
- The designer (`app/_components/bouquet-maker/bouquet-designer.tsx`) follows the Bag Maker's house layout: Basic,
  Complete and Expert; Shape, Size, Flowers, Accents & greens, Wrap, Copies and Check; the florist's card on Check.
  It opens on a sample florist with the sample library; Send is off and nothing is saved.
- The floor print carries the shop's own logo (or the Setnayan mark), through the one maker branding.
- `/dev/bouquet-maker-lab` shows it on fixture data in development (404 in production).
- No migration, no price, no fee change.

SPEC IMPACT: None (implements BOUQUET_MAKER_PLAN_2026-12-22 B1 as written).
