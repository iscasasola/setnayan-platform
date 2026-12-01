## 2026-12-01 · feat(makers): each maker serves the services the owner ruled; a new "Bridal bags & clutches" service

- **Cake Maker** now also serves **dessert table** shops: the Toolkit suggests it to them, and a dessert-table card prices a cake design, so Make a quote opens with its price.
- **Attire Maker (Gown)** now serves the made-to-order gown and dress services: debut gowns, mother-of-the-bride gowns, bridesmaid dresses, ninang attire, flower girl dresses and the three Filipiniana styles. Not rentals.
- **New service, "Bridal bags & clutches"**, under Gowns, Barong & HMUA › Jewellers & Accessories (migration `20271372671238`). No price: suppliers set their own.
- The Shoe, Bag, Stylist, Bouquet and Jewellery makers' services are recorded in `lib/makers.ts` (`PLANNED_MAKER_SERVICES`) for when each is built. Nothing new shows anywhere yet.

Guard: `lib/each-maker-serves-the-ruled-services.test.ts`.

SPEC IMPACT: None — applies specs DECISION_LOG 2026-12-01 "WHICH SUPPLIER SERVICES EACH MAKER IS FOR" (b92f5202).
