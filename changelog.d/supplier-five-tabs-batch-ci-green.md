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
