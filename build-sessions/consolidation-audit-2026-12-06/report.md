# Consolidation checker · 6 Dec 2026 (READ-ONLY, PLAN ONLY)

> Brief: `DESIGN-PLAN-DRAFT-2026-12-06.md` § G (branch `docs/handoff-2026-12-06`), Master plan Phase 2.
> Code read at `origin/main` @ `9f8c9fac5`. Specs corpus @ `63ce4ef`. **No app code was changed, nothing was deleted.**
> Companion file: [`SITE.draft.md`](SITE.draft.md), with one row per URL.
> Owner rule (6 Dec): we design SCREEN TEMPLATES and every account's pages adapt to them. So every verdict here is per template
> (`[eventId]`, `[slug]` stand for all events), never per account.

## 0 · Controller summary

| | URLs (page files) | KEEP | FORWARD-ONLY | MERGE | DELETE |
|---|---|---|---|---|---|
| public | 89 | 66 | 21 | 2 | 0 |
| guest | 44 | 41 | 3 | 0 | 0 |
| app/host | 140 | 99 | 39 | 2 | 0 |
| supplier | 105 | 78 | 27 | 0 | 0 |
| admin | 128 (118 files + 10 view/redirect rows) | 45 | 82 | 1 | 0 |
| **all** | **506** | **329** | **172** | **5** | **0** |

Not live URLs, so not in the totals:
- 131 `/dev/*` labs, which `next build` never compiles. KEEP 119; the 12 frozen prototypes are DELETE candidates.
- About 60 redirect-only addresses that have no page file. They are listed at the end of `SITE.draft.md`.

**What the numbers mean.**
- **The site is less duplicated than the route counts suggest.** Of the 172 FORWARD-ONLY rows, about 125 already forward today: 41 stub files, 78 admin views merged in November, and middleware rows. They only need to move into one redirect list.
- **The new changes needing the owner's yes are 29 URLs:**
  - 12 old feature pages (11 forward, `/panood` merges);
  - 5 `/tour/*` pages;
  - `/waitlist`;
  - 6 Event Hub editor sub-pages;
  - 2 guest-list pages;
  - `galleries`;
  - `find-my-table`;
  - `/admin/ask`.
