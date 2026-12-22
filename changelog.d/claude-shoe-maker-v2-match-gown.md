## 2026-12-22 · feat(shoe-maker): v2 · Match my gown, and lace on a pair

Owner, 22 Dec 2026: "keep building the next versions of the makers". Shoe Maker plan §4.1 (owner 12 Dec: yes).

- **Match my gown:** in a chat with a shoe shop, the bride's Look step offers "Match my gown · Ivory · Crepe · Alençon
  lace" when she has a gown design in the same event. It reads her latest gown design the same way the Bag Maker does
  (on her own session), and of it only the colour, the fabric and the lace. Never her measurements, never the gown
  shop's prices. A failed read leaves the button out; nothing is blocked.
- The gown's fabric becomes the nearest shoe material (lace stays lace, velvet stays velvet, sequin becomes glitter,
  any other fabric covers the shoe as satin). The gown's own fabric name is kept on the design, so the shoemaker reads
  "Matches: Her gown: Ivory · Crepe · Alençon lace" on the card and the build sheet. Her lace goes on as a lace overlay
  when the shop offers one.
- Changing the colour, material, embellishment or lace afterwards takes the "matched" mark off.
- **Lace:** a pair with a lace upper or a lace overlay now picks its lace motif (the gown's six stock motifs). Designs
  sent before this read as before (no lace motif, not matched).
- No price anywhere, no migration (the design is stored in its existing column).

SPEC IMPACT: None (implements SHOE_MAKER_PLAN_2026-12-12 §4.1 as written).
