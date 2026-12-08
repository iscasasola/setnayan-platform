## 2026-12-08 · Phase 8 · Supplier 1: Today, Shop tab, QR pages, open-shop on the shared layouts

The first batch of Phase 8 (PR #8892 PLAN.md § "Supplier 1"; owner answered every question "yes to all", 8 Dec).
Routes, anchors, actions and the Ugat map are unchanged; only loading and failed states move onto the house pieces.

- **Shop tab** (`/vendor-dashboard/shop`) gets its own Ghost (`shop/loading.tsx`): the face's frame, the three number
  words and the six tools shown at once, the rest grey. It no longer flashes Today's list.
- **Shop › Business** and **My QRs › a code** (`/shop/qrs/[code]`) get their own Ghosts on `ToolPage`'s frame, through a
  new shared `tool-page-ghost.tsx` (the pinned title row and a frame of rows, built only from `@/components/skeletons`).
  The code's plate draws at QrCard's real size, grey.
- Badges, Promote, the Toolkit and `/shop/qrs` keep the loading they had (the dashboard's), so none inherits the face.
- **/open-shop**: the page's `<Suspense>` fallback is a Ghost of the wizard's own step (its field names, two step bars,
  "Your shop at a glance"), drawn from what the page already decided. Still two steps (question 18). No `loading.tsx`.
- **/open-shop** and **/open-shop/logo**: a refused read now says so inside the setup layer (`open-shop/error.tsx`, the one
  `ErrorState`: what broke, what survived, one Try again), not on the site's public error page.
- **/open-shop/logo**'s Ghost drew five step bars; it draws the page's two (`OPEN_SHOP_STEP_COUNT`) and its Cover photo part.
- The open-shop fee line says "when a **host** books you" (was "a couple").
- **Today** (`/vendor-dashboard`) and **Add a client** (`/vendor-dashboard/invite`): already drawn as shipped; a bare
  visit to `/invite` already forwards to My QRs › Shortlist. Now held by a guard.
- 🔒 `app/vendor-dashboard/shop/the-shop-tab-waits-on-its-own-ghost.test.ts` · `app/open-shop/the-open-shop-waits-on-its-own-ghost.test.ts`.

SPEC IMPACT: None. (Builds the approved Phase 8 boards; no product rule changes.)