- **The pop-ups that need a yes:** 15 DELETE and 14 MERGE, plus 62 rebuilds onto the shared `Sheet` (39 component files in the motion checker's grouping), which are the controller's look call.
- **No live page is DELETEd outright.** Every removal is a 301 to the page that now does the job, because old links, emails and printed QR codes must keep landing.

**The five biggest wins**
1. **One page per feature.** `/features/<slug>` (26 slugs, EN+TL, FAQ data) is the canonical. 12 older stand-alone pages repeat it with their own canonical, so search sees two pages per feature. Forward 11 of them and merge `/panood`.
2. **One editor door.** About 21 addresses lead into the Event Hub Maker, six of them in two hops. One door, `launch?open=<row>`, replaces them. Forward 6 duplicate sub-pages, which are also where the P1 "Plus vs Pro" lock contradiction lives.
3. **One admin navigation.** The live menu (`lib/admin/admin-pages.ts`: 7 places, 18 pages, 102 views) still has a legacy shadow (`admin-nav-groups.tsx`, 83 links). The shadow drives ⌘K and disagrees with the live menu on 8 places and 6 names. There are also 4 in-page pickers.
4. **One redirect list.** Redirects live in 4 places today:
   - `next.config.ts`;
   - `lib/legacy-redirects.ts` (middleware);
   - 41+ stub `page.tsx` files;
   - `ADMIN_MERGED_FORWARDS`.

   Problems found:
   - more than a dozen two-hop chains (§ 2.5, 2.6, 2.9 and the end of `SITE.draft.md`);
   - 3 rules that dump a tree on the homepage;
   - 4 rules that are 307 where they should be 301;
   - 34 code links that still hop through a stub.
5. **One design system that is enforced.** The guards exist for frames, radius, motion and hex, but the largest debts have no guard:
   - `text-[Npx]`: 7,576 uses;
   - hand-built modals: 86 files;
   - unguarded scrims: 55 files;
   - spinners: 289.

   § 4 proposes 5 templates, 6 shared pieces and 14 guards.

**Simplify the whole website (§ 8).** 14 proposals (W1–W14), each with a yes/no line: about 30 homes plus sheets instead of 329 kept URLs; 1 event creator and wizard instead of 4 inserts and 3 wizards; 1 chat thread template instead of 4; 1 redirect list. The back end keeps every table, reader and guard. Order: invisible safety first (W3, W4, W13), then suppliers + payments, couples + guests, admin.

**Design workload (§ 7).** 218 old-design pages − 33 forwarded or merged = **182 screens to move** onto the new design. That is about 160 if D-M7–D-M13 pass. Designing them takes about 26 drawings (6 pieces · 5 templates · 15 layouts), which a Fable session has started. Editing them is 182 look-only screen edits: about 1,200 hand fixes plus a codemod, after about 6 fix-once PRs.

**Also found (not consolidation, but real):**
- **Not a bug (corrected):** the links checker flagged `launch/_components/logo-layer-cards.tsx`, where ✕ Close and "Add it to this logo" call the same handler. The code comment above `LogoUploadAsk` says this is deliberate: the layers are already added, and ✕, Escape and Back all keep them. Dropping the duplicate "Add it to this logo" button is only a K1 look question.
- **Two price readers:** the `/features` plan table reads both catalogues through `app/features/_feature-price.ts`, while `/pricing` and `/for-suppliers` read them through `lib/v2-catalog.ts`. Both read the right tables, but CLAUDE.md § C says a second reader is a defect. Fold `_feature-price.ts` into `lib/v2-catalog.ts`.
- **Doors to nowhere:** Ugat's 2 "doors to nowhere" are a cookie `path: '/api/oauth/drive'`, not links. Teach `lib/ugat/scan-screens.ts` to skip cookie paths.

## 1 · Inputs and method

- **The 8 audit reports, all pushed:**
  - public #8798, guest #8799, admin #8800, couple #8801, supplier #8806, coordinator + team (branch `audit/design-2026-12-06-team`);
  - links + buttons (`audit/links-buttons-2026-12-06`, 13,355 rows);
  - motion coverage (`audit/motion-coverage-2026-12-06`, 1,516 gap rows).
- **The Ugat screens map** (`screens.generated.json`, 478 screens):
  - 306 connected, 136 no-door (128 of them `/dev` labs), 36 stubs;
  - 19 legacy redirects, 2 broken doors.
- **The admin pages** (118 `page.tsx`, not in the map): read from `lib/admin/admin-pages.ts`, `admin-nav-groups.tsx`, `admin-destinations.ts` and the middleware.
- **The route inventory:** every `page.tsx` under `apps/web/app` (486 files, including 21 intercept/slot pop-up routes) and every `page.lab.tsx` (131).
- **Corpus rulings checked:**
  - DECISION_LOG: 20 Nov Patiktok + Music Maker retired; 23 Nov "no more try first" in the Store; 1 Oct `/features/<slug>` canonical; 2 Nov sample event; 1–3 Dec Suppliers find/list;
  - the 6 Dec answers E1–E10.
- **Method:** each area was read against its own audit by a separate read-only pass. The key claims were then spot-checked in code: the 11 `DoorwayPage` pages, the `/sample` switch, the `/start` page, the Maker row `href`s, the middleware maps and the price readers.
- **Not reached, said plainly:**
  - No page was opened signed in for this pass. Reach comes from code plus the audits' live walks.
  - `/admin/secrets` could not be read (permission).
  - The prod values of the Live Watch roam flag, `sample_event_enabled` and `event_type_vocab.onboarding_href` (`/onboarding/simple`) were not queried. Rows that depend on them say "check".

## 2 · The known candidates (§ G), each as exists · missing · delta · verdict

### 2.1 `/features/[slug]` against the stand-alone feature pages (public)
- **Exists:**
  - `/features/[slug]`: one template, 26 slugs in `lib/feature-pages/*`, an EN+TL twin, FAQ + HowTo JSON-LD, `sitemap-features.xml`, current design.
  - 12 older pages: `/alaala`, plus 11 on the `DoorwayPage` template (`/panood /palogo /pawebsite /mood-board /budget /schedule /seat-plan /guest-list /samahan /marketplace /setnayan-ai`). Each has its own `alternates.canonical` and its own `sitemap-static.xml` row.
  - The public audit marks all 12 as old design.
- **Missing:** nothing. Every feature already has its `/features/<slug>` twin, and DECISION_LOG 1 Oct names it the canonical.
- **Delta:**
  - FORWARD-ONLY 11 → `/features/<slug>`. Examples: `/pawebsite` → `event-hub`, `/palogo` → `logo-maker`, `/samahan` → `groups`. Fold in any FAQ or spotlight that only the old page carries first.
  - MERGE `/panood` → `/features/live-watch`: it holds the only "Try the control room" demo, so that button moves first.
  - KEEP `/papic`: it is the Papic buy page, with catalogue prices and the demo.
  - KEEP `/pa3d` (check against `/features/3d-plan`).
  - Law 9: move every door with them: `lib/studio-apps.ts` (11), `moreHref`/`tryHref`, `nav-registry-defaults.ts`, `reskin-footer.tsx`, `lib/store-shell.ts`, the sitemap rows. Repoint `/monogram` straight to `/features/logo-maker`.

### 2.2 `/tour/*`, `/sample`, `/pa3d` → one "try it" page (public)
- **Exists:**
  - `/tour/*`: the June Maria & Jose tour. It reads the prod sample row through the service role (`app/tour/_lib/sample-event.ts`), uses black buttons and hex colours. `/tour/vendors` shows "ranked 0" and `/tour/gallery` shows "warming up".
  - `/sample` + `/sample/hub/[guestKey]`: the 2 Nov owner ruling, with three personas and fixtures only. It is dark behind `platform_settings.sample_event_enabled`, so it 404s live.
  - `/pa3d/try` and `/papic/try`: single-feature demos, with the QR legs `/3d_plan/demo/[token]`, `/papic/demo/[token]` and `/panood/demo/[token]`.
- **Missing:** the sample's HOST persona (couple dashboard). Only `/tour/budget` shows a couple-side demo.
- **Delta:**
  - `/sample` becomes the one try-it page.
  - FORWARD-ONLY `/tour`, `/tour/gallery`, `/tour/seating` and `/tour/vendors` → `/sample`. MERGE `/tour/budget` into `/sample`'s host persona.
  - **Order:** turn the sample switch on first. Until then, E4/E5 apply: hide the doors to `/sample` and to the empty tour stops.
  - **Trap:** move `sample-event.ts` out of `app/tour/` before `/tour` goes, because the 3D demo (`app/_actions/plan3d-demo-actions.ts`) imports it.
  - `/pa3d` and `/papic/try` stay as single-feature demos.
- ⚠ **Ruling to reconcile:** DECISION_LOG 23 Nov "NO TRY IT FIRST DEMOS IN THE STORE" (owner: *"no more try first."*) cancelled the Store's demos for Song bank, Papic challenge and 3D plan. It was about the supplier Store, not the public sample, but `/pa3d/try` and the 3D demo are exactly that kind of door. The owner should say whether the public "try it" page survives that ruling (decision D-P3).

### 2.3 Pricing, the 13-question quiz and plans → one (public)
- **Exists:**
  - `/pricing`, which carries the auto-tour `GuestSpotlight tourKey="pricing_page_v1"` (CLS 0.47).
  - `/pricing/plan`, the 13-question quiz.
  - The plan table, drawn on `/features` (`PlansCompare`), `/pricing`, `/pricing/plan` and `/for-suppliers`.
  - There is no `/plans` route.
- **Missing:** nothing to merge. Each serves a different reader: host prices, the host's chooser, the supplier landing.
- **Delta:**
  - KEEP all three URLs.
  - E2: delete the auto-tour (a pop-up DELETE). E1: cut the quiz to at most 3 questions, then the price.
  - One price reader (§ 0, "Also found").
- **Owner, 6 Dec: the quiz is removed** and `/pricing/plan` forwards to `/pricing` (§ 8.6). The note below is kept for history.
- **Simplest form:** make the quiz the first panel of `/pricing` rather than a second URL. This is a MERGE candidate for the owner (D-P4). Default: keep both, because `/pricing/plan` is linked from plan buy doors.

### 2.4 `/suppliers` against `/marketplace` (public)
- **Exists:**
  - `/suppliers` (+ `[event]/[category]/[city]`): the public SEO directory, `noindex` while empty.
  - `/marketplace`: a `DoorwayPage` that markets the feature.
  - `/?browse=1` and `/?discover=1`: the signed-in Discover.
  - `/explore`: no page any more; middleware forwards it.
- **Delta:**
  - `/suppliers` KEEP and shows the real verified cards (E3).
  - `/marketplace` FORWARD-ONLY → `/features/marketplace` (it is one of the 11 in 2.1).
  - Repoint the 9 code links to the retired `/explore`.
  - Fix the largest wrong-place cluster: 348 footer and article links "Suppliers / Browse the marketplace" point at the signed-in `/?browse=1`. Point signed-out readers at `/suppliers`.

### 2.5 Admin: double navigation across 118 pages (admin)
- **Exists:**
  - **Nav A** (live): `lib/admin/admin-pages.ts` `ADMIN_MERGED_PAGES`: 7 places, 18 pages, 102 views. It draws the rail, phone bar, pinned "Page · View ▾", landing cards and avatar rows.
  - **Nav B** (legacy): `admin-nav-groups.tsx`, 6 groups and 83 links. It still drives:
    - ⌘K (ranked first);
    - the `what-you-change` tiles;
    - the dead `/admin/more` grid.
  - 47 of B's links are not a Nav A address.
  - A and B disagree on the place of Gifts, Founder seats, Data Privacy, Spotlight Awards, Supplier recommendations, Budget Planner, Papic storage, Colours, Integrations and Secrets. They also disagree on 6 names (Verify vs Three papers, and others).
  - Four in-page pickers repeat the menu: the Studio rail (13), the Ugat tab strip, the Payments pills and the People chips.
  - The shadow map `lib/admin/admin-tabs.ts` (105 hard-coded paths) is the worst hard-coded-path file in the links report.
- **Delta:**
  - Point ⌘K and `what-you-change` at Nav A.
  - Delete `admin-nav-groups.tsx`, the `/admin/more` body, `mobile-landing-grid.tsx` and `lib/admin/admin-tabs.ts` (fold its types into admin-pages).
  - Remove the 4 in-page pickers, after adding Fabric types and Makers to What ▾ (today their only door is the Studio rail).
  - The proposed single nav is the 7 places, listed in the admin appendix row notes:
    1. Focus;
    2. Work;
    3. Money;
    4. People;
    5. Catalogue;
    6. Insights;
    7. Setup (under the avatar).
  - 78 of the 118 admin URLs already only forward. Fix 3 chains: `/admin/notifications`, `/admin/npc-readiness` and `settings?tab=notifications`.
  - MERGE `/admin/ask` into `/admin/help/guides`: the avatar shows Help twice.

### 2.6 Couple: 124 routes for about 83 screens, and about 8 doors into the website editor (app/host)
- **Exists:**
  - 152 host-area routes (the couple audit's 124 plus auth-adjacent, samahan, panood and `/u`) render **108 distinct screens**. The rest are 39 forward-only addresses, 2 merges and 3 intercepts.
  - About 21 addresses reach the Maker: `website`, `website/editor`, `website/colors|special-message|what-to-bring`, `site-editor/*` ×4, `studio/[addon]` ×4, `website/launch`, `find-date`, `monogram`, `studio/mood-board`, `prints`, `event-page` and `website/our-story`.
  - Six of those take 2 hops through `website/editor`.
  - The Maker (`website/editor/page.tsx`, imported by `launch`) already draws each row's panel inline. But its rows' `href`s point at standalone copies: `website/privacy`, `hero-photo`, `our-photos`, `photo-moments`, `site-chrome` and `widgets`.
- **Delta:**
  - One door: `/dashboard/[eventId]/launch?open=<row>` (menu "Hub").
  - Forward the 6 copies and every stub to it in one hop, and repoint the rows' `href`s and `home-music-card.tsx`.
  - Keep `living-hero`, `stories`, `story` and `studio/save-the-date` (check against the Maker's Save-the-Date stage).
  - Other merges:
    - `galleries` → Memories (Memories already mounts `RecapCard`, and the menu already lights Memories for it);
    - `guests/new` → the quick-add Sheet (check that plus-one, role and tea-ceremony fields carry over);
    - `guests/[guestId]` → `guests?inspect=` (same `GuestCard`).
  - KEEP + check: `alaala` against Memories, `contracts` against `documents`, `date-selection` against `find-date`, `vendors/categories`, `guests/invite` against Home's share panel, `studio/playlist` (its only door is a chat card).

### 2.7 Doorless pages
| Page | What it is | Verdict |
|---|---|---|
| `/waitlist` | "We're live, no waitlist"; reachable only from the sitemap | FORWARD-ONLY → `/start`; drop the sitemap row |
| `/onboarding/simple` | Its door is DATA (`event_type_vocab.onboarding_href` via `app/onboarding/[type]/gate.ts`), which Ugat can't see | KEEP; check the type is live; teach Ugat the data door |
| `/dashboard/[eventId]/seating/lab` | Already `permanentRedirect`s to the 3D seats view | FORWARD-ONLY → `guests?gview=seats&seat=3d`. ⚠ First move `seating/lab/_components` out, because `plan3d-scene.tsx` imports them |
| `/dashboard/[eventId]/studio/setnayan-ai` | Already redirects | FORWARD-ONLY → `studio/website-pro?add=ai` |
| `/dashboard/[eventId]/studio/live-studio-control/setup` | Forwards when the roam flag is on, 404 when off | FORWARD-ONLY → `/panood/control/[eventId]` (check flag) |
| `/dashboard/api-keys` | Leftover; no public API in V1 | FORWARD-ONLY → `/dashboard` |
| `/api/v1` | Already a `permanentRedirect` (25 Nov) | FORWARD-ONLY → `/dashboard` |
| `/sample/[...rest]` | A guard catch-all, not a page | Internal; mark it so in Ugat |
| `/vendor-dashboard/manpower` | Doorless by owner ruling (9 Nov), but `lib/vendor-service-tools.ts` still links it | KEEP; check that door |
| Admin Studio `?tab=fabric-types`, `?tab=makers`; `/admin/help/guides` | Their only door is the Studio rail or the avatar | Add them to What ▾ before the rail goes |

### 2.8 Retired names
- **The URLs themselves:**
  - `/patiktok` and `/pakanta` are stub pages that forward to `/features`: FORWARD-ONLY, moved into the one list.
  - The host pages `studio/patiktok*` and `studio/pakanta` stay KEEP. The owner's 20 Nov ruling keeps them for events that already own the product, and everyone else lands on Today (`redirectUnlessEventKeepsRetired`).
  - The admin views for Music Maker and Patiktok have 0 buyers. KEEP until the last owning event has passed, then a DELETE question (D-R5).
- **Retired words still in URLs** (rename questions, not verdicts now; printed links exist):
  - `/[slug]/pabuya` and `/dashboard/[eventId]/pabuya` (→ E-Gifts);
  - `/dashboard/[eventId]/monogram` (→ Logo Maker);
  - `/vendor-dashboard/*`, `/vendor/*` and `/tour/vendors` (→ supplier).
  - `/v/*` and `/vendor-invite/*` already 308 to `/{shop}`.
- **Retired words in copy:** `alaala` still says Patiktok (design plan § F).

### 2.9 Supplier (`/vendor-dashboard`, 94 files)
- **No merge or delete.** The owner already folded the area into five tabs (1 Dec).
- **20 stubs:** the 15 that Ugat flags plus 5 unflagged (`/shop/qrs`, `/demand`, `/performance`, `/calendar/[date]`, `/services/requests/new`). Each is one hop, but 5 chains reach them:
  - `shop/qrs/[code]` → `/shop/qrs` → Promote;
  - `calendar/actions.ts` → `/calendar/[date]` → Customers;
  - `proposals/actions.ts` → `/proposals` ×7;
  - `manpower` → `/verify` → `profile#docs`;
  - `/funnel` → `/performance` → `/shop/business`.
- **Never delete the stub folders.** `bookings/`, `contracts/`, `proposals/`, `payment-options/`, `team/roles/` and `branches/` hold the live surfaces and actions; only their `page.tsx` forwards.
- **Delete the stubs' `loading.tsx`.** It flashes a skeleton before the redirect.
- **Repoint the live doors:**
  - `/verify` ×5: `routes.vendorDashboard.verify`, `chat-plus.ts`, `vendor-dayof-frame.ts`, `manpower`;
  - `/clients` ×5, including the email `vendor-email-triggers.ts` `threadUrl`, which lands on the list instead of the chat;
  - notifications to `/earnings`, `/proposals` and `/bookings`.
- **Retire:** the 10 unused stub builders in `lib/routes.ts` and the stub labels in `nav-registry-defaults.ts`.
- **Possible merges (check, not proposed):**
  - `collections/albums` against `services/their-work`;
  - three editors of the shop's public page: `/shop`, `/website` and `/profile`.

### 2.10 Guest (`/[slug]`, `/papic`, `/join`, …)
- **`/[slug]/find-my-table` (23 Jul):** draws the same seat on the same `WayfindingMap` as `/[slug]/find-seat` (27 Sep redesign). FORWARD-ONLY → `find-seat`, and repoint `site-body.tsx` "See the venue map".
- **`/[slug]/seat`:** KEEP. It resolves printed QR codes and table signs (`?t=`). Check whether its tokenless view could forward.
- **`/[slug]/hub` and `/[slug]/recap`:** already forward to `/[slug]`.
- **`/[slug]/invite` and `/join/[eventId]`:** the same `JoinFlow` (branded slug versus poster token), so one template. KEEP both.
- **Papic intercept routes:** re-export the real pages. KEEP.
- **Dead ends** (`/papic/guest`, `/pool`, `/decorate`, `find-my-table`, `seat`, `everyone`, `pabuya`): get one "Open my invitation" (E8).
- **Invalid-token cards:** one state drawn five ways (`/claim`, `/papic/*`, `/panood/cam`, `/samahan/join`, `/join/crew`). Use one `ErrorState`.

## 3 · Pop-ups (265 rows, grouped by component; full rows in Appendix A)

| Area | KEEP | REBUILD ON Sheet | MERGE | DELETE |
|---|---|---|---|---|
| public + guest | 73 | 11 | 1 | 4 |
| app/host (+ team) | 33 | 14 | 3 | 0 |
| supplier | 42 | 20 | 0 | 0 |
| admin | 26 | 17 | 10 | 11 |
| motion checker (76 component files, cross-area) | 22 | 39 (9 as RiseScreen) | 15 | 0 |

**Fix once in the shared piece** (these are KEEP, because the shared component is right and only its defaults are wrong):
- `PickMenu`: 268 pop-up rows in 277 files.
  - Turn `dim` on by default, add `lockPageScroll()` and `isolateOverlay()`, and move it out of `website/editor/_components/` into `components/`.
  - `LinkPickMenu`, which wraps it, inherits the fix.
- `InfoTip`: 425 importers. Same K3 gap.
- `ConfirmDialog`:
  - Rebuild it once on `Sheet`, with a consequence line, a reason ▾ and a typed-word slot.
  - About 40 admin callers inherit it.
  - Route the 14 `window.confirm()` and 6 `alert()` calls through it.
- `RiseScreen`: add Esc.

**Merges proposed** (owner yes/no in § 5):
- **Schedule:**
  - 2 add-moment sheets into `NewMomentSheet`;
  - 2 moment editors into `MomentSheet`;
  - the coordinator broadcast card into the Announce sheet.
- **Discover:** the hand-rolled `FilterDrawer` into the `RiseScreen` filter sheet.
- **Admin:**
  - every danger (erase, blacklist, hard-delete event, delete ID document, suspend, approve account deletion) into one "Account actions ▾" with the confirm sheet (E10, already answered);
  - the Payments batch approve into Work's "Approve all N green" (check: they may be different actions);
  - the always-open desktop search into ⌘K;
  - the People chips into the Show & sort sheet;
  - the top-bar toggles into the pinned row.

**Deletes proposed:**
- `/pricing` auto-tour (E2, answered).
- 3 `/tour` dialogs, which go with `/tour`.
- Admin:
  - 6 confirms on reversible actions (payout hold, discount enable/disable, correction decline, recommendation add/accept, moodboard retire, Papic copy jobs). Keep the reason or use an Undo toast instead.
  - The 3 in-page pickers that repeat What ▾ (Studio rail, Ugat tab strip, Payments pills).
  - The People Show rows that re-mount Papers and Approvals.
  - The Integrations AI-paywall form (Switches owns that switch).

**Rebuild on `Sheet` / `RiseScreen`:** 62 per-area rows (39 component files once grouped). The worst:
- the bell, which opens empty (P1);
- the account switcher;
- the shop service-details sheet (the page behind still scrolls);
- the chat "About this chat" ⋮ (no outside tap);
- the quote maker (crammed into the thread; becomes RiseScreen);
- the seat-plan layers;
- `notices.tsx` (38 importers);
- the sign-in card.

39 of the 73 hand-built files already call `useModalA11y`, so most rebuilds are only a frame swap.

**Standards questions the pop-up rows depend on** (motion checker § 6; for the corpus, not the owner):
- PickMenu on a phone should rise as a sheet (HOUSE D2), but in code it only does that inside a sheet.
- Do the Celebrate takeovers count under K3?
- The press timing in MOTION § 4 row 1 contradicts § 0, and the code follows § 0.
- The spotlight-tour pulse is a loop that no standard names.

## 4 · ONE enforced design system (proposal)

**Goal:** the next redesign is a token edit or a component edit, never a page-by-page restyle. Counts from `apps/web/{app,components,lib}`, excluding tests and labs.

### 4.1 Five page templates (one layout each; every `page.tsx` sits in exactly one)
| Template | Frame | Areas |
|---|---|---|
| **T-Public** | `AppRailShell variant="doorway"` + doorway hero (page order: show it working → remove the fear → sell the upgrade) | `(shell)/*`, login/signup/reset, `v/[slug]` (`/{shop}`), help, join, tour/sample, `/features/*`, `/suppliers/*` |
| **T-Host** | `AppRailShell` + `SidebarShell` + one `<main class="sn-vt-page">` + `PageMasthead`; full-screen tools are a `RiseScreen` state, not a 6th template | `(hub)`, `dashboard/*`, onboarding, pay, receipts, proposals, `panood/control`, `samahan/chat` |
| **T-Supplier** | The same frame, the supplier nav, supplier navy as tokens only; `@rise` slots | `vendor-dashboard/*`, open-shop, claim, `vendor/*`, creators |
| **T-Guest** | `[slug]` layout; Event Hub theme = couple data via `lib/hub-theme-tokens.ts`; still Sheet, ActionButton, toast and states | `[slug]/*`, papic (guest), `panood/program`, wall, live, i, u |
| **T-Admin** | `AppRailShell` + `SidebarShell` + `PageMasthead` (already 117/118) | `admin/*` |

- Today there are 48 `layout.tsx` and about 15 private shells.
- `PageMasthead` coverage: admin 117/118, dashboard 72/128, vendor 9/94. The supplier area uses its own top row by design (`every-supplier-top-row-is-one-selector`).
- The Phase 6 route groups `(public) (auth) (host) (supplier) (guest) (admin)` are these templates.

### 4.2 Six shared pieces, and nothing else draws its job
| Job | The one piece | Today's competitors to fold in |
|---|---|---|
| Button | `components/action-button.tsx` (676 importers) + `actionButtonClass()` | `SubmitButton` (263 importers; only 75 pass `actionButtonClass`) becomes a pending state of ActionButton; `.button-primary` 235, `.btn` 114 |
| Pop-up | `app/_components/sheet.tsx` (163) + `RiseScreen` (38) + `OverlayBackdrop` (49) | 86 hand-built modal files, `side-panel.tsx`, `notices.tsx` (38), 13 native `<dialog>`s, guests `Scrim/Drawer/Popover`, `usePopupBehind`, `OwnSheet` |
| Confirm | `confirm-dialog.tsx`, rebuilt on `Sheet` (consequence · reason ▾ · typed word) | native `<dialog>` today; 14 `window.confirm`, 6 `alert`, `avatar-confirm.tsx` |
| Error / empty | `states/error-state.tsx`, `empty-state.tsx`, plus ONE `ReadFailed` moved out of `app/admin/_components/` into `states/` | vendor `set-two/read-failed.tsx` (24), 4 local `*ReadFailed`, 6 local empties; only 2 of 7 `error.tsx` use ErrorState |
| Loading | `components/skeletons` (`Sk`, `Ghost`) | `animate-pulse` 60, `animate-spin` 88, `Loader2` 141; guest pages have a loading state 26% of the time, public 7% |
| Press motion | ONE system: `press-feel.tsx` (Tap 100 in / Release 280 Spring), reading `--sn-m-tap` and `--sn-m-spring` | the CSS universal press rule at `0.13s cubic-bezier(.2,.7,.2,1)` (every control on every screen), plus `SPRING` typed as a cubic |

### 4.3 Tokens: what makes "a redesign = a token change"
- **The single source today** is `app/globals.css`: 1,169 custom properties, light and dark paired, mapped by `tailwind.config.ts` and mirrored in `lib/motion-table.ts`. There is no tokens JSON yet. Phase 3 adds `design/design-tokens.json` (W3C DTCG), which generates `globals.css`.
- **Gaps to close:**
  1. **Tailwind still uses `extend`,** so default palettes, `text-xs` and `duration-150` all compile. Once each ratchet reaches 0, *override* `colors`, `fontSize` and `transitionDuration` so off-system classes stop existing.
  2. **`text-[Npx]` is 7,576 uses in 1,354 files,** against `text-sn-*` in 1,410 lines. A codemod maps 9/10/11/12/13/14/15/17/19/22/30 directly. The 1,079 half-pixel uses and the 73 uses of 16 px need a rounding ruling (D-S1).
  3. **Motion tokens off the 5+1 rule:**
     - retired: `--sn-ease`, `--sn-ease-out`, `--sn-dur-enter 640`;
     - off the speeds: `ripple 520`, `toggle 260`, `tick 140`, `chip 220/180`, `field-line 260`, `row-shut 260`, `swipe-snap 220`.

     Alias each to a standard token, or the corpus exempts it (D-S2). The single biggest motion fix is aliasing `--sn-ease`, `--sn-ease-out` and `--sn-dur-enter` (102 reads in 28 files, plus 107 `ease-sn` classes).
  4. **Hard values** in `tailwind.config.ts` (`tile: '20px'`, `card: '18px'`) and in the press rule (0.13 s).
  5. **Module CSS that bypasses tokens:** `award.module.css`, `home-reskin.css`, `onboarding.css`, `ugat-console.css`, `features-story.module.css` (1,096 hex and about 600 rgba).

### 4.4 Guards: block new debt now, ratchet old debt down
| Guard | Blocks | Mode | Count today | Exists? |
|---|---|---|---|---|
| no-raw-colour | hex, `rgb/rgba/hsl(` in tsx, css and app ts, outside globals.css and an allow-list of `lib/` theme data (invite themes, print art) | ratchet → hard | hex 1,361 tsx + 1,096 css; rgb 3,475 | partial: `every-back-goes-home` (6-digit, app tsx) + `raw-hex-only-goes-down` (dashboard, vendor). Make it one tree-wide guard |
| no-fixed-skin | `bg-white`, `text-black`, `bg-black`, numbered palette classes | ratchet | 834 + 515 | palette only (`design-rules` 414) |
| **type-scale** | `text-[Npx]`; half-pixels hard-fail now | ratchet → hard | 7,576 (half 1,079) | **new** (`lint:legibility` covers guest ≤ 11 px only) |
| radius | `rounded-[Npx]` | hard | 4 | `lint:radius` ✓ |
| frames | hand-typed bordered frames | ratchet | 883 | `lint:no-card` ✓ |
| **one-pop-up** | `aria-modal`, `role="dialog"`, `<dialog>`, portal overlays outside Sheet / RiseScreen / ConfirmDialog / OverlayBackdrop | ratchet | 86 files | **new** (`modal-a11y-adoption` checks focus only) |
| **one-scrim** | `fixed inset-0` with a dark or blur fill outside `OverlayBackdrop` | ratchet | 55 files | **new** |
| **one-confirm** | `window.confirm(`, `alert(`, `prompt(` | hard after 20 fixes | 14 + 6 | **new** |
| motion-standard | raw ms, `cubic-bezier(`, `duration-NNN`, and any `--sn-m-*` VALUE outside {100, 200, 280, 320, 700, 1400} | ratchet | 1,094 raw (528 off-standard) | `lint-motion-raw` ✓; add the token-value check |
| **no-spinner** | `animate-pulse`, `animate-spin`, `Loader2` | ratchet | 289 | **new** |
| **one-button** | `.button-primary`, `.btn`, a styled `SubmitButton` without `actionButtonClass` | ratchet | 235 + 114 + about 190 | partial (`template-score`) |
| one-select | raw `<select` | ratchet | 119 (68 baselined) | `design-rules` ✓ |
| **one-state** | local `*ReadFailed` / `*Empty*`; an `error.tsx` without ErrorState | ratchet | 4 + 6 + 5 | **new** |
| **one-template** | every `page.tsx` under one of the 5 template layouts; masthead required in Host and Admin | ratchet | 56 dashboard pages without a masthead | **new** (extends `lint:masthead`, `one-shell-mount`) |
| **site-row** (Phase 4) | a new URL with no `SITE.md` row; a redirect outside the one list; a redirect chain | hard | — | **new** |
| **routes-builder** | a typed internal path where a `lib/routes.ts` builder exists | ratchet | 3,919 typed paths vs 170 builder calls | **new** |

All of these already run where the existing guards run (`ci.yml` + the `test:unit` shards, `pnpm preflight`). ESLint has no design rules today, so these stay as scripts and tests, which matches the house pattern. `check:no-demo-cross-booking` is not in `ci.yml`: add it.

### 4.5 Order (each step is look-only and fixes many screens at once)
1. Press: retire the CSS universal rule, so one `press-feel` system remains on tokens. Alias the retired motion tokens.
2. `PickMenu` and `InfoTip` defaults for K3, and Esc in `RiseScreen`.
3. `ConfirmDialog` on Sheet, then route the 20 browser dialogs through it.
4. One `ReadFailed` plus `ErrorState` in every `error.tsx`.
5. Switch on the new guards as ratchets at today's counts. New code can't add debt from day one.
6. Codemod `text-[Npx]` (after D-S1). Then Tailwind *override*.
7. Rebuild the 62 hand-built pop-up rows (39 files) area by area, inside each area's Phase 8 redraw.

## 5 · Owner decision list (yes / no)

Already answered on 6 Dec and only applied here: E1 3-question quiz · E2 no `/pricing` auto-tour · E3 real cards on `/suppliers` ·
E4 hide empty demo doors · E5 drop 404 doors, tradition pages only where the event has the tradition · E7 Event page → guest view · E8 "Open my invitation" ·
E10 admin dangers under "Account actions ▾".

**Pages: MERGE**
- D-M1. Merge `/panood` into `/features/live-watch`, moving its "Try the control room" demo first? (yes/no)
- D-M2. Merge `/tour/budget` into `/sample`, as the sample's host persona? (yes/no)
- D-M3. Merge `/dashboard/[eventId]/galleries` into Memories? (yes/no)
- D-M4. Merge `/dashboard/[eventId]/guests/new` into the quick-add sheet on Guests, after checking field parity? (yes/no)
- D-M5. Merge `/admin/ask` into `/admin/help/guides` (one Help under the avatar)? (yes/no)
- D-M6. Make the pricing quiz the first step of `/pricing`, and forward `/pricing/plan`? (yes/no; default no) **Overtaken 6 Dec: the owner removed the quiz; `/pricing/plan` forwards to `/pricing` (§ 8.6).**

- D-M7 to D-M13: seven more fold-ins found while sizing the design work. They are listed in § 7.4.

**Pages: FORWARD-ONLY (the page stops rendering and its URL forwards with a 301)**
- D-F1. Forward the 11 old feature pages to `/features/<slug>`: `/alaala`, `/palogo`, `/pawebsite`, `/mood-board`, `/budget`, `/schedule`, `/seat-plan`, `/guest-list`, `/samahan`, `/marketplace`, `/setnayan-ai`? (yes/no)
- D-F2. Forward `/tour`, `/tour/gallery`, `/tour/seating` and `/tour/vendors` to `/sample`, once the sample switch is on? (yes/no)
- D-F3. Forward `/waitlist` to `/start` and drop it from the sitemap? (yes/no)
- D-F4. Forward the 6 Event Hub editor copies (`website/privacy`, `hero-photo`, `our-photos`, `photo-moments`, `site-chrome`, `widgets`) to `launch?open=<row>`, with one door into the Maker? (yes/no)
- D-F5. Forward `/dashboard/[eventId]/guests/[guestId]` to `guests?inspect=<id>`? (yes/no)
- D-F6. Forward `/[slug]/find-my-table` to `/[slug]/find-seat`? (yes/no)
- D-F7. Forward the doorless `seating/lab`, `studio/setnayan-ai`, `live-studio-control/setup` and `/dashboard/api-keys`? They already redirect; this only makes it official. (yes/no)

**Pages: DELETE**
- None proposed for a live URL. D-L1. Delete the 12 `/dev` lab prototypes that use no shipped code: `booth`, `cake-maker`, `chat-cards`, `chat-cards-c`, `check-a-date`, `date-sheet`, `gown-shop`, `offer-card`, `offer-maker`, `rise-route/[row]`, `unichat-a`, `unichat-f`? (yes/no)

**Pop-ups: MERGE**
- D-PM1. Schedule: one add-moment sheet, one moment editor, and the broadcast card folded into the Announce sheet? (yes/no)
- D-PM2. Discover: drop the hand-rolled filter drawer and keep the full-screen filter sheet? (yes/no)
- D-PM3. Admin: Payments "Approve N selected" merged into Work's "Approve all N green" with its confirm? (yes/no; check they are the same action)
- D-PM4. Admin: the always-open desktop search box merged into ⌘K? (yes/no)
- D-PM5. Admin: the People filter chips moved into the Show & sort sheet, and the top-bar mode toggle and pills folded into the pinned row? (yes/no)

**Pop-ups: DELETE**
- D-PD1. Admin: remove the confirm step on 6 reversible actions (payout hold/release, discount enable/disable, correction decline, recommendation add/accept, moodboard retire, Papic copy jobs), keeping the reason or adding an Undo toast? (yes/no)
- D-PD2. Admin: remove the 3 in-page menus that repeat What ▾ (Studio rail after Fabric types and Makers are added, the Ugat tab strip, the Payments pills)? (yes/no)
- D-PD3. Admin: remove the People Show rows that re-open Papers and Approvals, and the second AI-paywall form in Integrations? (yes/no)
- D-PD4. Remove the 3 `/tour` dialogs together with `/tour` (follows D-F2)? (yes/no)

**Navigation and redirects**
- D-N1. Admin: one navigation (`admin-pages.ts`), with ⌘K pointed at it, the legacy menu, the `/admin/more` grid and `admin-tabs.ts` deleted? (yes/no)
- D-R1. Put every redirect in ONE list (middleware `redirects.ts`) and retire the stub `page.tsx` files and `next.config` rules? Stub folders with live components stay. (yes/no)
- D-R2. Admin forwards stay 307 (the code's reason: views may move again), while every public, host, supplier and guest forward is 301? (yes/no)
- D-R3. `/storytellers` → `/creators` and `/weddings/:slug` → `/:slug` (instead of the homepage)? (yes/no)
- D-R4. `/monogram` straight to `/features/logo-maker`, and the 307 rules (`portfolio`, `live-studio-roam`) made 301? (yes/no)
- D-R5. Music Maker and Patiktok: keep the owner-only pages until the last owning event passes, then delete the pages and admin views? (yes/no)
- D-R6. Rename the URLs that carry retired words, each with a 301: `/[slug]/pabuya` → `/[slug]/gifts` (the 30 Sep 2026 ruling's name), `/dashboard/[eventId]/monogram` → `logo-maker`? (yes/no; printed links keep working through the 301)
- D-R7. Rename `/vendor-dashboard/*` to a supplier word (touches middleware, the setup gate, `routes.ts` and emails)? (yes/no; default no, not now)

**Public try-it**
- D-P3. Does the public "try it" page (`/sample`, `/pa3d/try`, `/papic/try`) survive the 23 Nov "no more try first" ruling, which was about the supplier Store? (yes/no) **Answered 6 Dec by the owner: every demo stays.** Papic: 5 credits; photos go straight to the phone and are never kept by Setnayan. `/sample` and `/pa3d/try`: *"stay but update it"* (§ 8.6).

**Standards** (corpus rulings the guards need)
- D-S1. Round the 1,079 half-pixel and 73 16-px type sizes to the nearest `text-sn-*` step? (yes/no)
- D-S2. Fold the 9 extra motion tokens into the 5 speeds, rather than exempting them in the corpus? (yes/no)

**Whole-site simplification** (§ 8)
- D-W1 to D-W14: fourteen yes/no lines, one per proposal, in § 8.2 (one home per person, one token-link look, one redirect list, honest-state loader, settle 48 flags, Undo over confirm, one editor per thing, public pages from data, one event creator and wizard, one chat, one sign-in door, one receipt look, email links via routes, fewer words).

## 6 · What is NOT changed by this report

Nothing. It is read-only. The next steps follow the master plan:
1. The owner answers § 5.
2. `SITE.draft.md` becomes `SITE.md` (Phase 3), and the one redirect list becomes `redirects.ts`.
3. The guards in § 4.4 switch on (Phase 4).
4. The fix-once pieces in § 4.5 (Phase 5).
5. The removals with 301s, after a backup tag (Phase 7).
6. Each removal moves every door with it (Law 9). The door lists are in each area's rows (Appendix B).

## 7 · Design workload: how much is left to design and to edit

**The two counts.** The 6 area audits marked **218** old-design pages (the design-plan draft says about 222, because some admin rows are tab views). This report forwards or merges 33 of them, so **182 old-design screens stay** and need moving onto the new design. The 185 rows in the audits hold 3 screens that two audits each counted. The two counts **do not add up to 403**: the 182 are the part of the 218 that survives. If the owner says yes to the extra merges in 7.4, about **160** remain.

### 7.1 Design and edit are two jobs
| Job | How many | Who |
|---|---|---|
| **Design:** draw the shared pieces, the page templates and the layouts, each once | about **26 drawings**: 6 pieces + 5 templates + 15 layouts | Fable draws, the owner approves |
| **Edit:** move each kept screen onto its drawing, look-only (improve, never recode) | **182 screens** (about 160 after 7.4) | Opus builds, one batch per area |

Nobody draws 182 pages. The owner approves about 26 drawings, and every screen copies them: for example, the "list with a row sheet" drawing is made once and 59 screens are edited to wear it.
The Fable session **"Fable: draw the house templates (design system v1)"** (Fable 5.2, high effort) was started on 6 Dec for the design job. Its output is a draft PR in `iscasasola/Setnayan-specs` under `prototypes/house_templates_2026-12-06/`.

### 7.2 The 15 layouts and the screens each covers
| Layout | Screens | Template(s) |
|---|---|---|
| List with a row sheet | 59 | Host, Supplier, Admin |
| Settings form | 24 | Host, Supplier, Admin |
| One record with folds | 16 | Supplier, Admin |
| Join / accept card (one button) | 13 | Public, Guest |
| Maker / full-screen tool | 10 | Host, Admin (RiseScreen) |
| Step-by-step setup (K4) | 10 | Host, Supplier, Public |
| Guest Event Hub page | 8 | Guest |
| Live control room | 8 | Host, Supplier |
| Numbers / insights (Part I: one hero metric) | 8 | Supplier, Admin |
| Public story / landing (H4 page order) | 7 | Public |
| Directory / search results | 7 | Public, Supplier |
| Print sheet | 4 | Host, Admin |
| Public shop page | 4 | Public |
| Pricing | 2 | Public |
| Chat thread | 2 | Supplier, Admin |

The first four layouts cover 112 of the 182 screens. The full list, screen by screen, is in Appendix C.

### 7.3 How much editing: measured in the 182 screens' own code
The 182 screens' own code is 564 files and about 170,000 lines, read at `origin/main` @ `9f8c9fac5`. That is each page plus its private `_components`. The shared components they import are left out, because the fix-once PRs cover those.

| What breaks the rules | Count | Files | How it is fixed |
|---|---|---|---|
| Typed text sizes `text-[Npx]` | 1,852 | 269 | mostly a codemod onto `text-sn-*` (half-pixels wait on D-S1) |
| `rgb(` / `hsl(` colours | 324 | 102 | by hand, onto tokens |
| Hex colours | 251 | 36 | by hand |
| Hand-made card frames | 220 | 69 | by hand, onto `.sn-frame` |
| Numbered palette classes | 143 | 25 | by hand |
| `bg-white` / black | 122 | 56 | by hand |
| Old buttons (`.button-primary`, `.btn`) | 107 | 50 | by hand, onto `ActionButton` |
| Raw speeds / `cubic-bezier` | 25 | 8 | by hand, onto motion tokens |
| Spinners and pulses | 21 | 8 | by hand, onto `Sk` |
| Hand-built pop-ups | 13 | 6 | by hand, onto `Sheet` |
| **Total** | **3,078** | | about **1,200 hand edits** plus one codemod pass |

**What the counts leave out, and is the real per-screen work:** making each screen follow **K1** (one main button), **K4** (step by step), **Part I** (no AI look) and **no unneeded text**. Every one of the 182 screens is opened, checked against its layout drawing, cut down, and proved at 320 · 390 · fold-open · 1024 · 1280, light and dark.

**The order that shrinks the per-screen work:**
1. **About 6 fix-once PRs first** (§ 4.5): the press motion (about 6,600 controls), `PickMenu` (268 pop-up rows), the confirm sheet (about 40 admin callers), one `ReadFailed`/`ErrorState`, and the motion-token aliases. They change shared pieces, so no screen is opened.
2. **The guards switch on as ratchets** (§ 4.4), so no new debt arrives while the edits run.
3. **The codemod** for text sizes, after D-S1.
4. **About 6–8 batch builds, one per area**, in the owner's order: suppliers + payments → couples + guests → admin. Each gets the five checks (drawing parity · nothing lost · nothing hard-coded · connections kept · 375 px light+dark) and one release.

### 7.4 More pages that could fold into another (new owner questions)
Found while grouping the 182 screens; each item is evidence from code, and none was in § 5 yet.
- **D-M7. Couple paperwork (−3).** ✅ *Owner: yes, 6 Dec (§ 8.6).* `/dashboard/[eventId]/documents` already reads contracts (`readEventContracts`), paperwork (`readEventPaperwork`) and orders (`fetchOrdersForEvent`) on one page. Forward `contracts`, `paperwork` and `orders` into it? (yes/no)
- **D-M8. Supplier shop editors (−2).** `/vendor-dashboard/shop`, `/website` and `/profile` all edit the shop's one public page. Make them one shop editor? (yes/no)
- **D-M9. Supplier albums (−1).** `collections/albums` and `services/their-work` both list albums by booked event. Make them one? (yes/no)
- **D-M10. Admin new/edit pages become sheets (−5).** `discount-codes/new`, `discount-codes/[id]/edit`, `venues/new`, `venues/[id]` and `categories/requests/[requestId]` open as sheets on their lists. (yes/no)
- **D-M11. Admin supplier record (−2).** `vendors/[id]/edit`, `/plan` and `/team` become folds on one supplier record. (yes/no)
- **D-M12. Live Watch's old setup path (−4).** `studio/panood/setup`, `venue-check`, `cameras` and `cameras/print` serve only the flag-off path. Retire them if the roam flag stays on for good? (yes/no; check the flag in prod first)
- **D-M13. Public (−2).** Should `/about` and `/our-story` (and `/tl/about`) become one page? This sits beside D-M6, which makes `/pricing/plan` the first step of `/pricing`. (yes/no)
- **Worth a look, not proposed:** the guest `venue` map and `find-seat` (both draw a map), `alaala` against Memories, `date-selection` against `find-date`.
- **Retired, drawn never:** the admin Music Maker, Patiktok and songs views (D-R5). They are in the 182 today, but they should not be redrawn.

## 8 · Simplify the whole website (proposal, plan only)

> Owner, 5 Dec: *"we want to simplify the whole website."* This section is the plan. Nothing here is built.
> **The rule for every line:** the person sees fewer places, fewer steps and fewer words.
> The back end keeps every table, RPC, reader and guard. No data is removed.
> Each line gives what the person gets · what the back end keeps · how it lands · one yes/no for the owner (D-W*).
> Visible changes need a Fable drawing and the owner's OK first (guardrail A1). The 5 templates in § 4 are the frame for all of it.

### 8.0 Scope after the owner's word (5 Dec)

> Owner: *"most of the initial pages are already simplified but still useful and has an easy way to navigate."*

**Done: leave these alone.** The homes and their menus are already simplified, approved and easy to move around. § 8 does not redraw or rebuild them:
- My Home
- the event dashboard and its five tabs, with Today
- Guests and event Suppliers
- the supplier's five tabs
- the guest Event Hub and its way out
- the sidebar rule
- the front page v6 (20 Nov)
- the admin five tabs (13–17 Nov)
- sign-in (24 Nov)
- the onboarding steps (10 Nov)

**What § 8 is for now:** the parts that are not simplified yet.
1. **The pages behind the homes** that still wear the old design or repeat another page: the 182 screens in Appendix C, the 172 forward-only addresses, and the 5 merges. Each one moves into the home that already exists (W1, W7), or forwards in one step (W3).
2. **The paths that cross people**, built several times over:
   - links with a code in them (W2)
   - starting an event (W9)
   - chat (W10)
   - sign-in (W11)
   - receipts (W12)
   - email links (W13)
3. **The invisible clean-up** that keeps the simple pages honest:
   - one redirect list (W3)
   - honest states (W4)
   - settling the flags (W5)
   - one price reader (W8)

So the "about 30 homes" in § 8.3 is mostly reached already. The work left is to fold the old pages behind them into those homes.

### 8.1 The target: one simple map per person

| Person | Today | Target |
|---|---|---|
| **Visitor** | 66 kept public URLs; several doors lead to the same thing (`/tl/*` copies, demos, `/sample`, try pages) | **The approved front page v6 stays** (`front_page_home_2026-11-20_usp/`, 20 Nov: ☰ menu · wordmark · quiet Sign in). The work is behind it: one door per feature, each demo opened from its feature. |
| **Guest** | 41 kept URLs (hub pages, Papic, pass, pay, receipts, join) | **One link, `/[slug]`.** Everything else opens on top of it (RSVP, seat, venue, gifts, photos, pass). Token links land on the hub with the right sheet open. |
| **Host** | 99 kept screens | **My Home** (`/dashboard`, approved drawing `my_home_simpler_2026-12-02/`), then each event's **5 tabs** (Today · Guests · Suppliers · Hub · Memories, approved `event_dashboard_simpler_2026-12-01/`; Today per `today_planners_2026-12-03/`). Chat on the top bar. Every other screen is a sheet or a view inside one tab. |
| **Supplier** | 78 kept screens | **5 tabs** (Today · Clients · Service cards · Shop · Portfolio, approved `supplier_five_tabs_2026-12-01/`). The avatar holds only Settings, My Home and Sign out; Service cards' ⚙ holds bundles, offers, forms and payment plans. |
| **Coordinator / photographer** | Seats inside the same event | Same event screens with fewer controls. No separate area. |
| **Admin** | 45 kept, 82 forward | **The approved admin stays** (five tabs 13 Nov, Focus and Full 14 Nov, regroup 17 Nov in `admin_reorg_2026-11-16/`). Every old admin URL forwards (already mostly done). |

> **Already drawn and approved (owner, 1–3 Dec):** the event dashboard, Today, My Home, People, Discover, event Suppliers, the supplier five tabs, the guest Event Hub (walkthrough 5) and its way out, and the sidebar rule; earlier: the front page v6 (20 Nov), the admin five tabs (13–17 Nov), sign-in (24 Nov), onboarding steps (10 Nov), Unichat v3 (20 Nov), Maya pay v3 (21 Nov), the coordinator seat (21 Nov). Event Suppliers is the 3 Dec Find | My list drawing, which supersedes 2 Dec. This plan does not redraw any of them: it only says which URL lands where. Where § 8 and those drawings differ, the drawings win.

### 8.2 The proposals

| # | What the person gets | Back end keeps | How it lands | Owner yes/no |
|---|---|---|---|---|
| **W1** | **One home per person, tools on top.** No page that is only a list with a back button. Lists open as a `Sheet`; full tools as `RiseScreen`. | Every route stays as a deep link that opens the same sheet (intercept routes already do this for Papic). | The MERGE INTO rows in § 2 and Appendix B; `every-back-goes-home`. | D-W1 |
| **W2** | **One look for every link with a token** (claim, join, crew, Papic join/me/order/seat/claim, Panood cam, supplier claim/lock/fit, Samahan join, demos). Valid → straight in. Ended → one card: "This link has ended" + who to ask. Used → sign in. | URLs stay: they are on printed QR codes and in sent emails. Each token table and check stays. | One shared token-landing template + one resolver in `lib/`; each page becomes a thin entry. | D-W2 |
| **W3** | **No dead or looping links.** Every old URL goes to its one new home in one hop (301). | Every path keeps working. | `lib/routes.ts` builders only; the 19 `next.config.ts` redirects and the `lib/legacy-redirects.ts` maps fold into **one** redirect list; `SITE.md` is generated from it; a guard fails a chain or a 307. | D-W3 |
| **W4** | **Honest screens everywhere:** full, empty and "Couldn't read" never look alike. | Every reader stays; it reports `ok · empty · failed`. | One screen loader returns those three; each template draws them once (§ 4). Copies `lib/guests-read-is-honest.test.ts`. | D-W4 |
| **W5** | **No half-on features.** A person sees a thing or does not; nothing appears for some and not others by accident. | The code that is kept stays; plan gates move to `TIER_CAPS` / `lib/event-plans.ts`. | Settle the 48 `lib/*-flag.ts` modules: each is ON for all (delete the branch), OFF (delete the code) or a plan gate. A builder lists them; the owner rules per row. | D-W5 |
| **W6** | **Fewer "Are you sure?"** Ask only before something that cannot be undone; everything else saves at once with Undo in the toast. | Same writes; undo is a second write. | `ConfirmDialog` only for the irreversible (house rule); the toast carries Undo. | D-W6 |
| **W7** | **One editor per thing.** No quick editor and full editor for the same invite, Event Hub, logo or card. | Same tables and saves. | One editor shell; each thing keeps one editor; duplicates forward (rows in Appendix B). | D-W7 |
| **W8** | **Public pages that are always right and fast.** Features, supplier lists by event/category/city, help and pricing come from data, not hand-typed pages. | Catalogs and taxonomy stay the source. | One price reader: `app/features/_feature-price.ts` folds into `lib/v2-catalog.ts`; pages cached and refreshed on save; `/tl/*` drawn from the same data in Tagalog. | D-W8 |
| **W9** | **Start an event in the fewest steps:** what kind → when (or "not yet") → a name → see your event. The account is asked for at save. | `events`, `events_host`, `event_members`, `event_type_vocab` unchanged. | **One creator**: `commitOnboardingEvent` (`app/onboarding/_shared/commit-event.ts`) replaces the other three inserts (`wedding/actions.ts`, `simple/actions.ts`, `(account)/create-event/actions.ts`). **One wizard engine** with steps as data from `event_type_vocab`, replacing `onboarding-shell.tsx` (4,774 lines) + `generic-onboarding.tsx` (1,981). `/onboarding/simple` and `/create-event` forward into `/onboarding/[type]`. | D-W9 |
| **W10** | **One chat that looks the same for everyone.** Host, supplier, coordinator and group chat use the same thread; quotes, dates and payments open on top and post one card. One inbox per person. | Threads, cards (`lib/chat-cards.ts`), booking lock (`lib/chat-lock-booking.server.ts`) unchanged. | One thread template for all seats (today: couple 1,087 lines, supplier 2,751 across 109 files, workspace 3,201, Samahan `group-chat-view`); tools load only when opened. | D-W10 |
| **W11** | **One door to sign in or sign up.** Type your email; we know if you are new. Then the one "How should we call you?" card (`/signup/you`). | Same auth and profile tables. | `/login` handles both; `/signup` forwards; forgot and reset stay. | D-W11 |
| **W12** | **One receipt look.** A receipt for an order, a payment or a fee looks the same and prints the same. | `payments`, `orders`, receipts unchanged. | One receipt template and one reader for `/receipts/[receiptId]`, `/receipts/order/[orderId]`, `/receipts/payment/[paymentId]`; URLs stay (they are in emails). | D-W12 |
| **W13** | **Every email and notification lands on the right screen,** with the right sheet open, in one tap. | Delivery log and templates (`lib/email-template.ts`) unchanged. | Every link built with `lib/routes.ts`; a guard fails a typed path in an email or notification. | D-W13 |
| **W14** | **Fewer words.** No helper text that repeats the title, no "coming soon", no counts typed by hand. | Nothing. | The no-placeholder rule (owner) checked per template in the Fable pass. | D-W14 |

### 8.3 What it adds up to

| | Today (kept) | After W1–W14 (estimate, to confirm per row) |
|---|---|---|
| Places a person can land | 329 kept URLs | about 30 homes + sheets; every other URL is a deep link or a forward |
| Ways to create an event | 4 inserts, 3 wizards | 1 creator, 1 wizard |
| Chat screens | 4 thread builds | 1 thread template |
| Redirect homes | 3 (config, middleware maps, stub pages) | 1 list, generated `SITE.md` |
| Feature flags | 48 modules | only real plan gates, in the plan files |
| Screens to draw | ~26 drawings (§ 7) | the same ~26: W1–W14 make the drawings simpler, not more |

### 8.4 Order (follows the owner's order: suppliers + payments → couples + guests → admin)

0. **The old pages come first** (owner, 5 Dec: *"make sure to focus on the pages that are still old"*). Every step below is done on an old page from Appendix C, moved into its approved home, area by area. W3, W4 and W13 travel with each move instead of being separate work.
1. **W3, W4, W13** first: no visible change, they make every later move safe.
2. **W2, W12, W6** with the supplier and payments pass.
3. **W9, W10, W11** with the couples pass (each needs a Fable drawing).
4. **W1, W7, W8** with the couples and guests pass, one area at a time.
5. **W5, W14** throughout: settle each flag and cut each extra line when its screen is touched.
6. Admin last: the forwards are mostly in place already.

Each step is its own PR, inside the 40-job CI budget, with the usual preflight. Nothing here merges without the owner's yes on its D-W line.

### 8.5 Recommended answers (the checker's lean, not a ruling)

> The owner asked for the checker's recommendations on 5 Dec. These are recommendations only. Nothing is ruled until the owner says yes or no.
> Corrected the same day: four questions were already settled by approved drawings (H1, H2, H3, S1). Fable has been asked to replace its invented home frames with the approved drawings and to drop the settled questions.
> The question numbers are those in the site-map drawings (PR iscasasola/setnayan-platform#8813, `build-sessions/simplified-site-map-2026-12-06/README.md`).

**The W lines.** Yes to D-W1 to D-W14, in the order of § 8.4. Two of them come with a condition:
- **D-W5:** yes, but the owner rules flag by flag on the builder's list. No flag is settled in bulk.
- **D-W9, D-W10, D-W11:** yes, but each one gets its own Fable drawing and the owner's OK before any build.

| Q | Recommend | Why |
|---|---|---|
| V1 top bar of five + Start | **No: keep the approved front page v6** | The 20 Nov approved bar is ☰ menu · wordmark · quiet Sign in. Changing it would undo an approved drawing. |
| V2 public demos survive (D-P3) | **Yes** (Papic: owner's own yes, 6 Dec, 5 credits, photos not saved) | The 23 Nov ruling removed "Try it first" doors in the supplier Store. A visitor demo is page-order rule 1, "show it working". If the owner meant every demo, the answer flips. |
| V3 "Sign in" a quiet word | **Already true** | Approved front page v6 (20 Nov). |
| V4 `/papic`, `/pa3d` stay as pages under Features | **Yes** | They are linked from outside and printed. |
| G1 pay and the three receipts stay their own pages | **Yes** | Emails point at them, and hosts and suppliers open them too. |
| G2 venue screens stay outside the one link | **Yes** | They run on a TV or projector, not a guest's phone. |
| G3 `/[slug]/pabuya` → `/[slug]/gifts` (D-R6; the 30 Sep ruling names `gifts`) | **Yes** | The address is text a guest reads, and "Pabuya" is a retired word. A 301 keeps printed links working. |
| H1 chats a view of Suppliers, not a sixth tab | **Already ruled: no** | Chat stays on the top bar (owner, 2 Dec, event Suppliers ruling). |
| H2 Account from the avatar, My Home first | **Mostly ruled** | My Home is its own approved home (2 Dec), not an Account row. The avatar opens Account. |
| H3 "Your services" under Today | **Already ruled: no** | Services, Prints and Studio open from Hub › Tools (owner, 1 Dec, simpler event dashboard). |
| H4 E-Gifts manager under Hub | **Yes** | Guests meet E-Gifts on the Event Hub. |
| H5 contracts, paperwork, orders into Documents (D-M7) | **Yes** | Documents already reads all three. |
| S1 Menu holds Settings, Team, Plan, Billing and receipts | **Already ruled: no Menu** | The avatar holds only Settings, My Home and Sign out; the rest sits behind Service cards' ⚙ or in Settings (owner, 1 Dec, supplier five tabs). |
| S2 "Your details" under Shop | **Yes** | Follow the shipped menu. |
| S3 emcee and band libraries under Shop | **Yes** | They are what the shop sells. |
| S4 one shop editor for three (D-M8) | **Yes** | All three edit the same public page. |
| C1 coordinator reaches the event only from the client card | **Yes**, plus the invite link | A coordinator invited by a host lands on the same card. |
| C2 coordinator seat = host's five tabs minus Book and Pay | **Yes** | Only a host books or pays (CLAUDE.md § 4). |
| C3 photographer needs nothing more | **Yes** | Papic, editorial media and the crew and camera links already cover the job. |
| A1 admin phone bar | **Follow the approved admin** | Five tabs (13 Nov), Focus and Full (14 Nov), regroup (17 Nov). Not reopened here. |
| A2 Badge progress = Offers & gifts › Badges | **Yes** | It gives the queue the address it lacks. |
| A3 admin forwards stay 307 (D-R2) | **Yes** | Only staff use those URLs and the views may move again. A 307 is not cached, so a later move needs no clean-up. |
| F1 ended card gets a button | **Yes, but only on guest links:** "Open the Event Hub" to `/[slug]` | The event is known from the token, and the hub needs no login. Supplier and admin links get no button: there is nowhere honest to send them. |
| F2 `/host/accept/[token]`, `/i/[slug]` wear the token look | **Yes** | One look for every link with a code in it. |
| F3 `/onboarding/wedding` stays a type; only `/onboarding/simple` and `/dashboard/create-event` forward | **Yes** | The wedding address is linked from outside. Its steps become data in the one wizard. |
| F4 a new person still sets a password before the name card | **Yes** | It changes no auth. A sign-in without a password is a separate decision. |
| F5 "Pay now" before payment, quiet "Print receipt" after | **Yes** | One main button per screen. |
| F6 the quote amount comes from the service card | **Yes, filled in from the card and changeable** | Suppliers quote custom jobs. The card price is the starting point, read from the catalog, never a number written into the code. |

### 8.6 Old-page drawings the owner approved here (rows to add to the corpus DECISION_LOG)

> ⚠ **PROVISIONAL, NOT REVIEWED (owner, 6 Dec: *"i only used your recommendation but i never read them"*).** Every "Approve … my answers (Recommended)" below was the owner accepting the checker's recommendation without reading the drawings or the answers. Two are the exception: batch 2 ("as drawn") and D-M7 (one Documents page), which the owner picked themselves.
> - **Do not add these rows to `DECISION_LOG.md` as approvals.**
> - **Do not start a build from them.**
> - Each batch needs the owner's own review first. Section 8.7 lists the answers that most need the owner's eyes.
> - The rows stay here only as the checker's recommendations.

> These approvals were given in this session. This session cannot push to the specs corpus, so the controller adds each row to `DECISION_LOG.md` as written here.

> **Dark mode applies to every row below (owner, 6 Dec: *"Remember the background for dark mode has a theme"*).** Every approved page is built in dark to `DARK_MODE_STANDARD_2026-11-20.md` and HOUSE_DESIGN_STANDARD K2, whatever its drawing shows:
> - The page is **flat** (`--color-page`). Only the screen's **top block** carries the family's glow (`--color-band-glow`, lit from the top right, with a faint second light at the bottom left). Cards are one step lighter. There are no shadows and no white surfaces.
> - **Host and coordinator pages:** the events family, terracotta (glow `#EE8456` + `#CBA766`). The 2 Dec Energy Orange was dropped, and the couple side keeps today's terracotta.
> - **Supplier pages** (Deep Search): **Luminous Blue Hour** (2 Dec): navy page; glow `#1F5FD6` + `#F2B86B`; cards at the navy + 4/8/12 % white; the values in `supplier-look.css`.
> - **Admin:** monochrome, no glow. **Guest Event Hub:** never the app's glow.
> - The 16–17 Nov drawings (batches 1–3) come from before the 20 Nov dark standard. Their dark look is taken from the standard, not from the drawing.
> - Proof for each build: a 390 px dark screenshot showing the glow on the top block (K2.3).

| Date | Row to add |
|---|---|
| 2026-12-06 | ✅ **OWNER — BATCH 1 OF THE OLD PAGES: ALL 11 MEMORIES AND LIVE-STREAM PAGES APPROVED.** Owner picked *"Approve all 11"* on `prototypes/event_pages_memories_doors_2026-11-16/event_pages_memories_doors_2026-11-16_fable.html` (16–17 Nov, a look-only redraw: same page, same words, same order).<br>⇒ Approved pages:<br>· Kept alive `/dashboard/[eventId]/alaala`<br>· Story Assignments `…/alaala/assignments`<br>· Photos to Drive `…/studio/photo-delivery` (its two Sync cards stay)<br>· Thank-You Video `…/memories/thank-you`<br>· Playlist `…/studio/playlist`<br>· Live stream `…/studio/live-studio-control`<br>· Live stream setup, venue check and cameras `…/studio/panood/setup`, `…/setup/venue-check`, `…/cameras`<br>· Memory lane `…/live`<br>· Shared code `…/studio/papic/crew`<br>**Built with:** the 1 Dec event frame and tab order (Today · Guests · Suppliers · Hub · Memories, no count on chat); each back button points where the page lives now (Memories, or Hub › Tools for the services); prices read from `platform_retail_catalog_v2`; the house templates of #8811.<br>The Live stream lock card follows the 🔒 rule (Problem → Solution → preview → price → one button) as drawn. |
| 2026-12-06 | ✅ **OWNER — BATCH 2 OF THE OLD PAGES: 5 HUB AND GUEST PAGES APPROVED AS DRAWN.** Owner picked *"Approve all 5 as drawn"* on `prototypes/event_pages_hub_doors_2026-11-17/event_pages_hub_doors_2026-11-17_fable.html` (17 Nov, a look-only redraw).<br>⇒ Approved pages:<br>· Requests `/dashboard/[eventId]/guests/claims`<br>· Invite guests `…/guests/invite`<br>· Invitation · guest QRs `…/invitation`<br>· Save the Date `…/studio/save-the-date`<br>· Living hero `…/website/living-hero`<br>**Built with:** the 1 Dec event frame and tabs; backs pointing where each page lives now.<br>⚠ **For the controller:** the owner chose "as drawn" after being told that page 3 keeps its own "Your monogram" editor and the words "Your invitation site". Both clash with `docs/brand.md` (Logo Maker, never Monogram; Event Hub, never site), which says it wins on wording. Reconcile before build: either brand.md gets an owner-approved exception, or the words change. |
| 2026-12-06 | ✅ **OWNER — BATCH 3 OF THE OLD PAGES: 4 HOST PAGES APPROVED.** Owner picked *"Approve all 4"*.<br>⇒ Approved pages:<br>· Supplier contracts `/dashboard/[eventId]/contracts` and Disputes `…/disputes`, from `prototypes/event_pages_suppliers_doors_2026-11-16/`<br>· Import guests from a file `…/guests/import`, from `prototypes/event_pages_guests_doors_2026-11-16/`<br>· Your services (the Orders page) `…/orders`, from `prototypes/event_dashboard_clean_2026-11-16/` frame "Your services, opened"<br>**Built with:** the 1 Dec frame; Your services goes back to Hub › Tools (1 Dec), not Today. |
| 2026-12-06 | ✅ **OWNER — D-M7 YES: ONE DOCUMENTS PAGE.** Owner picked *"Yes, one Documents page"*.<br>⇒ `/dashboard/[eventId]/contracts`, `…/paperwork` and `…/orders` become sections of `…/documents`, which already reads all three (`readEventContracts`, `readEventPaperwork`, `fetchOrdersForEvent`). Each old address forwards (301, one hop) to its section of Documents.<br>The batch 3 drawings of Contracts and Your services are used as those sections. |
| 2026-12-06 | ✅ **OWNER — BATCH 4 OF THE OLD PAGES: THE 25 NOV FINAL-CHECK FIXES APPROVED.** Owner picked *"Approve all 5 fixes"*.<br>⇒ From `prototypes/final-check-area-2_2026-11-25/`:<br>· § 2 Find your date: `…/date-selection`<br>· § 3 one shared Back button and one title on the guest sub-pages, Souvenirs `…/guests/souvenirs` included<br>· § 5 Paperwork, one hero number: becomes the Paperwork section of Documents (D-M7)<br>· § 8 the seating chart and walkthrough rise over Seats: `…/seating/chart`, `…/seating/walkthrough`<br>⇒ From `prototypes/final-check-area-5_2026-11-25/`:<br>· B5 Deep Search status chips: `/vendor-dashboard/deep-search`<br>**Built with:** the 1 Dec frames. The supplier bar is the 1 Dec five tabs, not the drawing's four, and has no top-bar "+ Create service card". |
| 2026-12-06 | ✅ **OWNER — VISITOR: THE 17 OLD PUBLIC PAGES APPROVED, WITH THE CHECKER'S 10 ANSWERS.** Owner picked *"Approve all 17, my answers"* on `build-sessions/simplified-site-map-2026-12-06/draw-visitor.html` (Fable, 6 Dec, platform PR #8813). The 10 answers:<br>(1) Taglish Features moves to the story layout once its rows are written in Taglish.<br>(2) Pricing names the first level **"Free Event"** (3 Dec ruling), not "Free".<br>(3) ~~The quiz asks three questions~~ — superseded 6 Dec: the owner removed the quiz (row below).<br>(4) The supplier directory gets one shelf of verified supplier cards per event, above its place links.<br>(5) The full directory gets the main button "Start planning free".<br>(6) The 3D booth shows a soft "not set up" card while its switch is off, never a not-found.<br>(7) The booth is look-around only: no Book or Message spot is invented.<br>(8) "Everywhere else, they watch. Here, they book." stays out (it reads as a rank claim).<br>(9) `/about` carries the Google Drive and YouTube lines and the Privacy Policy link before `/our-story` forwards to it.<br>(10) `/vendor/claim/[token]` and `…/finalize` are renamed `/supplier/claim/…`, with a 301 from the emailed links. |
| 2026-12-06 | ✅ **OWNER — GUEST: THE 11 OLD GUEST PAGES APPROVED, WITH THE CHECKER'S 9 ANSWERS.** Owner picked *"Approve all 11, my answers"* on `build-sessions/simplified-site-map-2026-12-06/draw-guest.html` (#8813). The 9 answers:<br>(1) A dead "Claim your profile" link keeps "Back home".<br>(2) Join event keeps one "Already have a Setnayan account? Sign in".<br>(3) "This event QR is already assigned to someone" gets "Open my invitation" (E8; the same as ended guest links, F1).<br>(4) A crew dead end says "Go to Setnayan".<br>(5) "Shoot from the Setnayan app" stays hidden until a store link is set.<br>(6) A dead Papic link has no button; the wordmark goes home.<br>(7) "Make your avatar" on Explore the venue hides for a reader with no personal key.<br>(8) `/live` (the venue TV screen) stays dark.<br>(9) An expired Papic demo gets "Try it again", which opens the Papic demo on the front page. |
| 2026-12-06 | ✅ **OWNER — HOST: THE 14 REMAINING OLD HOST PAGES APPROVED, WITH THE CHECKER'S ANSWERS.** Owner picked *"Approve 14, my answers"* on `build-sessions/simplified-site-map-2026-12-06/draw-host.html` (#8813). The answers:<br>· Recent activity shows the category's name from the taxonomy, never the raw key in brackets.<br>· After "Close out the day" the sheet closes onto Today.<br>· A helper does not see the "Plan it myself" switch.<br>· A failed read says "Couldn't read" (house wording).<br>· Your Chapters is a list sheet under My Home ⚙ › Your story; its form opens from "Create chapter".<br>· Each access request opens its own row sheet.<br>· **Sponsors are a filter on the one guest list** (25 Nov "a sponsor is a guest with the sponsor role"), not a third Guests · Seats choice; "Marked yes" stays.<br>· Guest columns are not drawn or built while `GUEST_COLUMNS_ENABLED` and the privacy control are off; when they are switched on, they fold into Hub.<br>· The ended "Accept your invitation" card has one Sign in button.<br>· "Monogram Hero" and the Live Watch "Monogram" overlay are renamed **Logo** (word rule).<br>· **Documents folds into Today**, not Suppliers.<br>· Manpower is a view under Suppliers. The host may type what they pay their own crew there, read by the one budget reader (`resolveEventMoney`) and formatted by `lib/php.ts`.<br>· "E-Gifts" is the one title for every event type.<br>· Whether `PABUYA_PUBLIC_ROUTE_ENABLED` and `NEXT_PUBLIC_PANOOD_STREAMING_ENABLED` are on in production is read from the live env (W5), not assumed.<br>· Both print pages get one Print button; the camera page is titled "Join cards". |
| 2026-12-06 | ✅ **OWNER — SUPPLIER: THE 6 REMAINING OLD SUPPLIER PAGES APPROVED, WITH THE CHECKER'S ANSWERS.** Owner picked *"Approve 6, my answers"* on `build-sessions/simplified-site-map-2026-12-06/draw-supplier.html` (#8813). The answers:<br>· Your details is one list (Name and logo · What you do · Where you work · Contact · About · Deep Search · How clients pay you · Something wrong?) in a sheet over Shop, with no picker.<br>· Deep Search has one way in: its row opens the Deep Search sheet.<br>· The page's three figures live on the Shop tab only.<br>· The mood board opens one fold at a time; "Back to event brief" goes and ✕ is the only way out.<br>· There is one Live switch, the one on the Service cards list.<br>· On "Invite shops you trust", Share is the main button and Done is neutral.<br>· Add a service stays one form.<br>· Whether the old six-step wizard is off for good is read from the live flag (W5), not assumed. |
| 2026-12-06 | ✅ **OWNER — ADMIN: THE LAST 3 OLD PAGES APPROVED, WITH THE CHECKER'S 15 ANSWERS. EVERY ONE OF THE 182 OLD PAGES NOW HAS AN APPROVED DRAWING.** Owner picked *"Approve all 3, my answers"* on `build-sessions/simplified-site-map-2026-12-06/draw-admin.html` (#8813). The answers:<br>**Editorial review** `/admin/editorial-review/[editorialId]`: flags open as folds, one at a time; "Save rewrite" is neutral, so "Unlock for couple" is the one main button; a failed read gets "Try again"; the top bar's back is the only back.<br>**Dispute** `/admin/force-majeure/[flagId]`: "Take ownership" is the head's main button; the six outcomes are one dropdown with one notes box; a change-order amount goes through `lib/php.ts`; the page says "supplier", never the stored "vendor"; an unreadable flag says "Couldn't read this flag" in place, never throws; the title is **"Dispute"**, matching the host's page.<br>**Screens map** `/admin/ugat/map`: it is named "Screens map" (the approved Catalogue drawing); it shows every entity type in the code, grouped; on a phone the node card sits under the map; search is an icon until pressed; it uses admin monochrome, with ok, warn and danger only for edge states. |
| 2026-12-06 | ✅ **OWNER (own words, not a recommendation) — THE PRICING QUIZ IS REMOVED.** Owner asked *"i dont know why we have pricing quiz?"*, was told it is the 25 Oct questionnaire (`/pricing/plan`, prototype `pricing_ours_only_2026-10-25/quiz.html`) whose only door is one grey link on `/pricing` plus a tour step, and whose "old way" block compares costs against the same day's *"never compare so i do not look cheap"*. Owner, verbatim: *"remove pricing quiz"*. **Supersedes** the 25 Oct row "PRICING — OURS ONLY + THE QUESTIONNAIRE" for the questionnaire part only (`/pricing` itself stays), the 6 Dec E1 answer (3-question quiz), visitor answer (3) and the provisional "drops the old-way block" pick.<br>⇒ `/pricing/plan` forwards **301 to `/pricing`**. `/pricing` alone shows the plans, each with its `PlanBuyCta` door.<br>**Build delta** (one PR): delete `app/(shell)/pricing/plan/` (`page.tsx`, `_plan-quiz.tsx`, `_plan-steps.ts`) and `lib/old-way-costs.ts`; remove the "See what Setnayan does for you →" link and the `pricing-quiz` tour step (`lib/tours.ts`); drop `/pricing/plan` from `lib/store-shell.ts`, `lib/plan-buy-doors.ts` and the `_pricing-reads.ts` comment; update `pricing-ours-only.test.ts`, `every-plan-has-a-checkout-door.test.ts` (test 3 becomes /pricing only), `money-reads-tell-the-truth.test.ts`; the ship controller regenerates `screens.generated.json` and the baselines that name the page (`wrong-words`, `template-score`, `port-control`, the server-action budget list). No data is lost: the quiz read the same catalog prices as `/pricing`. |
| 2026-12-06 | ✅ **OWNER (own words) — THE PAPIC DEMO STAYS, WITH 5 CREDITS, AND ITS PHOTOS ARE NOT SAVED.** Owner, verbatim: *"i think papic demo is a good test experience. But the papic demo will give you 5 credits to test it out. register face tag, take a photo."* then *"photos will not be saved."* This answers D-P3 **for Papic only** (`/papic/try`, the demo on `/papic`, the QR leg `/papic/demo/[token]`); `/pa3d/try`, the 3D plan and live-stream demos and `/sample` stay open.<br>⇒ The demo is: scan → **register your face** → **take a photo** → it comes back **tagged**. It gives **5 demo credits** (one credit = one photo). Nothing is kept by Setnayan.<br>**Exists:** the flow already runs in that order (`demo-join-flow.tsx`: consent → camera → registering → shoot, on-device tagging); photos already relay phone-to-screen and never reach a table (`_papic-scan.tsx` "NOTHING IS PERSISTED"); the button already says "demo credits".<br>**Delta:** ① `DEMO_SHOT_CAP` in `lib/demo-sessions.ts` goes from 3 (the 3 Jul cap) to **5**; it stays the one source, handed to the phone page, and the cap is counted per demo session across both phones as today. ② The pop-up line in `papic-demo-overlay.tsx` says "demo shot(s) left"; it becomes "demo credit(s) left", so one word is used everywhere. ③ **Answered by the owner:** *"all photos taken should be directly saved to your phone."* "Not saved" means not kept by Setnayan. Every photo goes straight to the phone that took it, as part of the same shutter tap, with no separate save button. Today each photo has its own save button (`saveFileToDevice`, `lib/save-to-device.ts`); the delta makes the save part of the shot. **A limit of the web, said plainly:** a browser cannot write to the photo gallery silently. On Android and desktop the photo downloads at once. On iPhone the share sheet opens and the person taps "Save Image" once (the shutter tap must still count as the press when the sheet opens, so the save starts before the tagging finishes). A failed save says so with Try again, never a silent miss. The style set on the pop-up is baked in at the moment of the shot. |
| 2026-12-06 | ✅ **OWNER (own words) — D-P3 ANSWERED: THE PUBLIC "TRY IT" DEMOS STAY, AND THE 3D PLAN DEMO AND THE SAMPLE EVENT ARE UPDATED.** Asked whether `/pa3d/try` (with `/3d_plan/demo/[token]`) and `/sample` stay or go after the 23 Nov "no more try first" ruling (which was about the supplier Store). Owner, verbatim: *"stay but update it."* ⇒ Every public demo stays: Papic (row above), the 3D plan room, the live-stream demo leg (`/panood/demo/[token]`) and the sample event.<br>**"Update" means the current look and the current product:** ① `/sample` is drawn in the old look: no shell and no `PageMasthead`, typed sizes (`text-[11px]`, `text-4xl`). It moves into the public shell and the house type scale. Each persona opens what that person really sees today: the guest Event Hub as it is now, and for the couple the five-tab event (Today · Guests · Suppliers · Hub · Memories). Everything still comes from the fixtures (`lib/sample-event/`), never a table. ② `/pa3d/try` shows the 3D plan as it looks now, and its QR leg uses the shared token-landing look (W2).<br>**Drawing first:** none of `/sample`, `/pa3d/try` or the Papic demo screens has a drawing (Fable coverage: "July homepage demo; no drawing"). Fable draws the three, the owner OKs the drawing, then one build. |
| 2026-12-06 | ✅ **OWNER (own words) — THE DEMO DRAWINGS: FOUR ANSWERS.** On Fable's board `build-sessions/simplified-site-map-2026-12-06/draw-demos.html` (#8813 @ 392c9f272, 7 screens, every frame "Drawn 6 Dec · awaiting owner OK"). Owner, verbatim: *"1. shared 2. remove pop-up 3. yes 4. yes"*.<br>① **The 5 Papic demo credits are one count shared by both phones**, as `DEMO_SHOT_CAP` counts today.<br>② **The Papic pop-up is removed.** No page opens it any more: `/papic` and `/papic/try` show the two codes on the page. Retire `app/_components/home/papic-demo-overlay.tsx` and its pieces (the home dock-tile path in `demo-session-actions.ts` stays only if another demo uses it). The "Try it now with a friend" words in `lib/studio-apps.ts` lose their pop-up; the expired card points to "the Papic page".<br>③ **The sample couple's event gets sample suppliers, a budget and payments**, added to the fixtures (`lib/sample-event/`), never a table and never real money. The sample's Suppliers tab and "to pay" read those fixtures through the same shapes the real pages use (booked = `BOOKED_EVENT_VENDOR_STATUSES`; totals shaped like `resolveEventMoney`), and every peso is formatted by `lib/php.ts`. No price from the catalog is typed into a fixture.<br>④ **The 3D demo copies the host's real 3D room** (Guests › Seats › 3D room, with "Guide me · Walk in · View only"), as drawn.<br>The board's other 29 yes/no questions are small and follow the house rules; they stay open on the board until the owner OKs the drawings as a whole. |
| 2026-12-06 | ✅ **OWNER (own words) — THE PAPIC DEMO USES THE REAL CAMERA PAGE AND THE REAL FACE TAGGING.** Shown the redrawn demo (`draw-demos.html`, #8813 @ a8aae88a3, whose phone leg was the demo's own screens), owner, verbatim: *"use actual face tagging and camera page"*. This follows the 22 Nov ruling "ONE CAMERA INTERFACE" (*"we only have one camera interface and that should be it"*).<br>⇒ The demo's own phone screens retire (`app/papic/demo/[token]/_components/demo-join-flow.tsx`: its consent, register and shoot steps). The demo phone opens **the one Papic camera** (`prototypes/papic_camera_complete_2026-10-24_fable.html`; code `app/papic/guest/_components/papic-guest-capture.tsx`) in a **demo mode**, the way a seat opens it in seat mode. The face step is **the real face step** (`DayOfFaceEnroll` / `selfie-capture.tsx`, its words from `lib/face-enroll-refusal.ts`), and tagging is **the real tagging** of that camera.<br>**Demo mode changes only:** ① the credit count reads the demo cap (`DEMO_SHOT_CAP` = 5, shared by both phones), and the camera's own "credits ran out" state ends the demo; ② each shot is saved to the phone (the save-first path the seat already uses) and is **never uploaded**: no `papicUploader`, no My shots upload marks, no `/api/papic/guest-tag` write; ③ the face vector stays on the phones, as the demo does today; ④ guest-only parts that need an event (photo terms, Kwento, Challenges, Add from your phone, public sharing) are not shown, as for a seat.<br>**For the drawing:** Fable redraws the phone leg from the approved camera drawing; nothing new is invented. Open for the drawing, said plainly: the real camera's Tag is the viewfinder scanner (it reads a guest's QR), and its face matching follows the event's face mode, so the drawing must show how a friend is tagged in the demo using those real pieces. |

### 8.7 What the owner should read first (the recommendations that change the most)

These are the recommendations accepted without reading that most change what people see, what money does, or a word rule. Each is a yes/no for the owner's own review:

1. **Sponsors become a filter on the one guest list**, not a third Guests · Seats choice (host).
2. **Documents sits under Today**, and Contracts, Paperwork and Orders become its sections (D-M7 was the owner's own pick; the Today placement was the checker's).
3. **Manpower:** the host types what they pay their own crew, read by the one budget reader (money a person types).
4. **Batch 1 Live stream:** the locked card is approved as drawn, without a new lock-card drawing.
5. **Visitor:** drop the "Everywhere else, they watch. Here, they book." headline.
6. ~~**Visitor:** the pricing quiz drops its old-way block and asks only 3 questions.~~ **Answered by the owner, 6 Dec: the quiz is removed** (`/pricing/plan` → `/pricing`).
7. **`/vendor/claim` is renamed `/supplier/claim`**, with a forward from emailed links.
8. **Guest:** "Try it again" on an expired Papic demo. The owner kept every demo on 6 Dec, so the button has somewhere to go; the yes/no on the button itself is still open.
9. **Admin:** the dispute record is titled "Dispute"; the map is named "Screens map".
10. **Batch 2, page 3** (owner's own pick, "as drawn"): it keeps "Your monogram" and "invitation site", which clash with `docs/brand.md`.

The rest are small (button weight, one fold at a time, house wording for errors) and follow the house standard either way.

## Appendix A · Every pop-up, with its verdict (from the area passes; identical components grouped)


### A.public + guest (89 rows)

| Pop-up | Component | Opened from | Verdict | Reason |
|---|---|---|---|---|
| Site menu drawer (☰) | app/_components/frontdoor/front-door-shell.tsx | every public page | KEEP | Page scrolls behind; use shared backdrop, Move 320, terracotta Sign in. |
| Sign-in pop-up | app/login/_components/sign-in-card-modal.tsx | every public page (Sign in pill), /papic/try, /login | REBUILD ON Sheet | Hand-rolled aria-modal; passes K3 but should be the one Sheet. |
| Home ⓘ notes + "See the four plans" details | app/_components/frontdoor/front-door-landing.tsx | / | KEEP | Native details, one open at a time; passes. |
| Home close (two accent buttons) | app/_components/frontdoor/front-door-landing.tsx | / | KEEP | Not a layer; make second button a text link (K1). |
| Home overlays (Download / demos host) | app/_components/home/HomeOverlays.tsx | / | REBUILD ON Sheet | Hand-rolled aria-modal (public.md code inventory). |
| Papic demo overlay | app/_components/home/papic-demo-overlay.tsx | /papic, /papic/try | KEEP | Live demo frame; check backdrop matches shared one. |
| Live Watch "Try the control room" dialog | app/_components/home/panood-demo-overlay.tsx | /panood (→ /features/live-watch) | REBUILD ON Sheet | Page scrolls behind; spinner; serif title. |
| 3D Plan demo overlay | app/_components/home/plan3d-demo-overlay.tsx | /pa3d | KEEP | Demo frame; check backdrop (not reached in audit). |
| Features ⓘ row popup | app/features/_row-sheet.tsx | /features | KEEP | Passes K3; make "Got it" neutral, drop caption table. |
| Features story Explain notes | app/features/_sections/_Story.tsx | /features | KEEP | Same shared Explain primitive as the row popup. |
| "Who are you" PickMenu | app/features/_story-client.tsx | /features | KEEP | Shared PickMenu; fix backdrop once in PickMenu. |
| Articles Tag / Sort PickMenus | app/(shell)/articles/(list)/page.tsx; app/(shell)/articles/_components/feed-view.tsx | /articles | KEEP | Sort becomes SortFace icon; shared backdrop. |
| Plan quiz "Event type" PickMenu + 17 InfoTips | app/(shell)/pricing/plan/_plan-quiz.tsx | /pricing/plan | DELETE | The owner removed the quiz, 6 Dec. |
| Pricing ⓘ notes | app/(shell)/pricing/page.tsx; app/(shell)/pricing/_pricing-pickers.tsx | /pricing | KEEP | Inline notes; fine once the tour is gone. |
| Pricing first-visit spotlight tour | app/_components/guest-spotlight.tsx (tourKey pricing_page_v1) | /pricing | DELETE | Owner E2: no auto-tour on /pricing; CLS 0.47. |
| Onboarding "What do you need?" PickMenu | app/onboarding/[type]/_components/generic-onboarding.tsx | /onboarding/[type] | KEEP | Shared PickMenu; fix backdrop once. |
| Onboarding "More about this" ⓘ | app/onboarding/_shared/setup-card.tsx | /onboarding/wedding | REBUILD ON Sheet | Blur without dim, page scrolls, outside tap ignored. |
| Onboarding "Which one is you?" PickMenu | app/onboarding/wedding/_components/wedding-cards.tsx | /onboarding/wedding | KEEP | Shared PickMenu; fix backdrop once. |
| Help "Message us" sheet | app/_components/help-ask/message-us.tsx | /help | KEEP | Passes K3; native select becomes PickMenu. |
| Help topic accordions + Yes/No | app/_components/help-ask/help-ask-view.tsx | /help/topics/[key] | KEEP | Fine. |
| "Report this page / shop" sheet | app/_components/report-page-button.tsx | /articles/[slug], /v/[slug], /[slug], /u/[userSlug] | KEEP | Passes K3; gold Submit becomes terracotta; reasons in PickMenu. |
| For coordinators ⓘ / details | app/(shell)/for-coordinators/_fc-info.tsx | /for-coordinators | KEEP | Open in place; passes. |
| For suppliers "See all" sheet | app/for-suppliers/_components/supplier-front-client.tsx | /for-suppliers | KEEP | Shared Sheet; passes K3. |
| 3D Plan FAQ details | app/(shell)/pa3d/page.tsx | /pa3d | KEEP | Open in place; motion off-token only. |
| Papic page details | app/(shell)/papic/_papic-sections.tsx; app/(shell)/papic/page.tsx | /papic | KEEP | Open in place. |
| Papic look pills (ORIG/RETRO/…) | app/(shell)/papic/_papic-scan.tsx (check) | /papic, /papic/try | KEEP | Preview picker; check: D2 says 3+ choices = PickMenu. |
| Spotlight details | app/_components/marketing/_spotlights.tsx | /papic (+ doorway pages until forwarded) | KEEP | Stays for /papic; doorway uses leave with the forwards. |
| Add to your event layer | app/_components/marketing/add-to-event.tsx (via plan-buy-cta.tsx) | /pricing | REBUILD ON Sheet | Two hand-rolled aria-modals in one file. (`/pricing/plan` is removed, 6 Dec.) |
| Shop "All N photos" gallery | app/v/[slug]/_components/shop-hero-gallery.tsx | /v/[slug] | KEEP | Full-screen gallery; passes. |
| Shop "Setnayan Verified" seal screen | app/v/[slug]/_components/verified-award-button.tsx | /v/[slug] | KEEP | Signature screen; passes. |
| Shop Share toast | app/v/[slug]/_components/share-button.tsx | /v/[slug] | KEEP | Toast should rise from the bottom (motion #5). |
| Get directions sheet | app/_components/get-directions.tsx | /v/[slug], /[slug] | KEEP | Passes K3; two buttons share one handler (links DUPLICATE). |
| Service badge card ("Got it") | app/v/[slug]/_components/services-gallery.tsx (check) | /v/[slug] | KEEP | Fine. |
| Service "Add to quote" | app/v/[slug]/_components/shop-quote.tsx | /v/[slug] | KEEP | Inline change, not a layer. |
| Service "View details" sheet | app/v/[slug]/_components/service-details-sheet.tsx | /v/[slug] | REBUILD ON Sheet | Hand-rolled aria-modal full screen; use RiseScreen/Sheet. |
| Check-a-date layer over the shop | app/v/[slug]/_components/check-a-date-sheet.tsx | /[shop]?dates | REBUILD ON Sheet | Hand-rolled aria-modal; use RiseScreen (phone) / Sheet. |
| Check-a-date day sheet | app/v/[slug]/dates/_components/check-a-date-calendar.tsx | /[shop]?dates | KEEP | Shared Sheet; dims without blur, page scrolls: fix shared backdrop. |
| Inquire sheet | app/v/[slug]/_components/inquire-sheet.tsx | /v/[slug] | KEEP | Shared Sheet. |
| Not-yet-verified tag sheet | app/v/[slug]/_components/not-yet-verified-tag.tsx | /v/[slug] | KEEP | Shared Sheet. |
| Events-by-kind sheet | app/v/[slug]/_components/events-by-kind.tsx | /v/[slug] | KEEP | Shared Sheet. |
| Photos-by-service sheet | app/v/[slug]/_components/photos-by-service.tsx | /v/[slug] | KEEP | Shared Sheet. |
| Portfolio photo tiles sheet | app/v/[slug]/_components/portfolio-photo-tiles.tsx | /v/[slug] | KEEP | Shared Sheet. |
| Shop inspiration ⓘ | app/v/[slug]/_components/shop-inspiration-section.tsx | /v/[slug] | KEEP | InfoTip. |
| Guest review "How to get checked in" ⓘ | app/v/[slug]/guest-review/_components/guest-review-states.tsx | /v/[slug]/guest-review | KEEP | Inline; the page needs a way back, not the ⓘ. |
| Guest review form PickMenus | app/v/[slug]/guest-review/_components/guest-review-form.tsx | /v/[slug]/guest-review | KEEP | Shared PickMenu. |
| Open shop "full list (282)" | app/open-shop/_components (inline list) | /open-shop | KEEP | Inline list; count must come from data. |
| Sign-in "Use email" fold | app/_components/auth/use-email-fold.tsx | /login, /signup | KEEP | Opens inside the card; fine. |
| Sign-up page dialog | app/signup/page.tsx | /signup | REBUILD ON Sheet | Hand-rolled aria-modal (public.md code inventory). |
| Sign-up "You" details | app/signup/you/_components/you-card.tsx | /signup/you | KEEP | Native details. |
| Tour budget "Adjust" dialog | app/tour/budget/_components/tour-budget-planner.tsx | /tour/budget | DELETE | Goes with /tour forwarded to /sample. |
| Tour gallery "Their palette" | app/tour/gallery/_components/tour-palette-preview.tsx | /tour/gallery | DELETE | Goes with /tour forwarded to /sample. |
| Tour chat sample | app/tour/_components/tour-chat-thread.tsx | /tour/vendors | DELETE | Goes with /tour forwarded to /sample. |
| Discover filter drawer (side frame) | app/(shell)/explore/_components/filter-drawer.tsx (FilterDrawer, via sticky-marketplace-header.tsx) | / (Discover) | MERGE INTO Discover filters RiseScreen | Same form, second hand-rolled frame; "Apply filters" only closes. |
| Discover category sheet | app/_components/frontdoor/discover-category-sheet.tsx | / (Discover) | REBUILD ON Sheet | Hand-rolled aria-modal. |
| Discover filters RiseScreen | app/_components/frontdoor/discover-filter-sheet.tsx | / (Discover) | KEEP | The one full-screen frame for FilterDrawerForm (owner "fullscreen everything"). |
| Discover add-your-own sheet | app/_components/frontdoor/discover-add-own.tsx | / (Discover) | KEEP | Shared Sheet. |
| Discover PickMenus (six parts, supplier controls) | app/_components/frontdoor/discover-six-parts.tsx; discover-supplier-controls.tsx | / (Discover) | KEEP | Shared PickMenu. |
| Save supplier PickMenu | app/(shell)/explore/_components/save-vendor-button.tsx | / (Discover), /v/[slug] | KEEP | Shared PickMenu. |
| Discover / empty-shelf ⓘ | app/_components/frontdoor/front-door-discover.tsx; empty-shelf.tsx | / (Discover) | KEEP | InfoTips; hide empty demo doors (E4). |
| Group switcher sheet | app/samahan/chat/[threadId]/_components/group-switcher.tsx | /samahan/chat/[threadId] | KEEP | Shared Sheet. |
| Event Hub "Open your invitation" chooser (Scan · Upload · Lost QR) | app/[slug]/_components/door-choices.tsx; get-inside.tsx | /[slug] | KEEP | One "Scan my QR" button, others as links; target of E8. |
| Event Hub RSVP half sheet | app/[slug]/_components/rsvp-sheet.tsx | /[slug] | KEEP | Owner-approved canvas; hand-rolled aria-modal (check against Sheet). |
| Event Hub reply side panel (desktop) | app/[slug]/_components/reply-panel.tsx | /[slug] desktop | KEEP | Shared Sheet behind desk gate. |
| Event Hub new-ticket popup | app/[slug]/_components/ticket-popup.tsx | /[slug] keyed | KEEP | Hand-rolled aria-modal (check against Sheet); not reached. |
| Event Hub guest bar dialog | app/[slug]/_components/guest-hub-bar.tsx | /[slug] keyed | KEEP | Hand-rolled aria-modal (check); not reached. |
| Copy my link dialog | app/[slug]/_components/copy-my-link.tsx | /[slug], /[slug]/request | KEEP | Hand-rolled aria-modal (check); not reached. |
| Face / selfie screen | app/[slug]/_components/selfie-capture.tsx | /[slug] keyed | KEEP | Full-screen step flow; owner-tested 30 Sep. |
| Seat look sheet ("Your look") | app/[slug]/_components/seat-look-sheet.tsx | /[slug]/find-seat, /[slug]/venue | KEEP | Shared Sheet; drawn 3 Dec. |
| Find-seat door pass | app/[slug]/find-seat/_components/door-pass.tsx | /[slug]/find-seat | KEEP | Hand-rolled aria-modal (check against Sheet). |
| E-Gifts wish sheet ("Send for …") | app/[slug]/pabuya/_components/wish-list.tsx | /[slug], /[slug]/pabuya | KEEP | Passes K3; drop "Close", keep ✕ only. |
| E-Gifts "I sent it" record sheet | app/[slug]/pabuya/_components/gift-record-sheet.tsx | /[slug]/pabuya | KEEP | Shared Sheet. |
| Story open-up layer | app/[slug]/_components/editorial/open-up-layer.tsx | /[slug] post-event | KEEP | Full-screen scene; check: could be RiseScreen. |
| Story suppliers full sheet | app/[slug]/_components/story/story-suppliers.tsx | /[slug] post-event | KEEP | Hand-rolled aria-modal (check against Sheet). |
| Story clock / relive / find-in-this-day layers | app/[slug]/_components/story/story-clock.tsx; relive.tsx; find-in-this-day.tsx | /[slug] post-event | KEEP | Story scenes; not reached in audit (check). |
| Hub review-ask / who-made-the-day PickMenus | app/[slug]/_components/scan-review-ask.tsx; who-made-the-day.tsx | /[slug] | KEEP | Shared PickMenu. |
| Event Hub ⓘ notes (pass, seats, plus-ones, name fix, save) | app/[slug]/_components/held-pass-line.tsx; rsvp-seats.tsx; rsvp-plus-ones.tsx; rsvp-name-correction.tsx; save-to-account.tsx; scan-trail-notice.tsx; supplier-page-notice-line.tsx | /[slug] | KEEP | InfoTips. |
| Papic buy dialog | app/papic/_components/papic-buy-shell.tsx | /papic/guest, /papic/me/[token] | REBUILD ON Sheet | Hand-rolled aria-modal + PickMenu (public.md code inventory). |
| Papic My shots sheet | app/papic/guest/_components/my-shots-sheet.tsx | /papic/guest, /papic/seat/[token] | REBUILD ON Sheet | Hand-rolled aria-modal; camera already uses Sheet elsewhere. |
| Papic add-from-phone sheet | app/papic/guest/_components/add-from-phone-sheet.tsx | /papic/guest | KEEP | Shared Sheet. |
| Papic camera sheet + ⓘ | app/papic/guest/_components/papic-guest-capture.tsx | /papic/guest, /papic/seat/[token] | KEEP | Shared Sheet; ⓘ targets need 44 px. |
| Papic upload chip ⓘ | app/papic/_components/upload-chip.tsx | /papic/guest | KEEP | InfoTips. |
| Papic Challenges PickMenu | app/papic/guest/_components/papic-challenge-panel.tsx | /papic/seat/[token] | KEEP | Shared PickMenu; rows layout P1. |
| Kwento decorator PickMenus | app/papic/decorate/_components/kwento-decorator.tsx | /papic/decorate | KEEP | Shared PickMenu. |
| Papic guest first-visit spotlight | app/_components/guest-spotlight.tsx | /papic/guest, /papic/me/[token] | KEEP | Not covered by E2; check it does not cover the camera. |
| "Everyone's photos" risen screen | app/papic/@rise/(.)pool/layout.tsx (RiseRoute) | /papic/me/[token] → /papic/pool | KEEP | Same page body risen; approved drawing § 06. |
| "Decorate a photo" risen screen | app/papic/@rise/(.)decorate/layout.tsx (RiseRoute) | /papic/me/[token] → /papic/decorate | KEEP | Same page body risen; approved drawing § 05. |
| Pay panel dialog | app/pay/[reference]/_components/pay-panel.tsx | /pay/[reference] | KEEP | Hand-rolled aria-modal (check); not reached signed-out. |
| Join flow ⓘ | app/join/[eventId]/_components/join-flow.tsx | /join/[eventId], /[slug]/invite | KEEP | InfoTip. |
| Crew screens ⓘ | app/join/crew/[token]/_components/crew-screens.tsx | /join/crew/[token] | KEEP | InfoTip. |

### A.app/host (+ team) (50 rows)

| Pop-up | Component | Opened from | Verdict | Reason |
|---|---|---|---|---|
| PickMenu list (section switcher "Today · Budget ▾", filters, form choices) | app/dashboard/[eventId]/website/editor/_components/pick-menu.tsx + app/_components/link-pick-menu.tsx | ~40 pages: every sub-page pinned row, budget, memories, live, guests/new, moderation, billing, create-event | KEEP | One component; add shared backdrop once (X1); move out of website/editor folder |
| InfoTip ⓘ (About Target, About Paid, About Your main palette, Where are you?) | app/_components/info-tip.tsx | budget, mood-board, venue-check, many | KEEP | One component; route through shared backdrop, tap-out close (X1) |
| Menu ⚙ settings rise (My Home / Guests / Schedule / Suppliers / People / Event settings / Prints) | app/_components/menu-settings-button.tsx → app/_components/rise/rise-screen.tsx | /dashboard, every event menu, apple-pro/more/progress/refer/pakanta/patiktok (forwarded to Today) | KEEP | One house ⚙; fix Esc in RiseScreen once (31 rises fail) |
| Event Hub settings (Maker ⚙) | app/dashboard/[eventId]/launch/_components/hub-settings.tsx (MenuSettingsButton menu="hub") | launch, website/*, find-date, site-editor/* | KEEP | Same house ⚙; its desktop frame lacks dim/Esc/tap-out — fix in MenuSettingsButton |
| Papic / All Papic settings | app/dashboard/[eventId]/_components/papic-home-card.tsx (RiseScreen) | memories | KEEP | Esc fix in RiseScreen; 41 buttons — trim rows |
| Event card options ("Options for Ana & Miguel") | app/dashboard/(launcher)/_components/event-card-menu.tsx | /dashboard | KEEP | Passes K3 on My Home |
| Show and sort (My Home) | app/_components/show-sort-sheet.tsx | /dashboard | KEEP | Passes K3 |
| Top bar Menu ☰ drawer | app/_components/frontdoor/front-door-shell.tsx (fd-drawer) | every page | KEEP | Add scroll lock; 18 buttons in one layer |
| Bell · Notifications | app/_components/unread-bell-badge.tsx (hand-rolled aria-modal) | every page | REBUILD ON Sheet | Opens empty under "40 unread" (P1); 300 ms ease; loop |
| Account switcher | app/_components/account-switcher/account-switcher.tsx (hand-rolled aria-modal ×2) | every page | REBUILD ON Sheet | Own scrim, hex gradient, 0.3s ease, no reduced-motion rule (team.md) |
| Maker View / Share / Pages / Tools sheets | app/dashboard/[eventId]/launch/_components/maker-shell.tsx + toolbar | launch, website/editor, find-date, site-editor/* | KEEP | Mostly pass; Tools/View tap-out fails on some routes — fix once |
| Maker Background / Page colour / Add a second colour | app/dashboard/[eventId]/launch/_components (Sheet) | launch, website | KEEP | Pass K3 |
| Theme preview overlay | app/dashboard/[eventId]/launch/_components/theme-preview-overlay.tsx (aria-modal) | launch | REBUILD ON Sheet | Hand-rolled aria-modal (X6) |
| Stages/What guests see + prints settings + maker tour layers | launch/_components/stages-studio-parts.tsx, studio-prints-settings.tsx, maker-tour.tsx, print-guest-sheet.tsx, studio-prints-carousel.tsx | launch, prints | REBUILD ON Sheet | Hand-rolled aria-modal (X6); some already mount Sheet beside it |
| Prints size picker ("The Invitation size") | app/dashboard/[eventId]/launch/_components (Sheet) | prints | KEEP | Pass K3 |
| City or area picker | app/dashboard/[eventId]/launch/_components/details-city-pick.tsx | details (Event settings) | KEEP | Fix tap-out; 32 buttons — make it a searchable PickMenu |
| Guest card peek (?inspect) + guest popups | app/dashboard/[eventId]/guests/_components/guest-popup.tsx + overlay-primitives.tsx | guests, guest ticket | REBUILD ON Sheet | Hand-rolled aria-modal; opens full-screen not Side peek (couple deeper states) |
| Guest ticket ("View … ticket") | guests/_components (guest card) | guests/[guestId] | KEEP | Pass K3 |
| Help for Guests ⓘ sheet | guests page help (Help sheet) | guests, hosts | KEEP | Fix max-height/margin animation (transform/opacity only) |
| Quick-add guest sheet | app/dashboard/[eventId]/guests/_components/quick-add-sheet.tsx | guests | KEEP | Becomes the ONE add-guest form (absorbs /guests/new) |
| Add sponsor / cord / veil / coin sponsor | app/dashboard/[eventId]/sponsors/_components/add-sponsor-modal.tsx | sponsors | KEEP | One component, four titles; passes K3 |
| Schedule: Add a moment (AddMomentSheet) + NewMomentSheet | schedule/_components/day-sheets.tsx · schedule/_components/moment-sheets.tsx | schedule | MERGE INTO NewMomentSheet | Two add-moment sheets for one job (team.md #5) |
| Schedule: moment inspector + MomentSheet | schedule/_components/moment-inspector.tsx · schedule/_components/moment-sheets.tsx | schedule | MERGE INTO MomentSheet | Two moment editors; release in two places (team.md #5) |
| Schedule: Add a chapter / Add a step / Schedule settings | schedule/_components/chapters-host.tsx, schedule-sheet.tsx, prep-item-controls.tsx | schedule, checklist | KEEP | Pass K3; keep one add per kind |
| Emcee script dialog | app/dashboard/[eventId]/schedule/_components/emcee-script-button.tsx | schedule | REBUILD ON Sheet | Hand-rolled dialog, two filled buttons (team.md) |
| Coordinator broadcast card vs Announce sheet | app/dashboard/[eventId]/_components/day-of-mode/coordinator-broadcast-card.tsx · schedule/_components/announce-button.tsx | today day-of, schedule | MERGE INTO Announce sheet | Two composers for sendCoordinatorBroadcast (team.md) |
| Schedule "View as" list | PickMenu (schedule/_components/day-ui.tsx re-export) | schedule | KEEP | PickMenu backdrop fix (X1); word the trigger |
| Check-in Desk part list | PickMenu | guests/checkin | KEEP | PickMenu backdrop fix (X1) |
| Who runs the desk | app/_components/side-panel.tsx via guests/checkin/_components/desk-parts.tsx | guests/checkin | REBUILD ON Sheet | SidePanel 85% wide; house surface opens at half (team.md) |
| Chat: Your groups / group switcher | app/samahan/chat/[threadId]/_components/group-switcher.tsx (Sheet) | messages, samahan chat | KEEP | Sheet ok; set page inert (K3.2) |
| Messages: New message | app/dashboard/[eventId]/messages/_components/chat-inbox.tsx | messages | KEEP | Pass K3 |
| Invite delegate ConsentModal | app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/consent-gated-invite-form.tsx | workspace | KEEP | On Sheet; drop nested alertdialog role |
| Suppliers: Date / Place / All categories / Add a supplier yourself | vendors/_components (Sheet) + app/_components/date-sheet.tsx | vendors | KEEP | Pass K3; date-sheet is hand-rolled — migrate when touched |
| Category search overlay | app/dashboard/[eventId]/vendors/_components/category-search-overlay.tsx | vendors | REBUILD ON Sheet | Hand-rolled aria-modal (X6) |
| Inline checkout drawer / direct pay | app/dashboard/[eventId]/_components/inline-checkout-drawer.tsx · vendor-direct-pay.tsx | event services, budget | REBUILD ON Sheet | Hand-rolled aria-modal (X6); not opened (paid) |
| Budget: More share and files / booked supplier row | budget/_components (Sheet) | budget | KEEP | Pass K3; demote "Chat" to neutral |
| Hosted channel ("Add hosted channel") | app/dashboard/[eventId]/studio/live-studio-control/page.tsx | live-studio-control, studio/panood | KEEP | Fix Esc; price must read catalog |
| Live Watch setup sheet | app/panood/control/[eventId]/_components/setup-sheet.tsx | /panood/control | REBUILD ON Sheet | Hand-rolled aria-modal (X6) |
| Seat plan layers (Seats, 0 tables, Editing, Show or open the people) | seating/_components (seat-floor-zoom.tsx etc.) | guests?gview=seats, plan3d, seating/lab | REBUILD ON Sheet | No dim/blur/inert/Esc; same layers on 4 alias routes |
| Mood board pickers (Upload, colour change ×5, Add a photo, Search ideas) | studio/mood-board/_components/mood-board-studio.tsx + colour-picker-sheet.tsx | studio/mood-board | KEEP | Pass K3; colour-picker-sheet hand-rolled — migrate when touched |
| Memories sheets (Magazine, Recap, Flash, Thank-You) | memories/page.tsx sheet seats (RecapCard, life-flash-card, ServiceParts) | memories | KEEP | One sheet pattern, pass K3 |
| Library photo viewer ("Photo from Ana & Miguel") | app/_components/alaala/lens-body.tsx | /dashboard?seg=memories | REBUILD ON Sheet | No dim/inert, tap-out fails |
| Add a loved one | app/dashboard/(account)/people/_components/add-alaga-button.tsx | /dashboard?seg=people | KEEP | Set inert + scroll lock |
| Logo actions ⋯ | monogram (Maker logo) actions menu | monogram | KEEP | Pass K3 |
| Native window.confirm() deletes | monogram/upload-mark.tsx, pabuya/_components/pabuya-manager.tsx, studio/mood-board/_components/template-gallery.tsx, seating/walkthrough/_components/walkthrough-manager.tsx ×2 | monogram, pabuya, mood-board, walkthrough | REBUILD ON Sheet | Use app/_components/confirm-dialog.tsx or Undo toast (X5) |
| Create event: Can't find yours? | app/dashboard/(account)/create-event/_components/event-type-picker.tsx | create-event | KEEP | Pass K3 |
| Hub history / Apply Pro sheets | website/_components/hub-history-sheet.tsx · apply-pro-sheet.tsx | launch | REBUILD ON Sheet | Hand-rolled aria-modal (X6) |
| Love Story moment sheets | website/our-story/_components/moment-sheet.tsx · moment-sheet-studio.tsx | our-story, launch | KEEP | Hand-rolled aria-modal ×2; check if the studio copy can reuse moment-sheet |
| Samahan collage / Life-Flash player | (account)/samahan/[communityId]/_components/group-collage.tsx · (account)/life-flash/_components/flash.tsx | samahan group, life-flash | KEEP | Full-screen players; migrate to RiseScreen when touched |
| Discover category list (281 buttons) | front door Discover category sheet | /dashboard/search → /?discover=1 | KEEP | Out of host area; make it searchable |

### A.supplier (62 rows)

| Pop-up | Component | Opened from | Verdict | Reason |
|---|---|---|---|---|
| Service details sheet | app/v/[slug]/_components/service-details-sheet.tsx | /v/[slug] (/{shop}) View details | REBUILD ON Sheet | Hand aria-modal; measured live: page behind scrolls, not inert (P1). |
| Check a date sheet | app/v/[slug]/_components/check-a-date-sheet.tsx | /v/[slug], /v/[slug]/dates | REBUILD ON Sheet | Hand aria-modal on duration-500; check-a-date-calendar already uses Sheet. |
| Report this page | app/_components/report-page-button.tsx | /v/[slug] and other public pages | REBUILD ON Sheet | Hand aria-modal (shared with /u and articles: fix once). |
| Lock a package | app/_components/vendor-packages/lock-modal.tsx | /v/[slug] | REBUILD ON Sheet | Hand aria-modal on the couple-facing shop page. |
| Sign in here panel | app/_components/auth/sign-in-here-panel.tsx | /v/[slug], home overlays | REBUILD ON Sheet | Hand aria-modal; shared, fix once. |
| Offer editor | app/vendor-dashboard/offers/_components/offer-editor.tsx | Shop › Offer maker row tap (inside offer-maker RiseScreen) | REBUILD ON Sheet | Hand aria-modal nested inside the RiseScreen maker. |
| Portfolio slideshow | app/vendor-dashboard/collections/_components/portfolio-show.tsx | /vendor-dashboard/collections | REBUILD ON Sheet | Hand aria-modal; full screen belongs on RiseScreen. |
| Guest review QR | app/vendor-dashboard/on-the-day/_components/guest-review-qr.tsx | /vendor-dashboard/on-the-day | REBUILD ON Sheet | Hand aria-modal; K3 not guaranteed. |
| Card maker layer | app/vendor-dashboard/services/_components/canvas-maker.tsx | /services/new, /services/new/[category], /services/[serviceId] | REBUILD ON Sheet | Hand aria-modal inside the maker; use RiseScreen/Sheet. |
| Photo frame step | app/_components/frame-step.tsx | /open-shop/logo, /shop, /services/new/[category], /clients/[eventId] | REBUILD ON Sheet | Hand aria-modal shared by every upload: fix once. |
| Notices | app/_components/notices/notices.tsx | /vendor-dashboard layout, /settings, chat thread | REBUILD ON Sheet | Hand aria-modal shown over Today; shared. |
| Gift moment | app/_components/gift-moment/gift-moment.tsx | /vendor-dashboard (Today) | REBUILD ON Sheet | Hand aria-modal; full-screen moment may want RiseScreen (check). |
| Colour picker | app/dashboard/[eventId]/studio/mood-board/_components/colour-picker-sheet.tsx | /vendor-dashboard/website, /clients/[eventId]/mood-board | REBUILD ON Sheet | Named 'sheet' but hand aria-modal; couple-side file, fix once. |
| Guest popup | app/dashboard/[eventId]/guests/_components/guest-popup.tsx | /customers, /services (via show-sort-sheet) | REBUILD ON Sheet | Hand aria-modal shell; many couple screens share it. |
| Date calendar | app/_components/calendar.tsx | /customers calendar, form-row-date, date-sheet | REBUILD ON Sheet | Hand aria-modal; date-sheet already exists as the Sheet path. |
| Decision panel | app/_components/chat/decision-panel.tsx | /messages/[threadId] decision pin | REBUILD ON Sheet | Hand aria-modal in chat. |
| Picked client shell inner layer | app/_components/picked/picked-shell.tsx | /clients/[eventId], couple workspace | REBUILD ON Sheet | RiseScreen plus a hand aria-modal layer (check which). |
| Chat ⋮ About this chat | app/_components/chat-thread-menu.tsx | /messages/[threadId] head | REBUILD ON Sheet | No backdrop, ignores outside tap (P1, measured). |
| Quote maker | app/_components/proposal-maker.tsx | /messages/[threadId] Send a quote | REBUILD ON Sheet | Crammed under the thread at 375; open as RiseScreen (P1). |
| ⓘ bubbles | app/_components/info-tip.tsx (+ local ⓘ) | Area-wide: Today, Money, QR, team, booking-fees, tools | REBUILD ON Sheet | 16 px target, no backdrop, no Got it; cut captions they repeat. |
| PickMenu lists (▾) | app/dashboard/[eventId]/website/editor/_components/pick-menu.tsx | Area-wide: Clients·Events, Month, Schedule, Next in, Shop, Billing All | KEEP | The one choice piece; fix scrim, inert, scroll lock once. |
| Show and sort sheet | app/_components/show-sort-sheet.tsx | /customers, /services, tool pages | KEEP | Shared Sheet; drop nine grey captions. |
| Confirm dialog | app/_components/confirm-dialog.tsx | /profile, /partnerships, moodboard-library | KEEP | The one confirm for the irreversible. |
| Badge / Verified / seal / rules / congrats | app/_components/award/{badge-fullscreen,verified-fullscreen,seal-plaque,card-badge-rules,card-badge-congrats}.tsx | /shop/badges, /shop/store, /v/[slug], Today | KEEP | Native <dialog>; K3 not measured (check). |
| Lock explainer 🔒 | app/_components/lock/locked-feature.tsx | Every gated feature | KEEP | Shared RiseScreen lock; follows Problem→Solution→price. |
| ⚙ settings sheet | app/_components/menu-settings-button.tsx | /customers, /collections, /services, /website, /shop/promote | KEEP | Shared Sheet/RiseScreen; client settings drew empty in lab (check). |
| Shop door screen | app/vendor-dashboard/_components/shop-door-screen.tsx | /open-shop*, /shop, /shop/store*, /shop/badges | KEEP | Shared Sheet/RiseScreen. |
| Plan sheet (sign-up) | app/open-shop/_components/plan-sheet.tsx | /open-shop Continue | KEEP | Different job from Plan › Change plan; same filename only. |
| Plan sheet (change plan) | app/vendor-dashboard/subscription/_components/plan-sheet.tsx | /subscription, Shop ⚙ Plan | KEEP | Shipped plan picker on Sheet. |
| Limits sheet | app/vendor-dashboard/subscription/_components/limits-sheet.tsx | /subscription | KEEP | RiseScreen; no defect found. |
| Badge upgrades | app/vendor-dashboard/subscription/_components/badge-upgrades-section.tsx | /subscription, /shop/promote, /website, /collections/albums | KEEP | Shared Sheet. |
| Claim door | app/open-shop/_components/claim-door.tsx | /open-shop | KEEP | Sheet; 'Not my business' handler can be empty (links BROKEN). |
| NFC write | app/_components/nfc-write-button.tsx | /open-shop/invite | KEEP | Shared Sheet. |
| Help sheet | app/vendor-dashboard/settings/_components/help-sheet.tsx | /settings (and /help stub ?help=1) | KEEP | Sheet; opens in place. |
| Helpers / invite helper | app/vendor-dashboard/team/_components/helpers-controls.tsx | /vendor-dashboard/team | KEEP | Sheet; layer title 'Helpers' vs page 'Team': one name. |
| Crew panel | app/vendor-dashboard/on-the-day/_components/crew-panel.tsx | /on-the-day | KEEP | Sheet. |
| Announce | app/dashboard/[eventId]/schedule/_components/announce-button.tsx | /on-the-day/live/[eventId] | KEEP | Shared Sheet. |
| Copy event to Drive | app/vendor-dashboard/_components/copy-event-to-drive.tsx | /on-the-day/live/[eventId]/papic | KEEP | Sheet. |
| Clients month / dates sheets / add outside client | app/vendor-dashboard/customers/_components/{clients-month-sheet,dates-sheets,outside-client-add}.tsx | /customers | KEEP | Sheets pass in shots (block, waitlist, capacity, log payment). |
| Supplier open row | app/vendor-dashboard/_components/supplier-open-row.tsx | /customers | KEEP | RiseScreen. |
| Tool add sheet | app/vendor-dashboard/_components/tool-add-sheet.tsx | /activities, /moodboard-library | KEEP | Shared Sheet. |
| Add rule | app/vendor-dashboard/clients/[eventId]/production-sheet/add-rule-sheet.tsx | /clients/[eventId]/production-sheet | KEEP | Sheet. |
| Cocktail editor | app/vendor-dashboard/clients/[eventId]/cocktail/cocktail-editor.tsx | /clients/[eventId]/cocktail | KEEP | Sheet. |
| Thread tools tray | app/vendor-dashboard/messages/[threadId]/_components/thread-tools-sheet.tsx | /messages/[threadId] ＋ | KEEP | Sheet; slow lab compile only. |
| Chat inbox sheet | app/dashboard/[eventId]/messages/_components/chat-inbox.tsx | /vendor-dashboard/messages | KEEP | Shared Sheet. |
| Collections layers | app/vendor-dashboard/collections/_components/{collections-list,portfolio-sections,portfolio-groups,portfolio-select}.tsx | /collections | KEEP | On Sheet/RiseScreen; From events passes K3. |
| Portfolio upload | app/vendor-dashboard/_components/portfolio-upload.tsx | /collections, /shop, /open-shop/logo | KEEP | Sheet; drop the second 'Add photos' pill. |
| Card share / card item / photo gallery / copy to branch | app/vendor-dashboard/services/_components/{service-card-share-sheet,service-card-item,card-photo-gallery,copy-to-branch}.tsx | /services, /services/[serviceId], /services/new* | KEEP | Sheets; share sheet passes. |
| Bundle card / bundle maker | app/vendor-dashboard/shop/_components/shop-bundle-card.tsx; app/vendor-dashboard/packages/_components/package-editor.tsx | /services, /packages/[packageId] | KEEP | Sheet and RiseScreen; main button green not accent. |
| Offer maker | app/vendor-dashboard/offers/_components/offer-maker.tsx | /shop ?maker=offers | KEEP | RiseScreen; its editor needs the rebuild above. |
| Shop templates / card forms | app/vendor-dashboard/shop/_components/shop-templates.tsx; app/vendor-dashboard/forms/_components/forms-page-body.tsx | /shop ?maker=forms\|templates | KEEP | Sheets. |
| Store item sheet | app/vendor-dashboard/shop/store/_components/store-client.tsx | /shop, /shop/store*, /shop/badges, /shop/business | KEEP | Sheet; own toast giftToastIn → shared toast. |
| Promote rows / prints / gifts | app/vendor-dashboard/shop/promote/_components/{promote-rows,shop-prints-section,shop-gifts-section,gift-store}.tsx | /shop/promote, /invite, /shop/qrs/[code], chat | KEEP | Sheet/RiseScreen; gift sheets appear in 3 places (check duplicate). |
| QR code list / own client gift | app/vendor-dashboard/invite/_components/{qr-code-list,own-client-gift}.tsx | /invite, /shop/qrs/[code] | KEEP | Sheet/RiseScreen. |
| Spaces sheets | app/vendor-dashboard/spaces/_components/{space-sheet,read-plan-sheet,plan-review}.tsx | /spaces, /services/[serviceId] | KEEP | Sheets; read-plan says 'saved' before upload ends (P1 fix). |
| Preferred supplier | app/vendor-dashboard/partnerships/_components/preferred-supplier-card.tsx | /partnerships | KEEP | Sheet. |
| Recommend panel | app/vendor-dashboard/recommendations/_panel.tsx | /recommendations | KEEP | Sheet. |
| Stylist library editor | app/vendor-dashboard/moodboard-library/_components/stylist-library-editor.tsx | /moodboard-library | KEEP | Sheet; upload sheet carries three paragraphs (trim). |
| Creators tools | app/vendor-dashboard/creators/_components/creators-tools.tsx | /creators | KEEP | Sheet; filter hidden behind the sort icon (move). |
| Shop page sheets | app/v/[slug]/_components/{inquire-sheet,events-by-kind,photos-by-service,not-yet-verified-tag,portfolio-photo-tiles}.tsx; app/_components/get-directions.tsx | /v/[slug], /v/[slug]/cached | KEEP | Sheets; not-verified copy names the booking fee (remove sentence). |
| Check a date calendar | app/v/[slug]/dates/_components/check-a-date-calendar.tsx | /v/[slug]/dates | KEEP | Already on Sheet. |
| Menu drawer ☰ | app/_components/frontdoor (shell drawer) | Every supplier page | KEEP | Point legacy easing tokens at Settle once. |

### A.admin (64 rows)

| Pop-up | Component | Opened from | Verdict | Reason |
|---|---|---|---|---|
| Confirm dialog (ConfirmForm / useConfirm) — the one confirm | app/_components/confirm-dialog.tsx (+confirm-form.tsx, avatar-confirm.tsx) | 62 ConfirmForm uses in 26 admin files + 6 useConfirm files | REBUILD ON Sheet/ConfirmSheet | Own scrim, no motion, no reason/typed-word slot; fix once, ~40 callers inherit. |
| Browser confirm() ×8 | website-media/media-table.tsx · search-memory/search-memory-table.tsx · studio/_surfaces/songs-danger-controls.tsx (×2) · categories/_components/onboarding-editor.tsx · hub-music/hub-music-manager.tsx · spotlight-awards/_components/spotlight-actions.tsx · events/[eventId]/_components/supplier-scans-admin.tsx | row Delete/Remove/Merge/Reset buttons | REBUILD ON Sheet/ConfirmSheet | Browser dialog banned; use useConfirm sheet naming the thing. |
| Account actions ▾ (owner E10, new home for dangers) | accounts/_components/person-more.tsx PersonActions (reuse on record pages) | Person page Flags fold · Supplier page · Event page · Verify card · ID docs row | MERGE INTO Account actions ▾ → ConfirmSheet | Owner E10: Blacklist, Delete, Suspend, Archive, Demote, force-delete under one ▾. |
| Erase / Blacklist confirms | users/[userId] Flags fold + accounts users-surface (deleteUser, blacklistUser) | Person page, People list ⋯ | MERGE INTO Account actions ▾ → ConfirmSheet | Irreversible; needs reason ▾ + typed DELETE. |
| Hard-delete event confirm | accounts/_surfaces/events-surface.tsx (deleteEvent) | Delete in every Events list row | MERGE INTO Account actions ▾ → ConfirmSheet | Move off the list onto the Event page; typed event name. |
| Verify Archive / Pause, Reject… / Demote… <details> popovers | verify/page.tsx (rejectApplication, demoteVendor) | Verify card row | REBUILD ON Sheet/ConfirmSheet | Popovers without backdrop; Archive permanent beside Approve. |
| Delete ID document confirm | verification-docs/page.tsx (deleteVerificationDoc) | row beside Download | MERGE INTO Account actions ▾ → ConfirmSheet | Default 'Confirm action' title on a stranger's government ID. |
| Suspend / Unsuspend confirm | users/[userId]/_components/account-hold-section.tsx | Person page | MERGE INTO Account actions ▾ → ConfirmSheet | Good ✓/✗ lines; reason chips → PickMenu inside the sheet. |
| Generate temp password / Sign out everywhere / Revoke all sessions | users/[userId] Access fold; accounts users-surface (forceSignOutUser) | Person page, People ⋯ | KEEP | Security actions; shorten copy, neutral tone. |
| Person ⋯ sheet | accounts/_components/person-more.tsx PersonMore | People list row ⋯ | KEEP | Already Sheet with Danger group; move Remove from team under Danger. |
| Unblacklist / Revoke invite / Face tagging / Reopen guest list confirms | accounts _surfaces (BlacklistTable, revokeAdminVendorInvite, setEventFaceMode); events/[eventId] | People lists, Event page | KEEP | Fine as confirms; give each a real title. |
| Refresh marks confirm | accounts/_surfaces/photo-marks-button.tsx (useConfirm) | Shops list | KEEP | Good in-app confirm; cut body to two lines. |
| No-confirm money dangers (one tap) | payments BatchApproveBar · approvals 'Approve & execute' · disputes outcomes · force-majeure/[flagId] Apply ×6 · subscriptions Reject · payment-options Remove · settings/payment-methods Remove/Remove QR/Save account · offers End it now/Start · founder-seats Revoke · pricing free-window Delete · gifts Revoke/Issue comp/Take back | rows and Save buttons on those pages | REBUILD ON Sheet/ConfirmSheet | Money or power moves with no consequence; one sheet stating ₱ and who. |
| No-confirm destructive actions (one tap) | event-deletions 'Remove it for good' · team 'Take all away' · vendor-partnerships Take down/Reject · religion-panel 'Reset all' · connection-logs 'Archive all' · user-reports Block uploader · repost Confirm theft · integrity Confirm fraud/Hide · live-studio Disconnect · integrations Maya switch/Clear keys · colours Save · reveal Reset · std-video Reject · completions Force-complete · decision-form 'Not added' | rows on those pages | REBUILD ON Sheet/ConfirmSheet | Irreversible or for-everyone; route through the one confirm sheet. |
| Batch approve: Work 'Approve all N green' | queues/_components/green-batch.tsx GreenBatchAction | Work · All list | KEEP | The one batch-approve confirm; cut body to 3 short lines. |
| Batch approve: Payments 'Approve N selected' | payments/_components/batch-approve-controls.tsx BatchApproveBar | To approve desk | MERGE INTO Batch approve: Work 'Approve all N green' | Same job, no confirm; reuse the green-batch confirm (check: different actions). |
| Payment Approve confirm | payments desk.tsx ConfirmForm | Opened payment | KEEP | Shorten to one line; make one-click path consistent. |
| Payment Reject / Refund / Convert / Move / Maya reversal | payments desk.tsx RefundForm, ServiceRemedyForms, MayaReversalForm | Opened payment Folds | REBUILD ON Sheet/ConfirmSheet | Irreversible money; show ₱ + order, typed word. |
| Record and confirm payment | payments desk.tsx RecordPaymentCard | Payments search ?q= | REBUILD ON Sheet/ConfirmSheet | Confirms money at once; one-line confirm with ₱ and account. |
| Payout Mark paid confirm | payouts/page.tsx ConfirmForm | Opened payout | KEEP | Correct confirm. |
| Payout Hold / Release confirm | payouts/page.tsx ConfirmForm | Opened payout | DELETE | Reversible; required reason is enough (D3). |
| Discount code Disable / Enable confirm | studio/_surfaces/discount-codes-surface.tsx ConfirmForm | Offers · Discount codes rows | DELETE | Reversible; toast with Undo instead. |
| Correction Decline confirm | corrections/page.tsx ConfirmForm | Work · Profile corrections | DELETE | Reversible decline; keep Apply's confirm only. |
| Recommendation Add / Accept confirms | vendor-recommendations/_editor.tsx ConfirmForm | Ties · Recommendations | DELETE | Over-confirmed reversible adds; keep Remove's confirm. |
| Moodboard Retire confirm | moodboard-library/_components/library-editor.tsx handleRetire | Studio · Inspiration | DELETE | Reversible; Undo toast. Keep Delete's confirm + typed word. |
| Papic copy-job confirms | papic-storage/old-photos-button.tsx, backfill-tiles-button.tsx | Insights · Papic storage | DELETE | Idempotent non-destructive jobs; keep move-shots confirm. |
| Pricing Remove for good / Remove all N / Apply formula (inline two-step) | pricing/_components/catalog-editor.tsx CardFooter, RemoveAllBar; pricing-formula-card.tsx | Prices cards | REBUILD ON Sheet/ConfirmSheet | Inline confirms; irreversible bulk needs count + typed word. |
| Demo suppliers Create / Cleanup ALL inline confirm | demo-vendors/_components/demo-vendor-actions.tsx | People · Demo shops | REBUILD ON Sheet/ConfirmSheet | Create silently deletes all; Cleanup needs typed DELETE. |
| Disputes 'Apply this resolution?' in <details> | disputes/page.tsx | Work · Disputes table cell | REBUILD ON Sheet/ConfirmSheet | Trigger hidden in <details>; one Resolve → Sheet. |
| Account deletions approve confirms | account-deletions/page.tsx ConfirmForm | Work · Account deletions | MERGE INTO Account actions ▾ → ConfirmSheet | Irreversible erase; one Delete… with typed email. |
| Wipe + ban supplier dialog | fraud/_components/wipe-ban-dialog.tsx WipeBanDialog | Work · Fraud | REBUILD ON Sheet/ConfirmSheet | Hand-rolled aria-modal; keep its typed word. |
| Supplier item side panel | work/_components/supplier-inbox.tsx SupplierInbox | Work · All supplier rows | REBUILD ON Sheet/ConfirmSheet | Second floating primitive beside Sheet; use Sheet side. |
| Card take-down <details> | vendors/[vendorProfileId]/_components/service-cards-section.tsx CardReasonForm | Supplier page cards | REBUILD ON Sheet/ConfirmSheet | Disclosure with no backdrop; reason ▾ in a Sheet. |
| Makers gown preview | studio/_surfaces/makers-surface.tsx GownPreview | Studio · Makers | REBUILD ON Sheet/ConfirmSheet | Hand-rolled full-screen aria-modal; use RiseScreen. |
| Ugat map node detail panel | ugat/map/_components/ugat-console.tsx <aside class=ug-card> | Entity map nodes | REBUILD ON Sheet/ConfirmSheet | Hand panel, page behind not inert. |
| Problems fault detail | connection-logs/connection-logs-client.tsx | Insights · Problems rows | REBUILD ON Sheet/ConfirmSheet | Hand-rolled modal with own gold skin. |
| Command palette (⌘K) | _components/admin-command-palette.tsx + admin-destinations.ts | search box / thumb-row icon / ⌘K | REBUILD ON Sheet/ConfirmSheet | 1,128 hand-styled lines; ranks the OLD menu (ADMIN_NAV_GROUPS) first. |
| Desktop search box (always open) | _components/admin-search-box.tsx | top bar ≥lg | MERGE INTO Command palette (⌘K) | Search is an icon until tapped; one door to the palette. |
| Avatar sheet | AccountSwitcher here=admin + _components/avatar-screen.tsx | avatar | KEEP | Shared Sheet; one Help, drop Dark, flat card. |
| Focus 'From your BDO' card sheet | _components/focus-card-sheet.tsx | Focus received tile | KEEP | Shared Sheet; Next as ActionButton. |
| 'Do it tomorrow' undo toast | _components/focus-row.tsx → PeekToast | Focus rows | KEEP | Shared toast with Undo. |
| Queue drawer | queues/_components/queue-drawer.tsx + request-card-view.tsx | Work · All rows | KEEP | Drop the late stripe; say Late. |
| Reason picker sheet | queues/_components/card-decide.tsx CardDecide | Work request cards | KEEP | Sheet + radio list; assert one main. |
| Show & sort sheets | directory/_components/people-show-sort.tsx; payouts/payouts-show-sort.tsx (ShowSortSheet) | People landing; Payouts | KEEP | Canonical; payouts hrefs should target /admin/payments?view=payouts. |
| Close bookings sheet | booking-fees/bookings-open-form.tsx | To approve · Fees owed | KEEP | Model sheet; swap typed px to text-sn-*. |
| Fee row ⋯ PickMenu | booking-fees FeeRowMore | Fees owed rows | KEEP | Canonical PickMenu. |
| Ledger row sheet | money transactions-ledger LedgerPhoneRow | Records rows (phone) | KEEP | Fine; token colour only. |
| Categories map drawer + in-place delete confirm | categories/_components/four-level-map.tsx <Sheet wide full>; in-place.tsx useConfirm | Services map / list | KEEP | Canonical Sheet + house confirm; typed word only when it holds services. |
| Hub music upload / edit sheets | hub-music/hub-music-manager.tsx <Sheet> | Studio · Hub music | KEEP | Canonical Sheet; ActionButton footer. |
| Social queue Move / Edit sheets | studio/_surfaces/social-queue-one-post.tsx | Studio · Social queue | KEEP | Canonical Sheet; drop animate-pulse. |
| Facebook create ad / ad group | studio/_surfaces/facebook-ads-create.tsx, facebook-ads-group.tsx | Studio · Facebook ads | KEEP | Drawn as a page; PillSelector toggles, one main. |
| Fabric type sheet | studio/_surfaces/gown-fabric-types-surface.tsx TypeSheet | Studio · Fabric types | KEEP | Modern; mark Save main. |
| Clear folder typed-count confirm | website-media/clear-folder-button.tsx | Studio · Website media | KEEP | Good pattern; re-skin with tokens. |
| Force-majeure MiniTour coach-mark | force-majeure/page.tsx MiniTour | Work · Force majeure | KEEP | check: explainer pop-up; owner rule is no explainers. |
| 'What this page does' InfoTips (~10 pages) | InfoTip on queue views, pricing, booking-fees, background-videos, songs… | ⓘ on page heads | KEEP | Trim each to ≤12 words or remove. |
| Secrets reveal / rotate pop-ups | secrets/_components/* | Business · Secrets | KEEP | check: not audited (read denied). |
| Studio in-page rail (13 items) | studio/page.tsx RAIL | Studio page | DELETE | Second picker; disagrees with What ▾ (add Fabric types, Makers first). |
| Ugat 4-tab strip + Entity map button | ugat/page.tsx TAB_STRIP | How the app finds things | DELETE | Duplicates the pinned What ▾ (no tab strip, F-A-17). |
| Payments in-page 3-pill row | payments/_components/desk.tsx | To approve desk | DELETE | Same choice as the pinned What ▾ (seen in lab). |
| People filter chips (6) | accounts/_surfaces/users-surface.tsx PeopleFilterChips | Look up · People | MERGE INTO Show & sort sheets | 3+ choices = one dropdown; Show sheet already exists. |
| People Show: To verify / Documents / Needs my decision | directory/_components/people-show.tsx PEOPLE_SHOW | People landing Show sheet | DELETE | Re-mounts Papers and Work·Approvals; they have their own homes. |
| Pinned row Page · View ▾ / phone bar / thumb row | _components/admin-tab-rows.tsx, admin-bottom-nav.tsx | every admin page | KEEP | The one picker; the single navigation. |
| Top bar: Focus/Full toggle, urgency pills, env badge, bell | layout.tsx AdminModeToggle + pills | every admin page | MERGE INTO Pinned row Page · View ▾ / phone bar / thumb row | Redesign: one Work badge; toggle into Work's dropdown. |
| Integrations AI paywall form | integrations/page.tsx setAiPaywall form | Business · Integrations | DELETE | Second writer of a switch Switches owns behind ConfirmPick. |

### A.motion · the same pop-ups grouped by component file, with what K3 piece is missing (76 files)

| Component file | Rows | Areas | Missing | Hand-built | Verdict |
|---|---|---|---|---|---|
| app/dashboard/[eventId]/website/editor/_components/pick-menu.tsx | 268 | couple 133, supplier 48, shared 36, admin 26, coordinator/team 14, public 6, guest 5 | dim (off by default) / blur / scroll lock / inert | no (shared primitive; PickScrim) | KEEP (fix once in component) |
| app/_components/link-pick-menu.tsx | 14 | admin 9, supplier 2, public 1, couple 1, shared 1 | dim / blur / scroll lock / inert | no (shared primitive; PickScrim) | KEEP (inherits PickMenu fix) |
| app/(shell)/explore/_components/filter-drawer.tsx | 1 | public | enter-exit motion | yes (own aria-modal) | MERGE INTO DiscoverFilterSheet (app/_components/frontdoor/discover-filter-sheet.tsx) |
| app/(shell)/explore/_components/taxonomy-search.tsx | 1 | public | dim / blur / inert | yes (own role=menu/listbox popover) | KEEP (opinion: autocomplete under an input) |
| app/[slug]/_components/editorial/open-up-layer.tsx | 1 | guest | blur | yes (own aria-modal) | KEEP (fix: blur) |
| app/[slug]/_components/guest-hub-bar.tsx | 1 | guest | dark-safe | yes (own aria-modal) | KEEP (fix: dark-safe) |
| app/[slug]/_components/rsvp-name-correction.tsx | 1 | guest | dim / blur / enter-exit motion | yes (native <dialog>) | REBUILD ON Sheet |
| app/[slug]/_components/sample-viewer-inert.tsx | 1 | guest | dim / blur / inert | n/a | KEEP (false positive) |
| app/[slug]/_components/save-the-date-film.tsx | 1 | guest | dim / scroll lock / inert / outside-tap / Esc / dark-safe | yes (own scrim) | KEEP (out of scope) |
| app/[slug]/_components/selfie-capture.tsx | 1 | guest | blur | yes (own aria-modal) | KEEP (fix: blur) |
| app/[slug]/_components/story/relive.tsx | 1 | guest | blur / dark-safe | yes (own aria-modal) | KEEP (fix: blur, dark-safe) |
| app/[slug]/_components/story/story-clock.tsx | 1 | guest | enter-exit motion | yes (own aria-modal) | KEEP (fix: motion) |
| app/[slug]/_components/story/story-suppliers.tsx | 1 | guest | blur / enter-exit motion / dark-safe | yes (own aria-modal) | REBUILD ON Sheet |
| app/[slug]/_components/ticket-popup.tsx | 1 | guest | enter-exit motion | yes (own aria-modal) | REBUILD ON Sheet |
| app/[slug]/find-seat/_components/door-pass.tsx | 1 | guest | blur / enter-exit motion / dark-safe | yes (own aria-modal) | REBUILD ON Sheet (RiseScreen) |
| app/_components/award/badge-fullscreen.tsx | 1 | shared | dim / outside-tap / dark-safe | yes (native <dialog>) | KEEP (Celebrate; standards conflict §6.3) |
| app/_components/award/card-badge-congrats.tsx | 1 | shared | dark-safe | yes (native <dialog>) | KEEP (Celebrate; conflict §6.3) |
| app/_components/award/card-badge-rules.tsx | 1 | shared | dark-safe | yes (native <dialog>) | KEEP (Celebrate; conflict §6.3) |
| app/_components/award/seal-plaque.tsx | 1 | shared | dim / dark-safe | yes (native <dialog>) | KEEP (Celebrate; conflict §6.3) |
| app/_components/award/story-video-impl.tsx | 1 | shared | dim / dark-safe | yes (native <dialog>) | KEEP (Celebrate; conflict §6.3) |
| app/_components/award/verified-fullscreen.tsx | 1 | shared | dim / dark-safe | yes (native <dialog>) | KEEP (Celebrate; conflict §6.3) |
| app/_components/cake-maker/cake-designer.tsx | 1 | shared | blur / dark-safe | yes (own aria-modal) | REBUILD ON Sheet (RiseScreen) |
| app/_components/calendar.tsx | 1 | shared | dark-safe | yes (own aria-modal) | MERGE INTO DateSheet (app/_components/date-sheet.tsx) |
| app/_components/chat-send-form.tsx | 1 | shared | dim / blur / scroll lock / outside-tap | yes (own aria-modal) | REBUILD ON Sheet |
| app/_components/chat-thread-menu.tsx | 1 | shared | dim / blur / inert | yes (own role=menu/listbox popover) | MERGE INTO PickMenu |
| app/_components/chat/chat-blocker.tsx | 1 | shared | blur / outside-tap | yes (own aria-modal) | REBUILD ON Sheet |
| app/_components/chat/decision-panel.tsx | 1 | shared | blur | yes (own aria-modal) | REBUILD ON Sheet |
| app/_components/chat/slash-list.tsx | 1 | shared | dim / blur / inert | yes (own role=menu/listbox popover) | KEEP (opinion: composer autocomplete) |
| app/_components/frame-step.tsx | 1 | shared | blur / outside-tap | yes (own aria-modal) | REBUILD ON Sheet (RiseScreen) |
| app/_components/frontdoor/discover-category-sheet.tsx | 1 | shared | enter-exit motion | yes (own aria-modal) | REBUILD ON Sheet |
| app/_components/frontdoor/front-door.css | 1 | public | scroll lock / drawer speed (Quick 200, should be Stack Move 320) | yes (own drawer; shared .sn-popup-dark scrim) | KEEP (fix) |
| app/_components/gallery/gallery-lightbox.tsx | 1 | shared | dark-safe | yes (own aria-modal) | REBUILD ON Sheet (RiseScreen) |
| app/_components/home/HomeOverlays.tsx | 1 | shared | blur | yes (own aria-modal) | REBUILD ON Sheet |
| app/_components/marketing/add-to-event.tsx | 1 | shared | blur | yes (own aria-modal) | REBUILD ON Sheet |
| app/_components/notices/notices.tsx | 1 | shared | enter-exit motion | yes (own aria-modal) | REBUILD ON Sheet |
| app/_components/notifications/notifications-list.tsx | 1 | shared | dim / blur / inert | yes (own role=menu/listbox popover) | MERGE INTO PickMenu |
| app/_components/report-page-button.tsx | 1 | shared | enter-exit motion | yes (own aria-modal) | REBUILD ON Sheet |
| app/_components/side-panel.tsx | 1 | shared | blur | yes (own aria-modal) | MERGE INTO Sheet (drawer edge) |
| app/_components/ticker.tsx | 1 | shared | enter-exit motion / dark-safe | yes (own aria-modal) | REBUILD ON Sheet |
| app/admin/_components/admin-command-palette.tsx | 1 | admin | enter-exit motion / dark-safe | yes (own aria-modal) | REBUILD ON Sheet |
| app/admin/connection-logs/connection-logs-client.tsx | 1 | admin | dark-safe | yes (own aria-modal) | REBUILD ON Sheet |
| app/admin/fraud/_components/wipe-ban-dialog.tsx | 1 | admin | dark-safe | yes (own aria-modal) | MERGE INTO ConfirmDialog (app/_components/confirm-dialog.tsx) |
| app/admin/studio/_surfaces/makers-surface.tsx | 1 | admin | blur / enter-exit motion | yes (own aria-modal) | REBUILD ON Sheet (RiseScreen) |
| app/dashboard/(account)/create-event/_components/event-type-photo-picker.tsx | 1 | couple | dim / blur / inert | n/a | KEEP (false positive) |
| app/dashboard/(account)/life-flash/_components/flash.tsx | 1 | couple | dim / blur / scroll lock / inert / dark-safe | yes (own aria-modal) | REBUILD ON Sheet (RiseScreen) |
| app/dashboard/(account)/samahan/[communityId]/_components/group-collage.tsx | 1 | couple | blur / enter-exit motion | yes (own aria-modal) | REBUILD ON Sheet |
| app/dashboard/[eventId]/_components/papic-home-card.tsx | 1 | couple | dim / blur / inert | n/a | KEEP (false positive) |
| app/dashboard/[eventId]/guests/_components/guest-group-picker.tsx | 1 | couple | dim / blur / inert | yes (own role=menu/listbox popover) | MERGE INTO PickMenu |
| app/dashboard/[eventId]/guests/_components/guest-popup.tsx | 1 | couple | scroll lock / inert / Esc / enter-exit motion | yes (own aria-modal) | REBUILD ON Sheet |
| app/dashboard/[eventId]/guests/_components/overlay-primitives.tsx | 1 | couple | enter-exit motion | yes (own aria-modal) | MERGE INTO Sheet |
| app/dashboard/[eventId]/launch/_components/add-part-sheet.tsx | 1 | couple | scroll lock / inert / Esc / dark-safe | yes (own scrim) | REBUILD ON Sheet |
| app/dashboard/[eventId]/launch/_components/details-city-pick.tsx | 1 | couple | dim / blur / inert | yes (own role=menu/listbox popover) | MERGE INTO PickMenu |
| app/dashboard/[eventId]/launch/_components/details-march-tray.tsx | 1 | couple | scroll lock / inert / Esc / dark-safe | yes (own aria-modal) | REBUILD ON Sheet |
| app/dashboard/[eventId]/launch/_components/maker-lower-third.tsx | 1 | couple | dim / blur / inert | yes (own role=menu/listbox popover) | MERGE INTO PickMenu |
| app/dashboard/[eventId]/launch/_components/maker-shell.tsx | 1 | couple | dim / blur / inert | yes (own role=menu/listbox popover) | MERGE INTO PickMenu |
| app/dashboard/[eventId]/launch/_components/sheet-sections.tsx | 1 | couple | dim / blur / inert | yes (own role=menu/listbox popover) | MERGE INTO PickMenu |
| app/dashboard/[eventId]/launch/_components/theme-preview-overlay.tsx | 1 | couple | blur / outside-tap / enter-exit motion / dark-safe | yes (own aria-modal) | REBUILD ON Sheet (RiseScreen) |
| app/dashboard/[eventId]/seating/_components/seating-frame.tsx | 1 | couple | dim / blur / inert | yes (own role=menu/listbox popover) | MERGE INTO PickMenu |
| app/dashboard/[eventId]/studio/mood-board/_components/colour-picker-sheet.tsx | 1 | couple | scroll lock / inert / Esc / enter-exit motion | yes (own aria-modal) | REBUILD ON Sheet |
| app/dashboard/[eventId]/studio/patiktok/_components/tag-sheet.tsx | 1 | couple | enter-exit motion | yes (own aria-modal) | REBUILD ON Sheet |
| app/dashboard/[eventId]/vendors/_components/lock-milestone.tsx | 1 | couple | scroll lock / inert / Esc | yes (own aria-modal) | REBUILD ON Sheet |
| app/dashboard/[eventId]/vendors/_components/plan-budget-accordion.tsx | 1 | couple | dark-safe | yes (own aria-modal) | REBUILD ON Sheet |
| app/dashboard/[eventId]/website/_components/apply-pro-sheet.tsx | 1 | couple | blur | yes (own aria-modal) | REBUILD ON Sheet |
| app/dashboard/[eventId]/website/_components/hub-draft-bar.tsx | 1 | couple | dim / blur / scroll lock / inert / enter-exit motion | yes (own aria-modal) | REBUILD ON Sheet |
| app/dashboard/[eventId]/website/_components/hub-history-sheet.tsx | 1 | couple | blur | yes (own aria-modal) | REBUILD ON Sheet |
| app/dashboard/[eventId]/website/editor/_components/editor-shell.tsx | 1 | couple | dim / blur / inert | yes (own role=menu/listbox popover) | MERGE INTO PickMenu |
| app/dashboard/[eventId]/website/editor/_components/our-music.tsx | 1 | couple | dim / blur / inert | yes (own role=menu/listbox popover) | MERGE INTO PickMenu |
| app/dashboard/[eventId]/website/editor/_components/type-in-place.tsx | 1 | couple | dim / blur / inert | n/a | KEEP (false positive) |
| app/dashboard/[eventId]/website/our-story/_components/moment-sheet.tsx | 1 | couple | enter-exit motion | yes (own aria-modal) | REBUILD ON Sheet |
| app/login/_components/sign-in-card-modal.tsx | 1 | couple | blur | yes (own aria-modal) | REBUILD ON Sheet |
| app/papic/guest/_components/papic-guest-capture.tsx | 1 | guest | dark-safe | yes (own scrim) | KEEP (fix: dark-safe) |
| app/pay/[reference]/_components/pay-panel.tsx | 1 | couple | enter-exit motion / dark-safe | yes (own aria-modal) | REBUILD ON Sheet |
| app/tour/budget/_components/tour-budget-planner.tsx | 1 | public | dark-safe | yes (own aria-modal) | REBUILD ON Sheet |
| app/vendor-dashboard/collections/_components/portfolio-show.tsx | 1 | supplier | blur / outside-tap / enter-exit motion | yes (own aria-modal) | REBUILD ON Sheet (RiseScreen) |
| app/vendor-dashboard/offers/_components/offer-editor.tsx | 1 | supplier | blur | yes (own aria-modal) | REBUILD ON Sheet |
| app/vendor-dashboard/on-the-day/_components/guest-review-qr.tsx | 1 | coordinator/team | blur / dark-safe | yes (own aria-modal) | REBUILD ON Sheet (RiseScreen) |

## Appendix B · Evidence for every non-KEEP page row

| URL | Verdict | Evidence |
|---|---|---|
| `/[slug]/find-my-table` | FORWARD-ONLY → /[slug]/find-seat | guest.md find-my-table P1 dead end; app/[slug]/find-my-table/page.tsx (2026-07-23) vs find-seat (fetchEntrance, YourSeat); door site-body.tsx "See the venue map" |
| `/[slug]/hub` | FORWARD-ONLY → /[slug] | links.md stub; app/[slug]/hub/page.tsx |
| `/[slug]/recap` | FORWARD-ONLY → /[slug] | guest.md /recap P3; app/[slug]/recap/page.tsx |
| `/admin/account-deletions` | FORWARD-ONLY → /admin/work?view=account-deletions | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); work/page.tsx imports it |
| `/admin/addons` | FORWARD-ONLY → /admin/pricing | addons/page.tsx redirect; admin.md Money 'redirect only' |
| `/admin/approvals` | FORWARD-ONLY → /admin/work?view=approvals | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); directory/page.tsx mounts ApprovalsPage too |
| `/admin/ask` | MERGE INTO /admin/help/guides | admin.md avatar row: 'Help appears twice'; layout avatarRows help=/admin/ask, Help tile=/admin/help/guides |
| `/admin/background-videos` | FORWARD-ONLY → /admin/studio?tab=background-videos | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); studio/page.tsx imports it |
| `/admin/booking-fees` | FORWARD-ONLY → /admin/payments?view=fees | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); payments/page.tsx imports it |
| `/admin/brain` | FORWARD-ONLY → /admin/ugat?tab=brain | brain/page.tsx redirect |
| `/admin/chat-flags` | FORWARD-ONLY → /admin/work?view=chat-flags | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS) |
| `/admin/colours` | FORWARD-ONLY → /admin/switches?view=colours | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); switches/page.tsx imports it |
| `/admin/completions` | FORWARD-ONLY → /admin/work?view=completions | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS) |
| `/admin/compliance` | FORWARD-ONLY → /admin/business | compliance/page.tsx; admin.md 'A forward only' |
| `/admin/compliance/data-sheet` | FORWARD-ONLY → /admin/business?view=data-sheet | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); business/page.tsx imports it |
| `/admin/connection-logs` | FORWARD-ONLY → /admin/app-performance?tab=connection-logs | connection-logs/page.tsx redirect |
| `/admin/corrections` | FORWARD-ONLY → /admin/work?view=corrections | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS) |
| `/admin/data-privacy` | FORWARD-ONLY → /admin/business?view=privacy | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS) |
| `/admin/demand` | FORWARD-ONLY → /admin/app-performance?tab=demand | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); app-performance/page.tsx imports it |
| `/admin/demo-vendors` | FORWARD-ONLY → /admin/accounts?tab=demo-vendors | demo-vendors/page.tsx redirect |
| `/admin/demo-vendors/inquiries` | FORWARD-ONLY → /admin/help?view=demo-inquiries | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); help/page.tsx imports it |
| `/admin/discount-codes` | FORWARD-ONLY → /admin/offers?view=discount-codes | discount-codes/page.tsx → /admin/studio; admin.md 'two homes' |
| `/admin/disputes` | FORWARD-ONLY → /admin/work?view=disputes | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS) |
| `/admin/editorial-review` | FORWARD-ONLY → /admin/work?view=editorial | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS) |
| `/admin/email-delivery` | FORWARD-ONLY → /admin/switches?view=email | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS) |
| `/admin/event-deletions` | FORWARD-ONLY → /admin/work?view=event-removals | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS) |
| `/admin/events` | FORWARD-ONLY → /admin/accounts?tab=events | events/page.tsx redirect |
| `/admin/force-majeure` | FORWARD-ONLY → /admin/work?view=force-majeure | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); admin.md 'extra redirect hop' |
| `/admin/founder-seats` | FORWARD-ONLY → /admin/offers?view=founder-seats | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); offers/page.tsx imports it |
| `/admin/fraud` | FORWARD-ONLY → /admin/work?view=fraud | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS) |
| `/admin/funnels` | FORWARD-ONLY → /admin/app-performance?tab=funnels | funnels/page.tsx redirect |
| `/admin/gifts` | FORWARD-ONLY → /admin/offers?view=gifts | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); offers/page.tsx imports it |
| `/admin/growth` | FORWARD-ONLY → /admin/app-performance?tab=growth | growth/page.tsx redirect |
| `/admin/hub-music` | FORWARD-ONLY → /admin/studio?tab=hub-music | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); studio/page.tsx imports it |
| `/admin/insights` | FORWARD-ONLY → /admin/app-performance | insights/page.tsx redirect |
| `/admin/integrations` | FORWARD-ONLY → /admin/business?view=integrations | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); admin.md 'second writer for the AI paywall' (switches/page.tsx setAiPaywall) |
| `/admin/integrity-watch` | FORWARD-ONLY → /admin/work?view=integrity | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS) |
| `/admin/intelligence` | FORWARD-ONLY → /admin/app-performance?tab=intelligence | intelligence/page.tsx redirect |
| `/admin/journal-spotlights` | FORWARD-ONLY → /admin/studio?tab=journal-spotlights | journal-spotlights/page.tsx; brand.md Articles |
| `/admin/launch-offer` | FORWARD-ONLY → /admin/offers | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS) |
| `/admin/live-studio-channels` | FORWARD-ONLY → /admin/switches?view=live-watch | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); notInMenus flag |
| `/admin/menus` | FORWARD-ONLY → /admin/ugat?tab=menus | menus/page.tsx redirect |
| `/admin/moodboard-library` | FORWARD-ONLY → /admin/studio?tab=moodboard-library | moodboard-library/page.tsx redirect |
| `/admin/more` | FORWARD-ONLY → /admin/work?view=all | admin-pages queue.all olds; more/page.tsx + mobile-landing-grid only used here |
| `/admin/notifications` | FORWARD-ONLY → /admin/switches?view=email | notifications/page.tsx → /admin/email-delivery (an old) |
| `/admin/npc-readiness` | FORWARD-ONLY → /admin/business?view=privacy&tab=checklist | npc-readiness/page.tsx → /admin/data-privacy (an old) |
| `/admin/offline` | FORWARD-ONLY → /admin/app-performance?tab=offline | offline/page.tsx redirect |
| `/admin/onboarding` | FORWARD-ONLY → /admin/ugat?tab=onboarding | onboarding/page.tsx redirect |
| `/admin/operations-hiring` | FORWARD-ONLY → /admin/app-performance?tab=operations | operations-hiring/page.tsx redirect |
| `/admin/pakanta` | FORWARD-ONLY → /admin/work?view=music-maker | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); lib/retired-products.ts (0 buyers) |
| `/admin/papic-storage` | FORWARD-ONLY → /admin/app-performance?tab=papic-storage | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); app-performance/page.tsx imports it |
| `/admin/patiktok` | FORWARD-ONLY → /admin/studio?tab=patiktok | patiktok/page.tsx; lib/retired-products.ts |
| `/admin/pax-changes` | FORWARD-ONLY → /admin/work?view=pax-changes | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); admin.md 'nothing to press here' |
| `/admin/payment-options` | FORWARD-ONLY → /admin/payments?view=payment-options | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); payments/page.tsx imports it |
| `/admin/payments/supplier-refunds` | FORWARD-ONLY → /admin/payments?view=refunds | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS) |
| `/admin/payouts` | FORWARD-ONLY → /admin/payments?view=payouts | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); payouts-show-sort builds old hrefs |
| `/admin/price-bands` | FORWARD-ONLY → /admin/pricing?tab=price-bands | price-bands/page.tsx redirect |
| `/admin/queues` | FORWARD-ONLY → /admin/work?view=all | queues/page.tsx → /admin/work; admin-pages olds |
| `/admin/real-stories` | FORWARD-ONLY → /admin/studio?tab=real-stories | real-stories/page.tsx redirect |
| `/admin/recaps` | FORWARD-ONLY → /admin/studio?tab=recaps | recaps/page.tsx redirect |
| `/admin/receipts` | FORWARD-ONLY → /admin/money?view=receipts | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); money/page.tsx imports it |
| `/admin/referrals` | FORWARD-ONLY → /admin/offers?view=referrals | referrals/page.tsx → /admin/studio; admin.md 'two homes' |
| `/admin/repost-watch` | FORWARD-ONLY → /admin/work?view=repost | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS) |
| `/admin/reveal-studio` | FORWARD-ONLY → /admin/studio?tab=reveal-studio | reveal-studio/page.tsx redirect |
| `/admin/reviews` | FORWARD-ONLY → /admin/work?view=reviews | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS) |
| `/admin/search-memory` | FORWARD-ONLY → /admin/ugat?tab=search | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); ugat/page.tsx imports it |
| `/admin/secrets` | FORWARD-ONLY → /admin/business?view=secrets | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); admin.md 'Not inspected in full' |
| `/admin/seo` | FORWARD-ONLY → /admin/app-performance?tab=seo | seo/page.tsx redirect |
| `/admin/settings` | FORWARD-ONLY → /admin/business | settings/page.tsx settingsTabHome; _surfaces/settings-surface.tsx orphan (admin.md) |
| `/admin/settings/demo-mode` | FORWARD-ONLY → /admin/switches#demo-mode | settings/demo-mode/page.tsx |
| `/admin/settings/payment-methods` | FORWARD-ONLY → /admin/business?view=accounts | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); business/page.tsx imports it |
| `/admin/social-queue` | FORWARD-ONLY → /admin/studio?tab=social-queue | social-queue/page.tsx redirect |
| `/admin/songs` | FORWARD-ONLY → /admin/studio?tab=songs | songs/page.tsx redirect |
| `/admin/spotlight-awards` | FORWARD-ONLY → /admin/offers?view=badges | spotlight-awards/page.tsx → /admin/studio; admin-pages offers.badges olds |
| `/admin/studio?tab=discount-codes` | FORWARD-ONLY → /admin/offers?view=discount-codes | studio/page.tsx redirect; admin-nav-groups href |
| `/admin/studio?tab=referrals` | FORWARD-ONLY → /admin/offers?view=referrals | studio/page.tsx redirect; admin-nav-groups href |
| `/admin/studio?tab=spotlight-awards` | FORWARD-ONLY → /admin/offers?view=badges | studio/page.tsx redirect; admin-nav-groups href |
| `/admin/subscriptions` | FORWARD-ONLY → /admin/payments?view=subscriptions | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS) |
| `/admin/user-reports` | FORWARD-ONLY → /admin/work?view=user-reports | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS) |
| `/admin/users` | FORWARD-ONLY → /admin/accounts?tab=users | users/page.tsx redirect |
| `/admin/vendor-recommendations` | FORWARD-ONLY → /admin/vendor-partnerships?view=recommendations | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); vendor-partnerships/page.tsx imports it |
| `/admin/vendors` | FORWARD-ONLY → /admin/accounts?tab=vendors | vendors/page.tsx redirect |
| `/admin/vendors/verification` | FORWARD-ONLY → /admin/verify | next.config.* redirects |
| `/admin/venues` | FORWARD-ONLY → /admin/accounts?tab=venues | venues/page.tsx redirect |
| `/admin/website` | FORWARD-ONLY → /admin/studio?tab=website | website/page.tsx redirect |
| `/admin/website-media` | FORWARD-ONLY → /admin/studio?tab=website-media | middleware olds (lib/admin/admin-pages.ts ADMIN_MERGED_FORWARDS); studio/page.tsx imports it |
| `/alaala` | FORWARD-ONLY → /features/alaala | public.md /alaala "Feature-story template" Old=Yes; app/(shell)/alaala/page.tsx canonical /alaala; /features/alaala moreHref → /alaala (DECISION_LOG 2026-10-01 one page per feature; lib/feature-pages/index.ts moreHref) |
| `/api/v1` | FORWARD-ONLY → /dashboard | public.md /api/v1 P3; links.md NO DOOR #9; app/api/v1/page.tsx permanentRedirect (lane R8, 25 Nov) |
| `/budget` | FORWARD-ONLY → /features/budget | public.md /budget "Feature-story template" Old=Yes; app/(shell)/budget/page.tsx canonical /budget; /features/budget moreHref → /budget (DECISION_LOG 2026-10-01 one page per feature; lib/feature-pages/index.ts moreHref) |
| `/dashboard/[eventId]/checklist` | FORWARD-ONLY → /dashboard/[eventId]/schedule?view=preparation&filter=todo | checklist/page.tsx redirect(planningTodoHref) |
| `/dashboard/[eventId]/details/change` | FORWARD-ONLY → /dashboard/[eventId]?settings=1&row=event | details/change → details/field/area → eventSettingsHref; couple.md details/change; check helper path |
| `/dashboard/[eventId]/event-page` | FORWARD-ONLY → /[slug] | event-page/page.tsx redirect(publicEventPath); couple.md P1 slow Hub |
| `/dashboard/[eventId]/galleries` | MERGE INTO /dashboard/[eventId]/memories | couple.md P1 "or remove page"; galleries header; memories/page.tsx RecapCard; menu alsoMatch |
| `/dashboard/[eventId]/guests/[guestId]` | FORWARD-ONLY → /dashboard/[eventId]/guests?inspect=[guestId] | guests/[guestId]/page.tsx GuestCard frame="page"; couple.md P2; check flash params ride along |
| `/dashboard/[eventId]/guests/new` | MERGE INTO /dashboard/[eventId]/guests (quick-add Sheet) | couple.md P2; quick-add-sheet.tsx exists; 3 doors (tea-ceremony, widgets, setup-answers) |
| `/dashboard/[eventId]/more` | FORWARD-ONLY → /dashboard/[eventId] | more/page.tsx; customer-menu.ts "NO MORE"; drop routes.dashboard.more builder |
| `/dashboard/[eventId]/orders/new` | FORWARD-ONLY → /dashboard/[eventId]/studio/website-pro | orders/new/page.tsx redirect(routes.dashboard.eventServices) |
| `/dashboard/[eventId]/plan3d` | FORWARD-ONLY → /dashboard/[eventId]/guests?gview=seats&seat=3d | plan3d/page.tsx |
| `/dashboard/[eventId]/progress` | FORWARD-ONLY → /dashboard/[eventId] | progress/page.tsx |
| `/dashboard/[eventId]/seating` | FORWARD-ONLY → /dashboard/[eventId]/guests?gview=seats | seating/page.tsx redirect unless inMaker; guests/page.tsx <SeatingPage> |
| `/dashboard/[eventId]/seating/lab` | FORWARD-ONLY → /dashboard/[eventId]/guests?gview=seats&seat=3d | Ugat no-door; seating/lab/page.tsx; plan3d-scene.tsx imports seating/lab/_components |
| `/dashboard/[eventId]/studio/[addon]` | FORWARD-ONLY → per-addon map (no hops) | studio/[addon]/page.tsx SHIPPED_REDIRECTS → website/editor, website, monogram, studio |
| `/dashboard/[eventId]/studio/indoor-blueprint` | FORWARD-ONLY → /dashboard/[eventId]/guests?gview=seats&seat=map | indoor-blueprint/page.tsx; Ugat stub |
| `/dashboard/[eventId]/studio/live-studio-control/setup` | FORWARD-ONLY → /panood/control/[eventId] | Ugat no-door; setup/page.tsx liveStudioControlPath |
| `/dashboard/[eventId]/studio/panood` | FORWARD-ONLY → /dashboard/[eventId]/studio/live-studio-control | studio/panood/page.tsx liveStudioRoamEnabled; check flag |
| `/dashboard/[eventId]/studio/panood/broadcast` | FORWARD-ONLY → /panood/control/[eventId] | broadcast/page.tsx; couple.md 42 s; check flag |
| `/dashboard/[eventId]/studio/papic/crew/print` | FORWARD-ONLY → /dashboard/[eventId]/studio/papic/crew/poster | crew/print/page.tsx; Ugat stub |
| `/dashboard/[eventId]/studio/setnayan-ai` | FORWARD-ONLY → /dashboard/[eventId]/studio/website-pro?add=ai | Ugat no-door; setnayan-ai/page.tsx |
| `/dashboard/[eventId]/vendors/[vendorId]` | FORWARD-ONLY → /dashboard/[eventId]/vendors/[vendorId]/workspace | vendors/[vendorId]/page.tsx; Ugat stub |
| `/dashboard/[eventId]/website` | FORWARD-ONLY → /dashboard/[eventId]/launch | website/page.tsx; Ugat stub |
| `/dashboard/[eventId]/website/colors` | FORWARD-ONLY → /dashboard/[eventId]/launch?open=colors | colors/page.tsx → editor?open=colors → launch; links.md WRONG PLACE |
| `/dashboard/[eventId]/website/editor` | FORWARD-ONLY → /dashboard/[eventId]/launch?stage=<phase>&open=<row> | editor/page.tsx inMaker!==1 redirect; launch/page.tsx imports WebsiteEditorPage |
| `/dashboard/[eventId]/website/editorial` | FORWARD-ONLY → /dashboard/[eventId]/story | editorial/page.tsx redirect(/story) |
| `/dashboard/[eventId]/website/hero-photo` | FORWARD-ONLY → /dashboard/[eventId]/launch?open=hero | editor/page.tsx row hero panel+href; couple.md P1; move living-hero door into panel — check |
| `/dashboard/[eventId]/website/our-photos` | FORWARD-ONLY → /dashboard/[eventId]/launch?open=gallery | editor/page.tsx row gallery; imports updateOurPhotos — check |
| `/dashboard/[eventId]/website/photo-moments` | FORWARD-ONLY → /dashboard/[eventId]/launch?open=photo-moments | editor/page.tsx row photo-moments |
| `/dashboard/[eventId]/website/privacy` | FORWARD-ONLY → /dashboard/[eventId]/launch?open=visibility | editor/page.tsx row visibility; couple.md P1 |
| `/dashboard/[eventId]/website/site-chrome` | FORWARD-ONLY → /dashboard/[eventId]/launch?open=music | editor/page.tsx rows music/hero-video; couple.md P1 two lock cards |
| `/dashboard/[eventId]/website/special-message` | FORWARD-ONLY → /dashboard/[eventId]/launch?open=special-message | links.md WRONG PLACE; special-message/page.tsx |
| `/dashboard/[eventId]/website/what-to-bring` | FORWARD-ONLY → /dashboard/[eventId]/launch?open=what-to-bring | what-to-bring/page.tsx |
| `/dashboard/[eventId]/website/widgets` | FORWARD-ONLY → /dashboard/[eventId]/launch?open=sections-order | editor/page.tsx 4 rows href widgets — check stories/living-hero doors move |
| `/dashboard/api-keys` | FORWARD-ONLY → /dashboard | Ugat no-door; page.tsx permanentRedirect(routes.dashboard.index()); move pair into lib/legacy-redirects.ts |
| `/dashboard/library` | FORWARD-ONLY → /dashboard?seg=memories | library/page.tsx 17 lines; couple.md "(→ Memories seg)" |
| `/dashboard/people` | FORWARD-ONLY → /dashboard?seg=people | people/page.tsx 18 lines; couple.md "redirects → /dashboard?seg=people" |
| `/dashboard/samahan` | FORWARD-ONLY → /dashboard?seg=people&view=samahan | links.md WRONG PLACE rail-active.ts:152; samahan/page.tsx |
| `/dashboard/year` | FORWARD-ONLY → /dashboard?seg=events#worth-planning | Ugat stub, door-count 0; year/page.tsx |
| `/guest-list` | FORWARD-ONLY → /features/guest-list | public.md /guest-list "Feature-story template" Old=Yes; app/(shell)/guest-list/page.tsx canonical /guest-list; /features/guest-list moreHref → /guest-list (DECISION_LOG 2026-10-01 one page per feature; lib/feature-pages/index.ts moreHref) |
| `/marketplace` | FORWARD-ONLY → /features/marketplace | public.md /marketplace "Feature-story template" Old=Yes; app/(shell)/marketplace/page.tsx canonical /marketplace; /features/marketplace moreHref → /marketplace (DECISION_LOG 2026-10-01 one page per feature; lib/feature-pages/index.ts moreHref) |
| `/mood-board` | FORWARD-ONLY → /features/mood-board | public.md /mood-board "Feature-story template" Old=Yes; app/(shell)/mood-board/page.tsx canonical /mood-board; /features/mood-board moreHref → /mood-board (DECISION_LOG 2026-10-01 one page per feature; lib/feature-pages/index.ts moreHref) |
| `/pakanta` | FORWARD-ONLY → /features | public.md /pakanta; lib/retired-products.ts RETIRED_PUBLIC_PATHS; links.md stub |
| `/palogo` | FORWARD-ONLY → /features/logo-maker | public.md /palogo "Feature-story template" Old=Yes; app/(shell)/palogo/page.tsx canonical /palogo; /features/logo-maker moreHref → /palogo (DECISION_LOG 2026-10-01 one page per feature; lib/feature-pages/index.ts moreHref) |
| `/panood` | MERGE INTO /features/live-watch | public.md /panood P2 Old=Yes; app/(shell)/panood/page.tsx demo={studioApp('panood').demo}; lib/feature-pages/day-memories.ts tryHref/moreHref /panood |
| `/patiktok` | FORWARD-ONLY → /features | public.md /patiktok; lib/retired-products.ts RETIRED_PUBLIC_PATHS; links.md stub |
| `/pawebsite` | FORWARD-ONLY → /features/event-hub | public.md /pawebsite "Feature-story template" Old=Yes; app/(shell)/pawebsite/page.tsx canonical /pawebsite; /features/event-hub moreHref → /pawebsite (DECISION_LOG 2026-10-01 one page per feature; lib/feature-pages/index.ts moreHref) |
| `/samahan` | FORWARD-ONLY → /features/groups | public.md /samahan "Feature-story template" Old=Yes; app/(shell)/samahan/page.tsx canonical /samahan; /features/groups moreHref → /samahan (DECISION_LOG 2026-10-01 one page per feature; lib/feature-pages/index.ts moreHref) |
| `/schedule` | FORWARD-ONLY → /features/schedule | public.md /schedule "Feature-story template" Old=Yes; app/(shell)/schedule/page.tsx canonical /schedule; /features/schedule moreHref → /schedule (DECISION_LOG 2026-10-01 one page per feature; lib/feature-pages/index.ts moreHref) |
| `/seat-plan` | FORWARD-ONLY → /features/seat-plan | public.md /seat-plan "Feature-story template" Old=Yes; app/(shell)/seat-plan/page.tsx canonical /seat-plan; /features/seat-plan moreHref → /seat-plan (DECISION_LOG 2026-10-01 one page per feature; lib/feature-pages/index.ts moreHref) |
| `/setnayan-ai` | FORWARD-ONLY → /features/setnayan-ai | public.md /setnayan-ai "Feature-story template" Old=Yes; app/(shell)/setnayan-ai/page.tsx canonical /setnayan-ai; /features/setnayan-ai moreHref → /setnayan-ai (DECISION_LOG 2026-10-01 one page per feature; lib/feature-pages/index.ts moreHref) |
| `/site-editor/[eventId]` | FORWARD-ONLY → /dashboard/[eventId]/launch?stage=save_the_date | site-editor/[eventId]/page.tsx; couple.md alias; move to legacy-redirects.ts |
| `/site-editor/[eventId]/editorial` | FORWARD-ONLY → /dashboard/[eventId]/launch | site-editor/.../editorial/page.tsx |
| `/site-editor/[eventId]/event` | FORWARD-ONLY → /dashboard/[eventId]/launch | couple.md site-editor/event |
| `/site-editor/[eventId]/rsvp` | FORWARD-ONLY → /dashboard/[eventId]/launch | couple.md P2 loader; makerItemMovedHref |
| `/tour` | FORWARD-ONLY → /sample | public.md /tour P2 Old=Yes (black buttons, hex); DECISION_LOG 2026-06-20 vs 2026-11-02; app/tour/_lib/sample-event.ts reads prod via service role; ⚠ 3D demo (plan3d-demo-actions.ts) imports that loader: move it first |
| `/tour/budget` | MERGE INTO /sample | public.md /tour/budget P2; DECISION_LOG 2026-11-02 (HOST persona not built yet) |
| `/tour/gallery` | FORWARD-ONLY → /sample | public.md /tour/gallery P1 |
| `/tour/seating` | FORWARD-ONLY → /sample | public.md /tour/seating P3 |
| `/tour/vendors` | FORWARD-ONLY → /sample | public.md /tour/vendors P1 |
| `/v/[slug]/dates` | FORWARD-ONLY → /[shop]?dates=1 | public.md /v/setnaprod/dates → /setnaprod?dates=1; app/v/[slug]/dates/page.tsx redirect(datesSheetHref) |
| `/vendor-dashboard/bookings` | FORWARD-ONLY → /vendor-dashboard/customers?tab=bookings&seg=money#bookings | bookings/page.tsx; dashboard/[eventId]/disputes/actions.ts relatedUrl; vendors/actions.ts relatedUrl |
| `/vendor-dashboard/branches` | FORWARD-ONLY → /vendor-dashboard/profile#where | branches/page.tsx; team.md branches row; routes.ts branches() unused |
| `/vendor-dashboard/calendar` | FORWARD-ONLY → /vendor-dashboard/customers?tab=calendar#calendar | lib/legacy-redirects.ts SUPPLIER_FORWARDS; lib/upcoming-schedule-door.ts; lib/supplier-today-v2.ts THIS_WEEK_HREF (unused) |
| `/vendor-dashboard/calendar/[date]` | FORWARD-ONLY → /vendor-dashboard/customers?seg=dates&day=<date> | calendar/[date]/page.tsx daySheetHref; calendar/actions.ts redirect /calendar/${date} |
| `/vendor-dashboard/clients` | FORWARD-ONLY → /vendor-dashboard/customers?tab=clients | clients/[eventId]/page.tsx redirect('/vendor-dashboard/clients'), 'Invite →'; lib/vendor-email-triggers.ts threadUrl; lib/downgrade-limits.ts |
| `/vendor-dashboard/contracts` | FORWARD-ONLY → /vendor-dashboard/customers?tab=contracts#customer-tools | contracts/page.tsx customerLandingAnchor('contracts') |
| `/vendor-dashboard/demand` | FORWARD-ONLY → /vendor-dashboard/shop/business | demand/page.tsx ONE_ANALYTICS_HREF |
| `/vendor-dashboard/earnings` | FORWARD-ONLY → /vendor-dashboard/customers?seg=money#payday | earnings/page.tsx; lib/payouts.ts relatedUrl '/vendor-dashboard/earnings' |
| `/vendor-dashboard/events` | FORWARD-ONLY → /vendor-dashboard/on-the-day | events/page.tsx |
| `/vendor-dashboard/funnel` | FORWARD-ONLY → /vendor-dashboard/shop/business | lib/legacy-redirects.ts ['/vendor-dashboard/funnel','/vendor-dashboard/performance'] |
| `/vendor-dashboard/help` | FORWARD-ONLY → /vendor-dashboard/settings?help=1 | help/page.tsx; settings/settings-rows.ts SETTINGS_HELP_HREF |
| `/vendor-dashboard/locked-qr` | FORWARD-ONLY → /vendor-dashboard/invite?mode=locked&ledger=1#issued | locked-qr/page.tsx |
| `/vendor-dashboard/more` | FORWARD-ONLY → /vendor-dashboard/settings | more/page.tsx; lib/routes.ts more |
| `/vendor-dashboard/payday` | FORWARD-ONLY → /vendor-dashboard/customers?tab=payday&seg=money#payday | lib/legacy-redirects.ts SUPPLIER_FORWARDS |
| `/vendor-dashboard/payment-options` | FORWARD-ONLY → /vendor-dashboard/profile#pay | payment-options/page.tsx |
| `/vendor-dashboard/performance` | FORWARD-ONLY → /vendor-dashboard/shop/business | performance/page.tsx; lib/legacy-redirects.ts /funnel→/performance |
| `/vendor-dashboard/portfolio` | FORWARD-ONLY → /vendor-dashboard/collections | next.config.ts source '/vendor-dashboard/portfolio' permanent:false |
| `/vendor-dashboard/proposals` | FORWARD-ONLY → /vendor-dashboard/customers?tab=proposals#customer-tools | proposals/actions.ts BACK; lib/reusable-bookings.server.ts relatedUrl |
| `/vendor-dashboard/real-stories` | FORWARD-ONLY → /vendor-dashboard | lib/legacy-redirects.ts; shop/promote/page.tsx comment |
| `/vendor-dashboard/recaps` | FORWARD-ONLY → /vendor-dashboard/shop/promote#share | recaps/page.tsx |
| `/vendor-dashboard/reviews` | FORWARD-ONLY → /vendor-dashboard/website#reviews | lib/legacy-redirects.ts SUPPLIER_FORWARDS |
| `/vendor-dashboard/services/requests/new` | FORWARD-ONLY → /vendor-dashboard/services/new?… | requests/new/page.tsx SERVICE_MAKER_HREF; lib/service-requests.ts SERVICE_REQUEST_NEW_HREF; lib/service-picker-anchor.ts |
| `/vendor-dashboard/shop/qrs` | FORWARD-ONLY → /vendor-dashboard/shop/promote#my-qrs | shop/qrs/page.tsx MY_QRS_HOME; lib/supplier-qr-codes.ts MY_QRS_HREF; qrs/[code] redirect(MY_QRS_HREF) |
| `/vendor-dashboard/tax-documents` | FORWARD-ONLY → /vendor-dashboard | lib/legacy-redirects.ts |
| `/vendor-dashboard/team/roles` | FORWARD-ONLY → /vendor-dashboard/team?section=roles | team/roles/page.tsx |
| `/vendor-dashboard/team/roles/inquiries` | FORWARD-ONLY → /vendor-dashboard/team?section=inquiries | team/roles/inquiries/page.tsx |
| `/vendor-dashboard/verify` | FORWARD-ONLY → /vendor-dashboard/profile#docs | verify/page.tsx; store-screens.tsx, store-views.tsx 'Get Verified'; lib/chat-plus.ts; lib/vendor-dayof-frame.ts; manpower/surface.tsx |
| `/waitlist` | FORWARD-ONLY → /start | public.md /waitlist "Redirect to /start"; links.md NO DOOR #9 (sitemap only); app/sitemap-static.xml/route.ts lists /waitlist |

## Appendix C · The 182 old-design screens still kept, by layout

Each screen below moves onto its layout drawing; the drawing is made once. The layout for each screen comes from its route and the audits' notes. Builders re-check it when they open the screen.

| Layout | Screens | Count |
|---|---|---|
| List with a row sheet | `/admin/approvals` · `/admin/background-videos` · `/admin/badges` · `/admin/booking-fees` · `/admin/catalogue` · `/admin/categories` · `/admin/categories/requests` · `/admin/completions` · `/admin/demo-vendors` · `/admin/discount-codes` · `/admin/disputes` · `/admin/event-deletions` · `/admin/events` · `/admin/gifts` · `/admin/hub-music` · `/admin/integrity-watch` · `/admin/moodboard-library` · `/admin/offers` · `/admin/pakanta` · `/admin/patiktok` · `/admin/payments` · `/admin/payouts` · `/admin/real-stories` · `/admin/recaps` · `/admin/referrals` · `/admin/reviews` · `/admin/social-queue` · `/admin/songs` · `/admin/subscriptions` · `/admin/user-reports` · `/admin/users` · `/admin/vendors` · `/admin/venues` · `/admin/verify` · `/admin/website-media` · `/admin/work` · `/dashboard/[eventId]/access-requests` · `/dashboard/[eventId]/activity` · `/dashboard/[eventId]/alaala/assignments` · `/dashboard/[eventId]/clearance` · `/dashboard/[eventId]/contracts` · `/dashboard/[eventId]/disputes` · `/dashboard/[eventId]/documents` · `/dashboard/[eventId]/guests/checkin` · `/dashboard/[eventId]/guests/claims` · `/dashboard/[eventId]/guests/souvenirs` · `/dashboard/[eventId]/manpower` · `/dashboard/[eventId]/orders` · `/dashboard/[eventId]/pabuya` · `/dashboard/[eventId]/paperwork` · `/dashboard/[eventId]/sponsors` · `/dashboard/[eventId]/vendors/categories` · `/vendor-dashboard/collections` · `/vendor-dashboard/collections/albums` · `/vendor-dashboard/invite` · `/vendor-dashboard/moodboard-library` · `/vendor-dashboard/repertoire` · `/vendor-dashboard/services` · `/vendor-dashboard/team` | 59 |
| Settings form | `/admin/colours` · `/admin/discount-codes/[id]/edit` · `/admin/discount-codes/new` · `/admin/integrations` · `/admin/live-studio-channels` · `/admin/onboarding` · `/admin/payment-options` · `/admin/pricing` · `/admin/secrets` · `/admin/seo` · `/admin/settings/payment-methods` · `/admin/studio` · `/admin/venues/new` · `/admin/website` · `/dashboard/[eventId]/details` · `/dashboard/[eventId]/guests/invite` · `/dashboard/[eventId]/studio/guest-columns` · `/dashboard/[eventId]/studio/photo-delivery` · `/dashboard/creator` · `/vendor-dashboard/attributes` · `/vendor-dashboard/profile` · `/vendor-dashboard/settings` · `/vendor-dashboard/shop` · `/vendor-dashboard/website` | 24 |
| One record with folds | `/admin/categories/requests/[requestId]` · `/admin/editorial-review/[editorialId]` · `/admin/force-majeure/[flagId]` · `/admin/vendors/[vendorProfileId]/edit` · `/admin/vendors/[vendorProfileId]/plan` · `/admin/vendors/[vendorProfileId]/team` · `/admin/venues/[id]` · `/vendor-dashboard/clients/[eventId]` · `/vendor-dashboard/clients/[eventId]/challenge-photos` · `/vendor-dashboard/clients/[eventId]/cocktail` · `/vendor-dashboard/clients/[eventId]/mood-board` · `/vendor-dashboard/clients/[eventId]/seat-plan` · `/vendor-dashboard/clients/[eventId]/their-event/[part]` · `/vendor-dashboard/contracts/[contractId]` · `/vendor-dashboard/packages/[packageId]` · `/vendor-dashboard/services/[serviceId]` | 16 |
| Join / accept card | `/claim/*` · `/host/accept/[token]` · `/join/[eventId]` · `/join/[eventId]/connect/confirm` · `/join/[eventId]/set-password` · `/join/[eventId]/success` · `/join/crew/*` · `/join/crew/[token]` · `/open-shop/invite` · `/papic/join/[token]` · `/vendor-invite/[slug]` · `/vendor/claim/[token]` · `/vendor/claim/[token]/finalize` | 13 |
| Maker / full-screen tool | `/admin/budget-planner` · `/admin/reveal-studio` · `/admin/ugat/map` · `/dashboard/[eventId]/alaala` · `/dashboard/[eventId]/invitation` · `/dashboard/[eventId]/memories/thank-you` · `/dashboard/[eventId]/seating/chart` · `/dashboard/[eventId]/studio/playlist` · `/dashboard/[eventId]/studio/save-the-date` · `/dashboard/[eventId]/website/living-hero` | 10 |
| Step-by-step setup | `/dashboard/[eventId]/date-selection` · `/dashboard/[eventId]/guests/import` · `/dashboard/[eventId]/seating/walkthrough` · `/dashboard/[eventId]/studio/panood/setup` · `/dashboard/[eventId]/studio/panood/setup/venue-check` · `/onboarding/simple` · `/open-shop` · `/open-shop/logo` · `/vendor-dashboard/services/new` · `/vendor-dashboard/services/new/[category]` | 10 |
| Guest Event Hub page | `/[slug]` · `/[slug]/everyone` · `/[slug]/find-seat` · `/[slug]/pabuya` · `/[slug]/venue` · `/live` · `/papic/demo/*` · `/papic/guest` | 8 |
| Live control room | `/dashboard/[eventId]/live` · `/dashboard/[eventId]/schedule` · `/dashboard/[eventId]/studio/live-studio-control` · `/dashboard/[eventId]/studio/panood/cameras` · `/dashboard/[eventId]/studio/papic/crew` · `/panood/control/[eventId]` · `/vendor-dashboard/on-the-day` · `/vendor-dashboard/on-the-day/live/[eventId]` | 8 |
| Numbers / insights | `/admin/app-performance` · `/admin/brain` · `/admin/connection-logs` · `/admin/money` · `/admin/search-memory` · `/admin/ugat` · `/vendor-dashboard/shop/business` · `/vendor-dashboard/shop/promote` | 8 |
| Public story / landing | `/about` · `/creators` · `/download` · `/help/what-is-setnayan` · `/our-story` · `/tl/about` · `/tl/features` | 7 |
| Directory / search results | `/suppliers` · `/suppliers/wedding/catering` · `/suppliers/wedding/catering/makati` · `/vendor-dashboard/creators` · `/vendor-dashboard/deep-search` · `/vendor-dashboard/partnerships` · `/vendor-dashboard/recommendations` | 7 |
| Print sheet | `/admin/compliance/data-sheet` · `/dashboard/[eventId]/invitation/print` · `/dashboard/[eventId]/studio/panood/cameras/print` · `/vendor-dashboard/shop/qrs/[code]` | 4 |
| Public shop page | `/v/[slug]` · `/v/[slug]/booth` · `/v/[slug]/cached` · `/v/[slug]/story/[eventSlug]` | 4 |
| Pricing | `/pricing` · `/pricing/plan` | 2 |
| Chat thread | `/admin/ask` · `/vendor-dashboard/messages/[threadId]` | 2 |

## 9 · The plan (6 Dec, after the owner: *"I think you missed the idea. We want to simplify the app"*)

> This replaces the page-by-page redraw of § 8.6. The 182 old-page drawings and the demo board (#8813) are **parked, not used**: an old page is not redrawn, it becomes a panel on its main page or a forward. Counts are measured from `SITE.draft.md` through Fable's placement (`_src/site.mjs`, #8813): 506 addresses today.

### 9.1 Keep (already approved, already simple)
- **Visitor:** front page v6 · sign in / sign up · start an event · pricing · supplier directory · articles · help · footer pages.
- **Host:** My Home · the event's five tabs **Today · Guests · Suppliers · Hub · Memories** · chat on the top bar.
- **Guest:** one link, the **Event Hub** (`/[slug]`) and its way out; everything else opens on top of it.
- **Supplier:** five tabs **Today · Clients · Service cards · Shop · Portfolio**; the photo holds Settings, My Home, Sign out.
- **Admin:** the approved six homes (Focus · Work · Money · People · Catalogue · Insights) plus Setup.
- **Pay page and receipts.**
- **All data.** No table, price, reader or saved thing is removed. Old addresses keep working as forwards.

### 9.2 Remove
- **178 old addresses** become one-hop forwards to their main page (public 24 · guest 3 · host 41 · supplier 27 · admin 83).
- **The pricing quiz** (`/pricing/plan` → `/pricing`), owner 6 Dec.
- **The Papic pop-up** and the demo's own phone screens, owner 6 Dec.
- **Doubles:** 3 start-an-event wizards → 1 · 4 chat builds → 1 · a quick and a full editor for the same thing → 1 · 3 places that hold redirects → 1.
- **48 feature-flag modules** → only real plan gates (`TIER_CAPS`, `lib/event-plans.ts`).
- **"Are you sure?"** on anything that can be undone (Undo in the toast instead) · the `/pricing` auto-tour pop-up · "coming soon" lines and helper text that repeats the title.

### 9.3 Include (what each main page holds; each opens as a panel or a full-screen tool on top)
- **Today:** budget · schedule · documents (contracts, paperwork, orders) · event details · activity.
- **Guests:** the guest list · seats (2D and 3D) · invites and sending · check-in · import · co-hosts and helpers.
- **Suppliers:** Find | My list · quotes and contracts · disputes · reviews · crew pay.
- **Hub:** the Event Hub · invitation · save-the-date · story · **Tools:** Logo Maker, mood board, prints, E-Gifts, live stream, music, video.
- **Memories:** photos · Papic · thank-you video · download all · the live wall.
- **Guest Event Hub:** RSVP · seat · gifts · photos · pass.
- **Supplier Clients:** each client's event · contracts · on the day · fees. **Service cards:** services · packages · requests. **Shop:** profile · team · plan · promote · store · badges. **Portfolio:** collections · albums.
- **Demos:** one sample event, using the real pages: the real Papic camera (face only, 5 credits shared by both phones, each photo saved to the phone, nothing kept by Setnayan) and the real 3D room. `/papic/try` and `/pa3d/try` forward into it.

### 9.4 Build (in the owner's order; each step is its own PR)
1. **Safety first, nothing visible:** every old address forwards in one hop · every screen shows full, empty and "Couldn't read" differently · every email and notification opens the right screen.
2. **Supplier and payments:** old supplier pages move into the five tabs as panels · one look for every link with a token · one receipt look · fewer "Are you sure?".
3. **Host and guests:** old host pages move into the five tabs as panels · one start-an-event flow · one chat · one sign-in door · one editor per thing.
4. **Demos:** the one sample event on the real camera and the real 3D room.
5. **Admin last:** most of its forwards are already in place.

Built with the existing pieces only (`Sheet`, `RiseScreen`, `ActionButton`, the house templates). A panel needs no new drawing. A screen that has no approved drawing and changes how it looks still needs a Fable drawing and the owner's OK first.

### 9.5 The same plan, by person (owner asked: *"User, host, supplier and admin?"*)

| | **User** (visitor · guest · anyone signed in) | **Host** | **Supplier** | **Admin** |
|---|---|---|---|---|
| **Addresses today → forwards** | 133 → 27 (public 24, guest 3) | 140 → 41 | 105 → 27 | 128 → 83 |
| **Keep** | Front page · one sign-in door · start an event · pricing · supplier directory · articles · help · footer. Guest: one Event Hub link and its way out. My Home once signed in. | My Home · five tabs Today · Guests · Suppliers · Hub · Memories · chat on the top bar | Five tabs Today · Clients · Service cards · Shop · Portfolio · the photo holds Settings, My Home, Sign out | Focus · Work · Money · People · Catalogue · Insights · Setup |
| **Remove** | Pricing quiz · Papic pop-up · separate demo pages (they forward into the one sample event) · `/signup` as its own door | 3 start flows → 1 · two editors for one thing → 1 · "Are you sure?" on undoable things · flags | Pages that are only a list with a back button · flags | Old admin pages (most forwards already in place) |
| **Include** | Event Hub opens on top: RSVP · seat · gifts · photos (Papic camera) · venue · pass. Pay and receipts. Every link with a code (invite, join, crew, claim) in one look. | Today: budget · schedule · documents · details. Guests: list · seats 2D/3D · invites · check-in · import · co-hosts. Suppliers: Find / My list · quotes · contracts · reviews · crew pay. Hub: Event Hub · invitation · save-the-date · story · Tools. Memories: photos · Papic · thank-you video · download all · live wall. | Today. Clients: each client's event · contracts · on the day · fees. Service cards: services · packages · requests. Shop: profile · team · plan · promote · store · badges. Portfolio: collections · albums. Top bar: chats · bell. | Work: help desk · editorial review · disputes. Money: payments · prices · offers · discount codes. People: accounts · verification · suppliers · events · venues. Catalogue: categories · budget planner · studio items · Screens map. Insights: app performance. Setup: team · log · switches · business · guides. |
| **Build** | One sign-in door · one look for links with a code · one receipt look · the one sample event (real Papic camera, real 3D room) | Old pages become panels in the five tabs · one start flow · one chat · one editor per thing | Old pages become panels in the five tabs · one chat · one receipt look · one look for claim / lock / fit links | Last: finish the forwards |
| **Order** | 3 (with the host) | 3 | 2 (after the safety step) | 4 |

Step 1 for everyone, before any of this: old links forward in one hop, screens show "Couldn't read" honestly, emails open the right screen.

### 9.6 Does it keep every feature? (owner: *"Is your plan effective for us. Keeping our features?"*)

**Yes. No feature, table or saved thing is removed.** Measured on the 172 forward rows of `SITE.draft.md`:
- **133 already forward today** (stubs, "pure redirect stub", no page file). Nothing changes for a person; the plan only gathers them into one list and removes double hops.
- **11 are the same feature twice** (old public doorway pages such as `/budget`, `/seat-plan`, `/palogo`) and forward to the one Features page of that feature.
- **28 move a job to where it already lives** (e.g. the 11 old `website/*` and `site-editor/*` pages: the Event Hub maker already draws the same panel; a guest's own page is the same card as the guest peek).
- **5 merges** move a job first, then forward: `/panood` → Live Watch features page · `/tour/budget` → the sample · `galleries` → Memories · the second "add a guest" form → Guests · `/admin/ask` → Team help.
- The pricing quiz and the Papic pop-up are the only things taken away, both by the owner's own word (6 Dec).

**Four guards, so nothing is lost by accident** (each PR shows them in its hand-over):
1. **A merge moves the whole job first.** The second "add a guest" form forwards only after the quick-add sheet has every field it had; the same for every merge and every "one editor" fold: every option of the editor that goes is in the one that stays.
2. **No live demo goes dark.** `/sample` is switched off in production today. `/papic/try`, `/pa3d/try` and the `/tour/*` pages forward into it **only after** the sample event is switched on with the real camera and the real 3D room in it. Until then they stay as they are.
3. **Flags are settled, never guessed** (W5). Each of the 48 flag modules is read in production first. A flag that is on stays on (the switch is removed, the feature stays). A flag that is off means the feature is not live today: it is listed for the owner, never deleted or turned on silently. Known unknowns: E-Gifts public page, live-stream streaming, guest columns.
4. **One chat, one sign-in, one receipt keep every card and step** the old versions had: quotes, dates and payments as chat cards; the "How should we call you?" card; every receipt type.

**Is it effective?** The change a person feels is in the host and supplier pages: about 120 host and supplier screens (71 host, 52 supplier: panels, full tools and views) stop being separate pages and open on top of their tab, so every task is one tap from its tab and the back button always goes home. The admin's 83 forwards are mostly in place already, so admin gains little; public pages stay much as they are. The biggest win per hour of work is steps 2 and 3 (supplier, then host).

### 9.7 The feel to copy (owner, own words, 6 Dec)

Shown the word-level prototype, the owner said *"Your prototype is too simple. It still needs to be functional as is"*, then *"I like how supplier and event dashboard feels"*.

⇒ **The shipped supplier console (five tabs) and the shipped event dashboard (Today · Guests · Suppliers · Hub · Memories) are the reference.** They are not redrawn or restyled. Every other part is brought to the same feel: the old pages behind them open inside them the way their own panels already do, and My Home, the guest Event Hub and the admin follow the same pattern.
⇒ **The prototype is the real app, not a drawing.** The next step is a real-app preview on a `preview/*` branch with test data, made by a builder: the event dashboard's old pages open on top of its five tabs using the shipped pages and the shipped open-on-top pieces (the intercept routes and `@rise` slots already used by Papic, event details, create event and the supplier's service cards). Every button, form and number works because it is the shipped page. Once approved, that code is the build (§ 9.4 step 3). The word-level `prototype.html` on #8813 is set aside.

### 9.8 The counts (owner: *"how many pages will be removed, integrated together, redesigned, and what features will be removed?"*)

The flow, as one picture: `flow-simplified.png` (same folder).

| | Count | What it is |
|---|---|---|
| Addresses today | 506 | every page address in the code (`SITE.draft.md`) |
| **Removed** (become forwards) | **178** | 133 already forward today (nobody notices) · 45 a person can still open today: 11 duplicate public feature pages · 28 whose job already lives on another page (13 old Event Hub editing pages, 4 old tours, 5 admin chains and 6 others) · 5 merges · the pricing quiz |
| **Integrated together** | **8 pages + 6 doubles** | Pages: `/panood` → Live Watch · `/tour/budget` → the sample · `galleries` → Memories · the second add-a-guest form → Guests · `/admin/ask` → Team help · Contracts + Paperwork + Orders → one Documents page. Doubles: 3 start-an-event flows → 1 · 4 chat builds → 1 · sign up + sign in → 1 door · a quick and a full editor → 1 · 3 receipt looks → 1 · every link with a code → 1 look |
| **Moved to open on top** (same page, same features) | **123** | 71 host, 52 supplier |
| **Redesigned now** | **1** | the sample event (old look; owner "stay but update it") |
| **Redesigned as they are moved** | up to **182** | the screens still in the old look (Appendix C) take the house look when a builder moves them, with the shared pieces, not a new drawing each |
| **Features removed** | **2** | the pricing quiz · the Papic pop-up (the Papic demo stays) |
| Not features, also removed | — | "Are you sure?" on undoable things · the /pricing auto-tour pop-up · "coming soon" lines |
| Switched-off features | listed, not removed | each of the 48 switches is read in production; anything off goes to the owner |

### 9.9 How much build (owner: *"how much build do we need for this?"*): an estimate, not a promise

No database change and no migration in any step: every step re-arranges shipped pages and code.

| Step | PRs | What | Needs a drawing? |
|---|---|---|---|
| 1 · Safety (nothing visible) | 3 | one list of 178 one-hop forwards · full / empty / "Couldn't read" on every screen loader · every email and notification link built by `lib/routes.ts` | no |
| 2 · Supplier | 8 | the 52 supplier screens open on top, one PR per tab (Clients 20 · Shop 29 · Service cards 13 · Portfolio and Today) · one look for links with a code · one receipt look · fewer "Are you sure?" | no (approved five tabs) |
| 3 · Host and user | 11 | the 71 host screens open on top, one PR per tab (the preview builder is doing the first) · Documents · one start-an-event flow · one chat · one sign-in door · one editor per thing · the guest Event Hub's panels | the start flow and one chat, if they change how they look |
| 4 · Demos | 3 | the sample event updated · the Papic camera's demo mode · the 3D room in the sample | yes, the sample event |
| 5 · Admin | 2 | finish the forwards and the chains | no |
| Switches | 3 | read the 48 in production · remove the switch where on · list the off ones for the owner | no |
| **Total** | **about 30** | | **about 3 drawings** |

**Time:** the tabs do not share files, so up to 4 builders can work at once (the house limit). At about one PR per builder per working day, including CI and the ship controller's review, that is **about 2 to 3 weeks**; steps 2 and 3 are most of it. The 182 old-look screens take the house look inside the same PRs, which is why they add little time.
**Running cost:** GitHub CI is free; production publishes are already batched every 2 hours; each preview link is one paid Vercel build (one per area for the owner to try, so about 4). Model usage is the other cost; this report does not price it.
