## 2026-12-22 · feat(makers): a jewellery set takes any piece the shop makes; Make a quote shows the set (Jewellery Maker V2.1)

Owner, verbatim: *"keep building the next versions of the makers"*.

- **Any piece can join the set from Send**: *Send together as a set* now lists every other piece the jeweller makes, not
  only the ones the couple opened in this visit. A piece not designed yet reads *Add earrings* (or necklace, headpiece,
  rings). It joins with the maker's starting design, fitted to what the shop offers, and says so with an *Open* button
  to change it. Opening a piece from Send keeps the set together. Unticking a piece added only for the set drops it.
- **The jeweller's Make a quote shows the set**: a *💍 Jewellery set* box says the lines came together as one set and
  lists every line under its piece (Rings, Earrings, …), naming the card's own line. Any other quote looks exactly as
  before. The set's offer and lines are unchanged: no new price.
- No migration. No price, fee or rule changes.
- 🔒 `lib/a-jewellery-set-takes-any-piece-the-shop-makes.test.ts`.

SPEC IMPACT: RING_MAKER_PLAN_2026-12-12 §11.4: any piece the jeweller makes can be added to a set from Send.
