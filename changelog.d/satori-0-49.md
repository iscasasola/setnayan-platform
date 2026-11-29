## 2026-11-29 · chore(deps): satori 0.26 → 0.49.1, through one door that keeps every card as drawn

Clears Dependabot GHSA-wx4j-mvgx-mqwp (satori < 0.33.5). satori draws every share card, OG image, photo watermark and client stamp.

- **Why 0.49.1 and not the advisory's 0.33.5 floor:** 0.33.5–0.48 stopped adding `letter-spacing` after a space. Every spaced-out multi-word line (the card eyebrows, "PAPER → DIGITAL → LIVING") lost one letter-space per word gap. 0.49.1 is the first release that spaces words like a browser again, measured against Chromium.
- **The box model:** from the 0.4x line, satori follows CSS `content-box`. A fixed-size padded box grew past its size: the 1200 × 630 card ran its frame off the right and bottom edges and shifted every line 36 px. `lib/satori.ts` is now the one door to satori. It gives every element `boxSizing: 'border-box'` (0.26's model) unless the element names its own.
- **The door:**
  - All 7 card files, `lib/watermark-server.ts` and the two satori tests import from `@/lib/satori`.
  - The new guard `lib/satori-has-one-door.test.ts` holds three things: no direct `satori` import, padding on all four sides, and the word gap. Each check was seen red against its sabotage.
- **Checked:** all 26 card variants, rendered old vs new.
  - Layout matches.
  - Text is kerned a little tighter (HarfBuzz shaping, new in satori).
  - Italic lines ("Set na 'yan.") now slant, as the code already asked; 0.26 drew them upright. The comment in `lib/social/card.tsx` is updated.
  - Watermarks, stamps and the link preview are pixel-identical.
- **New dependency:** `harfbuzzjs` 0.10.0 (WASM text shaping), pulled in by satori.

SPEC IMPACT: None. A dependency fix; the cards keep their approved look.
