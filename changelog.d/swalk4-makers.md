## 2026-12-23 · chore(makers): no Stylist Maker is planned; the Bouquet Maker is held to the kept-draft rule

Owner, 23 Dec 2026, on the Stylist Maker: *"i don't think this is a feasible maker for us"* · *"each stylist has a unique
approach of designing"*; and on hair and makeup: *"we do not need HMUA maker"*.

- `lib/makers.ts`: the Stylist list leaves `PLANNED_MAKER_SERVICES` and its key leaves `PlannedMakerKey`; the comment says
  neither maker is planned, and that the six on sale are the whole set. Nothing on screen changes: no page named either one.
- Guard: `lib/each-maker-serves-the-ruled-services.test.ts` fails if a stylist or hair-and-makeup maker is listed, given a
  row or put in the Toolkit.
- `lib/maker-design-drafts-are-kept-until-sent.test.ts` now checks all six makers (Bouquet added): the design in progress
  is kept on this device until Send.

SPEC IMPACT: DECISION_LOG rows 2026-12-23 "NO STYLIST MAKER" and "NO HAIR-AND-MAKEUP MAKER".
