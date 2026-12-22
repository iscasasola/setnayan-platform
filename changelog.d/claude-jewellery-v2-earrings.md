## 2026-12-22 · feat(makers): the Jewellery Maker makes earrings (V2, step 1)

Owner, verbatim: *"keep building the next versions of the makers"*. Specs RING_MAKER_PLAN_2026-12-12 §11.4: *"Rings only in V1. Earrings and necklaces come later, under the same tool"*.

- **Jewellers tick what they make**: Shop › Specialized tools › Jewellery Maker has a new *What you make* list (Rings, Earrings). Earrings add the styles made (studs, drops, hoops), the jeweller's own labour for making a pair, and the backs offered (push, screw, French hook, lever, hinged snap). Everything else — metals and their dated per-gram prices, stones, shapes, settings, finishes, small stones — is the same library the rings use. A library saved before today reads as rings only.
- **Couples pick the piece**: when the jeweller makes more than rings, the maker opens as *Design jewellery* with Rings · Earrings at the top; each piece keeps its own draft. Earrings are a matching pair: style, drop length and the small stone at the ear, or the hoop's size, thickness and front stones; the stone, shape, size and setting; the back; metal and finish; Check (with *See it real*) and Send. The 3D shows the pair standing up in the ring studio, with the ring's own gem light, heads and metals.
- **The jeweller's side**: the same design card (*Jewellery design*), *Make a quote* prefilled from their own prices (making the pair, metal by estimated weight, the stones per carat, the setting × 2, small stones, the finish; anything unpriced is said, never guessed), and a printable build sheet with the pair's facts and a 1:1 front view. A newer pair of earrings never marks the ring design replaced.
- Migration `20271388959189_jewellery_maker_more_pieces.sql` adds `ring_designs.piece_kind` (default `ring`, so every existing row reads as before). The library's new keys are optional inside `vendor_ring_makers.options`. No price, fee or rule changes.
- 🔒 `lib/the-jewellery-maker-makes-earrings.test.ts`.

SPEC IMPACT: RING_MAKER_PLAN_2026-12-12 §11.4 — earrings are in, under the same tool; necklaces and headpieces follow.
