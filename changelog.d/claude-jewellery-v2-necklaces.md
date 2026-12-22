## 2026-12-22 · feat(makers): the Jewellery Maker makes necklaces and pendants (V2, step 2)

Owner, verbatim: *"keep building the next versions of the makers"*. Specs RING_MAKER_PLAN_2026-12-12 §11.4: *"Rings only in V1. Earrings and necklaces come later, under the same tool"*.

- **Jewellers tick Necklaces** in *What you make*, then the chains they make (cable, curb, box, rope, snake) with their own labour for each, the clasps they offer (lobster, spring ring, box) each with its own price, and whether they make pendants (with their labour for the bail and finishing). The chain's metal is priced by weight from the jeweller's dated metal prices; a pendant's stone, setting and small stones from the lists the rings use.
- **Couples design a necklace**: the chain and its width, a named length (choker, princess, matinee, opera) or any length from 35 to 90 cm, the clasp, and a pendant built from the ring's own stones, shapes and settings on a fixed or sliding bail. Check warns of a heavy pendant on a fine chain, and refuses a chain too wide for the bail. The 3D lays the necklace flat in the ring studio at its true length, links and all, with the pendant face up at the bottom; Close look goes to the pendant.
- **The jeweller's side**: the same card and Make a quote prefill (making the chain, metal by estimated weight, the clasp, the pendant, its stone and setting, small stones, the finish; unpriced items are said, never guessed), and a build sheet with a 1:1 chain sample and the pendant at 1:1.
- No migration (the piece kind was added with the earrings). No price, fee or rule changes.
- 🔒 `lib/the-jewellery-maker-makes-necklaces.test.ts`.

SPEC IMPACT: RING_MAKER_PLAN_2026-12-12 §11.4 — necklaces and pendants are in, under the same tool.
