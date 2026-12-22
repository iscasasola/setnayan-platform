## 2026-12-22 · feat(shoe-maker): v2 · entourage pairs

Owner, 22 Dec 2026: "keep building the next versions of the makers". Shoe Maker plan §4.2 (owner 12 Dec: yes).

- **One design, a pair per person.** The designer has a new Entourage step: add pairs of the same design for the maid
  of honour and bridesmaids (a women's design), the best man and groomsmen (a men's one), or flower girls and ring
  bearers (a children's one). Each pair has a name (needed), its own size from the guide chart (or "the shoemaker
  measures") and its own width.
- **The shop decides how many.** Shop › Your widgets › Shoe Maker has "Pairs on one design" (the client's own and the
  entourage's; 1 = no entourage pairs). A library saved before this reads as 12. Send is checked against it again on
  the server.
- **The card and the message** carry one Entourage row with every pair (name, role, size).
- **The build sheet** has an Entourage pairs page: one row per pair with its size, width and the estimated foot length
  and width ("est."), and a tick box for the fitting.
- **The quote:** each pair is the same design, so the shop's own prices count once per pair and the lines say
  "× 3 pairs". One pair is quoted exactly as before. No price in code.
- **Warnings:** a pair with no size, and pairs sized from the chart, are advice only. The three warnings that block an
  order are unchanged (the client's own feet).
- No migration (the design and the library are stored in their existing columns).

SPEC IMPACT: None (implements SHOE_MAKER_PLAN_2026-12-12 §4.2 as written).
