## 2026-12-01 · fix(supplier): five-tab batch — guards follow the merged shape; dead Shop parts deleted; bundles mount on Service cards

- Bundles: `/vendor-dashboard/packages` lists bundles with a Live/Draft badge only (no Online/Offline switch), so the
  shipped `ShopBundles` (each bundle card with Edit · Share · Online/Offline, swipe to delete, the shared lock) now
  mounts on the Service cards tab under the card list, streamed in its own Suspense, only while bundles are on, from
  the one read `readShopBundles`.
- Deleted (no mount anywhere; their job has a live home): `shop/_components/fair-sweep-list.tsx` +
  `fair-sweep-notice.tsx` (the sweep is Today's "Fix the name" rows via `readFairSweep`),
  `shop-services-head.tsx` + `shop-services-thumb.tsx` (the list moved to the Service cards tab: masthead + ⚙ + one
  Add, per the approved drawing). The dev lab's unused imports removed.
- Stale guards re-aimed to the approved five-tab shape (protection kept): ShopFace now takes `answers`; kept notes are
  the Show › Notes kept panel; the face carries no ★ (reviews via Settings › Your page); the sweep is a Today row.
- Generated: design-rules baseline (paid down), ugat screens, port baseline. Stale allowlist rows removed.

SPEC IMPACT: None

## 2026-12-01 · fix(supplier): Service cards keeps search + Show & sort; bundles first; services-manager to template 0

- The Shop thumb row's search and Show (All · Live · Hidden) / Sort (As listed · Name) are back on the Service cards
  tab: search in the thumb row's field, Show and Sort behind the one Show & sort round (`ShowSortSheet`, the Clients
  pattern) — `services/_components/service-cards-thumb.tsx`, the shipped in-place narrowing carried over.
- Bundles first, above the card list (owner, verbatim: "yes, bundles first").
- `services-manager.tsx` scores 0 on the design template (was 19): explanations behind InfoTip, notices one line per
  fact, the gift choice as rows on white, the branch `<select>` → the house PickMenu (`branch-pick.tsx`, same field).

SPEC IMPACT: None

## 2026-12-01 · style(supplier-services): tidy the card maker to template score 0

Owner ruling "Tidy the card maker". Every file under `vendor-dashboard/services/_components` now scores 0 on the
template sheet; `/vendor-dashboard/services` is 0. Long explanations sit behind their ⓘ (InfoTip); the Branch and
Discount type `<select>`s are the house PickMenu, each posting the SAME field (`branch_id`, `discount_type`) through a
hidden input; bordered boxes (coverage tiles, the pricing-basis picker, What's included, Showcase media, the three
editor folds) are plain ruled rows; typewriter captions are plain small text; an unused field-class constant is gone.
No field added or removed, nothing a form posts changed; port-no-lost-controls clean. Baselines lowered via generators
(design-rules, no-card, port).

SPEC IMPACT: None.
