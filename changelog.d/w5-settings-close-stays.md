## 2026-12-01 · fix: Event settings ✕ stays closed when Home was opened by a ?settings=1 link

- On a page that arrived by its `?settings=1` address, ✕ dropped the word, but the Sheet's own history step-back then landed on the entry the link arrived on (still `?settings=1`) and the sheet re-opened about 2 s later. The entry the step-back lands on now loses the link's words too, by replace (no new entry), within 3 s of the close (`dropLinkWords` in `home-settings-gear.tsx`).
- Guard: `lib/walkthrough-5-mechanical-fixes.test.ts` (C1 · ✕ stays closed when the page ARRIVED by a link).

SPEC IMPACT: None.
