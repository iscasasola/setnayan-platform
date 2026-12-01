## 2026-12-01 · chore(lab): the Cake Maker lab states show the new month-or-year screen; before and after shots

Follow-up to #8607 (the makers are paid by the month or the year, on Pro or Ultra only). The lab states `store-cake-buy`, `store-cake-plus` and `store-cake-owned` only showed the greyed "Turn on a Cake card to use it", because the lab's sample shop had no cake service card. They now carry a `wedding_cake` card, so each state shows its real screen. This is a dev lab only (`app/dev/supplier-lab/store-lab.tsx`); nothing that ships changed.

The 390 and 1280 shots, before (`main` before #8607) and after, are in `build-sessions/shots-maker-subscriptions/`.

**Fix (found in the shots):** on a maker's page during a paid term, the Price cell in the strip and the Price row under Information said "Runs to <date>". They now always show the catalog price: the month in the strip, "<month>/month or <year>/year" under Information. The run date stays only in the top card. The new helper is `makerCatalogPriceWords` (`lib/supplier-store.ts`). Guard: test 7 in `lib/makers-are-monthly-or-yearly.test.ts`.

SPEC IMPACT: None.
