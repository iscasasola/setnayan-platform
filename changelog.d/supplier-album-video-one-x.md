## 2026-12-14 · fix(papic): a supplier's imported album video costs Papic's price for the same seconds (×1)

Owner ruling, 14 Dec 2026: *"1x"* — a video a supplier imports into their event album costs what Papic charges for the same seconds, no longer three times that.

- `PAPIC_SUPPLIER_IMPORT_VIDEO_MULTIPLIER` is now 1 (`lib/papic-cameras-pure.ts`). `albumVideoCredits` (the import form's shown price and the import route's charge) moves with it.
- The import form's line now reads "A video costs what Papic charges for the same seconds."
- 🔒 `lib/album-video-cost.test.ts` pins ×1 and that the supplier import equals the couple's own upload price.

SPEC IMPACT: supersedes DECISION_LOG 2026-11-14 "FIVE OWNER ANSWERS IN ONE MESSAGE" (6) "x3 of the video" → ×1 (owner 14 Dec 2026).
