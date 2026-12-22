## 2026-12-22 · feat(makers): the Jewellery Maker makes bridal headpieces and flower-girl tiaras (V2, step 3)

Owner, verbatim: *"keep building the next versions of the makers"*. Headpiece and tiara are already among the jewellery services the owner added.

- **Jewellers tick Headpieces** in *What you make*, then the bases they make (tiara, headband, hair comb) each with their labour, the metal motifs (leaves, vine, scrolls, clean bars) each with their labour, whether they set pearls (with a price for each pearl), and whether they make bridal sizes, flower-girl sizes or both. The metal is priced by weight from their dated metal prices; small stones from the rings' small-stone price.
- **Couples design a headpiece**: who it is for (a bride or a flower girl, each with its own head size), the base, the span across the front and the height, the motif, and stones, pearls or both (with their sizes; the counts follow). Check refuses a span wider than the wearer's head and warns of a tall tiara on a child or a wide comb. The 3D stands it as on a jeweller's display, on the ring studio floor, with the ring's own cut stones and a lustrous pearl.
- **The jeweller's side**: the same card and Make a quote prefill (making the piece, the motif, metal by estimated weight, small stones, each pearl, the finish; unpriced items are said), and a build sheet with the front drawn across the page at 1:1, a comb's teeth included.
- No migration (the piece kind was allowed with the earrings). No price, fee or rule changes.
- 🔒 `lib/the-jewellery-maker-makes-headpieces.test.ts`.

SPEC IMPACT: RING_MAKER_PLAN_2026-12-12 §11.4 — headpieces and flower-girl tiaras join the same tool.
