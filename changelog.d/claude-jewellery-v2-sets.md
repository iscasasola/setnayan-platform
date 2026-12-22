## 2026-12-22 · feat(makers): send a jewellery set together — one card, one quote, one build sheet (Jewellery Maker V2)

Owner, verbatim: *"keep building the next versions of the makers"*.

- **Couples send a set**: when their jeweller makes more than rings, Send offers *Send together as a set* with the other pieces they designed (rings, earrings, necklace, headpiece). Tick them and the last button says *Send the set to …*: one "Jewellery set" message, one card. Nothing ticked sends the one piece as before. Each piece is checked exactly as a single send checks it.
- **The jeweller's card**: *Jewellery set · New*, every piece under its own name. **Make a quote** prefills one quote with a section per piece (each line named by its piece, from the shop's own prices; unpriced items are said by piece). **Build sheet** prints every piece's pages in one book, numbered across the set ("Page 2 of 4 · Earrings").
- **The couple's card**: *Your jewellery set · Sent*, no prices; *Open in Jewellery Maker* reopens the whole set with every piece ticked.
- A newer set marks the older one replaced. Single designs and their cards are unchanged.
- Migration `20271389554680_jewellery_maker_sets.sql`: one nullable column, `ring_designs.set_id` (and a partial index). Read under the table's existing chat-member rule; no new grant or policy. Exposure baseline updated for the one column.
- No price, fee or rule changes.
- 🔒 `lib/the-jewellery-maker-sends-a-set.test.ts`.

SPEC IMPACT: RING_MAKER_PLAN_2026-12-12 §11.4 — the pieces under the same tool can be sent and quoted as one set.
