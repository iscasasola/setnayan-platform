## 2026-12-11 · fix(cards): the "Verified shop" pill no longer rides over the sticky Find · My list bar

Owner, 11 Dec (screenshot of Suppliers › Find): "verified is wrong" — two VERIFIED SHOP pills drawn on top of the
sticky bar. On a card whose cover plays, the pills over the photo are `z-20` (above the slideshow); the card root had
no stacking context, so they out-ranked the page's sticky bar (`z-[15]`). Every service face root is now `isolate`,
so a card's z-indexes rank only inside the card. Guard: `lib/a-card-badge-never-rides-over-the-page.test.ts`
(red on the old code, green on the fix).

SPEC IMPACT: None
