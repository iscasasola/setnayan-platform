## 2026-12-02 · feat(supplier-look): 2027 supplier colours — Luminous Blue Hour, light and dark

The owner approved the drawing (specs `prototypes/dashboard_colours_2027_2026-12-02/index.html`) with "Approve, build it". During the build he then dropped Energy Orange for the couple side: "the older one looks better". The couple side keeps today's terracotta. Only the supplier look changes, and only through tokens.

- **Light** (`supplier-look.css`):
  - The main button, toggle and band are `#1F5FD6` with white words (5.73:1). Hover is `#1C56C1`.
  - The washes, ghost, chips, fields and accent-soft are the 3rd colour, `#D9E6FF`.
- **Dark:**
  - The page is `#0B1F4D`, the palette's 1st colour. The card, tile and wash are the page plus 4, 8 and 12 % white: `#152854`, `#1F315B` and `#283A62` (derived).
  - The glow is `#1F5FD6`, with `#F2B86B` as the second light.
  - The button is `#F2B86B` with `#0B1F4D` words (8.99:1). It also serves as the accent word, which reads 8.09:1 on the card.
  - Danger and the "asked" and "collect" category colours are lifted 4 % so they hold 4.5:1 on their tints over the brighter card.
- **`globals.css`:** the dark glow is now its own job (`--color-glow`, `--color-glow-2`). On the couple side it points at the same two colours as before, so nothing changes there.
- **Tests:**
  - `the-navy-is-readable` and `the-blue-look-is-tokens-only` now pin the new values.
  - The "word token" test changes: the dark accent (gold) now reads as a word by itself.

SPEC IMPACT:
- DECISION_LOG row for 2026-12-02 (2027 dashboard colours), with the follow-up that Energy Orange was dropped.
- HOUSE_DESIGN_STANDARD B4: the supplier column carries the 2027 values, and the couple side is back to terracotta.
