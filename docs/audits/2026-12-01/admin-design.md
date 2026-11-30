# Admin design audit: every `/admin` route against the house design standard

**Date:** 1 Dec 2026 · **Read from:** `origin/main` @ `33d4dcde0f` (a fresh worktree; nothing was read from `~`) · **Read-only:** no app code was changed.

**Why:** owner, 1 Dec 2026: *"have you checked the admin? A lot of the pages are not optimized to our design"*.

**Yardstick:** `HOUSE_DESIGN_STANDARD_2026-11-20.md` (the `house-design-standard` skill), Parts A–K.

**What this adds to #8417:** the 27 Nov whole-app audit (`docs/audits/2026-11-27/themes-design.md`, PR #8417, still open) counted colour and type debt per folder. This audit covers what it did not:
- **behaviour:** controls, modals, tables, loading, empty and failed reads, press size;
- **shape:** Part I3 KPI rows, H3 side stripes;
- **speed:** read waterfalls;
- **dark readiness.**

Colour counts appear here only where they block monochrome or dark.

> ⚠ **NOT RENDERED YET.** Section 5 explains why. Every finding here comes from reading the code. An admin sign-in was requested from the controller on 1 Dec; when it arrives, the top offenders get 390 px light screenshots, added to §3.

---

## 1 · Verdict

**The admin skeleton is already on standard; the drift sits in the old surfaces inside it.** Previous rounds fixed most of what the owner's sentence would suggest:

| Standard point | State on `main` | Held by |
|---|---|---|
| One table (ConsoleTable) | **55 uses**; only 2 hand `<table>`s left (`compliance/data-sheet`, `ugat-console`) | `admin-console-is-one-table.test.ts` |
| Pages start at content (no title row) | **0 visible `<h1>`** in `app/admin` | `admin-page-starts-at-its-content.test.ts` |
| One backdrop (K3) | every admin modal uses `OverlayBackdrop` / `useModalA11y`; **0 hand scrims** | `lib/one-backdrop-everywhere.test.ts` (no admin rows in its baseline) |
| No `confirm()` / `alert()` | **0** | — |
| Monochrome look | token scope in `admin-look.css` | `the-admin-look-is-monochrome.test.ts` |
| Honest failed reads | **66 `ReadFailed`** + ConsoleTable's `readError` | `admin-reads-say-couldnt-read.test.ts` and others |
| Raw "Loading…" | **2** left | — |

**What is still off, ranked by what the owner sees:**

1. **Colour by value bypasses the monochrome look.** That colour is not a style nit: the admin look is a token remap (`admin-look.css`), so every raw hex, `bg-white` or `bg-sky-100` paints straight through it. The page is grey, but the tool inside it is still blue, green or gold. Counts: 273 hex · 189 palette classes · 106 `bg-white`. The colour is concentrated in `ugat` (102 hex), `connection-logs` (55 hex), `integrations` (51 palette), `website-media` (45 palette) and `_components` (44 hex, mostly the command palette).
2. **Equal KPI tile rows (Part I3, "one hero metric")** in 7 surfaces through the shared `KpiStatCard`: Admin totals (8 tiles), Disputes, Demo suppliers, Discount codes, Referrals, Storytellers, Ugat Brain. App performance's overview adds a 7-across grid (`grid-cols-2 sm:grid-cols-4 xl:grid-cols-7`). **This changes page shape, so it needs a drawing.**
3. **Old buttons.** 63 legacy `.button-*` classes in 31 files sit beside 204 `ActionButton`s, so one page draws two button families. The worst are Studio (23: social queue, Facebook ads), App performance (6), Settings (6), Verify (5) and the supplier plan page (3).
4. **Off-scale type and spacing.** 1,244 `text-[Npx]` and ~1,150 off-scale spacing classes (`p-5`, `gap-1.5`, `py-0.5` …), spread across Categories (309), Studio (202), Pricing (163), App performance (158) and `_components` (151).
5. **Speed (G2: one batched read).** `users/[userId]` runs **15 reads one after another with no `Promise.all`**. `events/[eventId]` runs 8 in a row, `verify` 13, `payments` 8, `booking-fees` and `vendor-partnerships` 5 each. These are the slowest admin opens by construction.
6. **Reads that drop their error (Law 7).** `vendors/[vendorProfileId]/team` and `/edit` destructure `{ data }` and never look at `error`; a refused read renders as "none". `verify/page.tsx` has 7 bare `{ data }` reads and `reviews` 3. These need checking one by one; some feed counts only.
7. **Nine raw `<select>`s** where `FieldPick` / `PickMenu` is the house dropdown:
   - `accounts` users, suppliers and venues surfaces;
   - App performance overview;
   - `approvals`;
   - Categories `ask-prefill` and `prepared-job-card`;
   - `integrations`;
   - Reveal studio;
   - the supplier plan page;
   - `venue-form`.
8. **Under-44 px presses.** 17 found:
   - `h-9` buttons in the social queue and the overview;
   - `py-1` pill links in the supplier list and the connection log;
   - `min-h-8` in the category panel kit;
   - the urgency pills in `layout.tsx`.
9. **Side stripes (H3 ban):** `border-l-2`/`-4` notes in `budget-planner` (×2), `force-majeure`, `queues/request-card-view` and `demo-vendors-surface`.
10. **Spinners instead of the house busy state:** `Loader2 animate-spin` in demo suppliers (×4), Pakanta, secrets and spotlight awards. App performance overview also draws its own `animate-pulse` tiles instead of `Sk`.
11. **Dark: admin has none.** Dark tokens are written in `admin-look.css`, but `/admin` is not on `DARK_READY`, by rule (guard 6). Items 1 and 4 must be cleared before it can be. **Owner call.**
12. **Loading skeletons are generic.** 51 `loading.tsx` files, all stock templates (22 Table · 12 List · 9 Form · 4 Grid · 2 Detail · 2 Feed); the other ~67 pages fall back to the root `ListPageSkeleton`. Whether each one mirrors its loaded layout (F1) can only be judged by rendering.

---

## 2 · How it was measured

- `admin-design-scan.mjs` (in this folder) walks `apps/web/app/admin/**`. It skips tests and strips comments.
- It counts, per top-level folder:
  - shared components: ConsoleTable, PickMenu/FieldPick, OverlayBackdrop, ReadFailed, ActionButton;
  - hand-made versions: `<table>`, `<select>`, `fixed inset-0` scrims, `role="dialog"`;
  - `Loading…` text, spinners and pulses;
  - `text-[Npx]` and off-scale spacing;
  - raw hex, palette classes, `bg-white` and `dark:`;
  - `.from(` reads against `Promise.all` in `page.tsx`.
- To re-run it, from `apps/web`: `node ../../docs/audits/2026-12-01/admin-design-scan.mjs app/admin /tmp/out.json`.
- The under-44 px presses, waterfalls, dropped errors, KPI rows and side stripes were each confirmed by opening the file. The greps are listed in §6.
- **Scope:** 118 `page.tsx` files in 126 route folders, scored as 97 top-level areas.
  - Fifteen top-level `page.tsx` files are redirects into a tab (for example `connection-logs` → App performance › Connection logs).
  - Where the folder still holds the live component, the area is scored on that component, because that is what renders inside the tab.

**Score (0–3, 3 = on standard):**
- Start at 3.
- −1 for colour by value > 15 (blocks monochrome and dark).
- −1 for any behaviour or shape gap (select, hand table, legacy buttons, "Loading…", spinner, < 44 px, dropped error, waterfall, KPI row, side stripe); −1 more at three or more such gaps.
- −1 for off-scale type and spacing > 60.
- Floor 0. A redirect stub with no live component scores "—".

**Distribution:** 0 → 6 areas · 1 → 6 · 2 → 20 · 3 → 55 · stubs → 10.

---

## 3 · Top offenders

Screenshots will be added once an admin sign-in is available (§5).

| # | Area | Score | Why it is top |
|---|---|:---:|---|
| 1 | `/admin/studio` (social queue, Facebook ads, discount codes, referrals, storytellers) | 0 | 23 legacy buttons; two `h-9` presses; three KPI rows; 202 off-scale; a `text-[…]`-sized `animate-pulse` placeholder in `social-queue-one-post` |
| 2 | `/admin/app-performance` | 0 | 7-across tile grid and an 8-tile Admin totals (I3); hand `animate-pulse` tiles; a raw `<select>`; 6 legacy buttons; 158 off-scale |
| 3 | `/admin/ugat` | 0 | `ugat-console.css` has 101 raw hex, so the graph ignores monochrome and dark; a hand `<table class="ug-etable">`; a bare "Loading…" (`ugat-console.tsx`); Brain KPI tiles |
| 4 | `/admin/accounts` | 0 | three raw `<select>` filters; `py-1` badge-links under 44 px; a demo-supplier `border-l-4` stripe plus a KPI row |
| 5 | `/admin/verify` | 0 | 13 sequential reads; 7 bare `{ data }` reads; 5 legacy buttons; 73 off-scale |
| 6 | `/admin/_components` (command palette) | 0 | 42 `text-[px]` and 44 hex in `admin-command-palette.tsx`, which is the one admin surface every page opens |
| 7 | `/admin/users/[userId]` | 2 | **15 reads in a row**, the slowest admin page by construction |
| 8 | `/admin/categories` | 1 | 309 off-scale (`four-level-map.tsx` 55 spacing alone); two raw `<select>`s; `pendingLabel="Loading…"` on a save |
| 9 | `/admin/connection-logs` (inside App performance) | 1 | 55 hex: gold `#A9834B` borders and fills, against `admin-gold-is-not-text`'s spirit; three under-44 pills |
| 10 | `/admin/integrations` | 1 | 51 palette classes (green/red/amber state chips) bypass monochrome; a raw `<select>` |

---

## 4 · Fix groups (no file is in two groups; each is sized for one builder)

**Mechanical** = swap to a shared component or token, with the same page shape, straight to a PR. **Drawing** = it changes a page's shape, so it needs a Fable drawing and the owner's OK first.

Every group also fixes its own areas' `loading.tsx` where the render (§5) shows a mismatch.

| Group | Type | Files (globs; exclusions noted) | Work |
|---|---|---|---|
| **A · Studio** | Mechanical | `app/admin/studio/**`, `moodboard-library/**`, `reveal-studio/**`, `hub-music/**`, `spotlight-awards/**`; **excluding** the 3 KPI surfaces in group H | 27 legacy buttons → `ActionButton` (one main per scope, K1) · the reveal-studio `<select>` → `PickMenu` · `h-9` presses → 44 · spinners → ActionButton busy state · the social-queue `animate-pulse` line → `Sk` · type and spacing to scale · colour to tokens |
| **B · Categories** | Mechanical | `app/admin/categories/**` | 309 off-scale → `text-sn-*` / `gap-sn-*` · two `<select>`s → `FieldPick` · `pendingLabel="Loading…"` → the step's name ("Saving…") · `panel-kit` `min-h-8` → 44 |
| **C · People records** | Mechanical + speed | `app/admin/accounts/**` (**excluding** `demo-vendors-surface.tsx` → H), `users/**`, `vendors/**`, `venues/**`, `events/**` | `users/[userId]` 15 reads → one `Promise.all` · `events/[eventId]` 8 → batched · `vendors/[id]/team` and `/edit` read errors → `ReadFailed` · 5 raw `<select>`s → `FieldPick` · legacy buttons → `ActionButton` · `py-1` badge-links → 44 |
| **D · Money** | Mechanical + speed | `verify/**`, `payments/**`, `pricing/**`, `booking-fees/**`, `reviews/**`, `completions/**`, `subscriptions/**`, `gifts/**`, `payouts/**`, `vendor-partnerships/**`, `pax-changes/**` | `verify` 13 sequential and 7 bare reads → batched and honest · `payments`, `booking-fees`, `vendor-partnerships`, `pax-changes` waterfalls → `Promise.all` · `reviews` bare reads → `ReadFailed` · `payments/_components/desk.tsx` and `pricing/catalog-editor.tsx` type to scale · legacy buttons → `ActionButton` |
| **E · Diagnostics colour** | Mechanical | `ugat/**` (**excluding** `brain-surface.tsx` → H), `connection-logs/**`, `integrations/**`, `website-media/**`, `editorial-review/**` | `ugat-console.css` 101 hex → `--color-*` tokens (same look, now monochrome- and dark-able) · `ug-etable` → `ConsoleTable` · "Loading…" → `Ghost` · connection-log gold → tokens, pills to 44 · `integrations` palette chips → the status pill (dot + word) · the `integrations` `<select>` → `FieldPick` |
| **F · Performance + settings** | Mechanical | `app-performance/**` (**excluding** `admin-totals-surface.tsx` and `overview-surface.tsx` → H), `settings/**`, `secrets/**`, `demo-vendors/**`, `pakanta/**` | `Loader2` spinners → ActionButton busy · 11 legacy buttons → `ActionButton` · `sentry-smoke-test-button` `py-1.5` → 44 · type to scale |
| **G · Shell + shared kit** | Mechanical | `app/admin/_components/**` (**excluding** `kpi-stat-card.tsx` → H), `app/admin/layout.tsx`, `page.tsx`, `loading.tsx`, `template.tsx`, `_apple-secret-reminder.tsx`, `_email-delivery-strip.tsx` | command palette: 42 `text-[px]` and 44 hex → tokens · `layout.tsx` urgency pills → 44 press (`sn-hit`) |
| **H · One hero metric** | **Drawing** | `_components/kpi-stat-card.tsx`, `app-performance/_surfaces/admin-totals-surface.tsx`, `app-performance/_surfaces/overview-surface.tsx` (whole file: its tile grid, hand pulse tiles → `Sk`, raw `<select>` → `FieldPick`, `h-9` button), `disputes/page.tsx`, `accounts/_surfaces/demo-vendors-surface.tsx`, `studio/_surfaces/{discount-codes,referrals,storytellers}-surface.tsx`, `ugat/_surfaces/brain-surface.tsx` | Part I3: one large number at the top, the rest in one quiet hairline row. Draw one admin template on Fable (Now beside Proposed, light only, since admin is light today), then apply it to the 7 surfaces plus the overview grid. Also removes the demo-vendors side stripe |
| **I · Long tail** | Mechanical | `budget-planner/**`, `force-majeure/**`, `queues/**`, `approvals/**`, `compliance/**`, `user-reports/**`, `repost-watch/**`, `work/**`, `money/**`, `disputes/_components/**`, `data-privacy/**`, `fraud/**`, `chat-flags/**`, `integrity-watch/**`, `corrections/**`, `event-deletions/**`, `account-deletions/**` | side stripes → the shared notice (tint + word, no stripe) · the `approvals` `<select>` → `FieldPick` · `compliance/data-sheet` `<table>` → `ConsoleTable` · `budget-planner` 34 `text-[px]` → scale · `user-reports` and `approvals` `bg-white` → tokens |
| **J · Admin dark** | **Owner call + drawing** | `lib/appearance.ts` (`DARK_READY`) and the guard's step 6 only | After groups A–I have landed: owner decides "admin goes dark"; Fable draws dark frames of 3 admin screens (monochrome, top-block glow per K2); then the sweep and 390 px dark proofs, and `/admin` joins `DARK_READY` |

**Order:** first G (every page shows the palette and shell), then C and D (speed and honest reads that admins feel daily), then A, E and F (colour and buttons), then B and I (scale debt), then H once the drawing is approved, and J last. Groups A–G and I can run in parallel because their files do not overlap. H's files are carved out of A, C, E and F above, so H can also run any time after its drawing is approved.

---

## 5 · Not verified (said plainly)

- **No admin page was rendered.**
  - The browser pane is signed in to a non-admin account (`/admin` → `/dashboard?hub=1`).
  - A sign-in was requested from the controller. Until it comes, press sizes, skeleton parity and real spacing are code-read, not seen.
  - Top offenders §3 #1–#6 are the first pages to shoot at 390 px.
- **Under-44 detection is a heuristic.** It matches `h-5…h-9`, `py-0…py-1` and `min-h-[2-3]x` on `<button>`, `<Link>` and `<a>` tags without a halo class. Buttons sized by a shared CSS class are not seen.
- **"Read drops its error"** flags `{ data } = await` with no `error` read in the file. Some of these feed only an optional count. Each needs a look before it is fixed.
- **Waterfall counts** are `= await <client>.from/rpc` lines outside `Promise.all`. Dependent reads (B needs A's ids) cannot be fully batched.
- **Colour counts include legitimate colour**: `/admin/colours` shows swatches and is exempt; chart series may be intentional.

---

## 6 · Re-measure (anchors, not numbers)

```bash
# from apps/web on a fresh origin/main worktree
git grep -n "<select\b" -- app/admin ':!*.test.ts'                       # raw selects
git grep -n "<table\b" -- app/admin ':!*.test.ts'                        # hand tables
git grep -cE "button-(primary|secondary|ghost|danger|outline)" -- app/admin ':!*.test.ts'
git grep -nE "Loading(…|\.\.\.)" -- app/admin ':!*.test.ts'
git grep -nE "animate-(pulse|spin)" -- app/admin ':!*.test.ts'
git grep -l "<KpiStatCard" -- app/admin                                  # Part I3 rows
git grep -nE "border-l-(2|4)" -- app/admin ':!*.test.ts'                 # side stripes
grep -cE "=\s*await\s+admin" "app/admin/users/[userId]/page.tsx"          # the waterfall
grep -n "admin" lib/appearance.ts                                        # dark ready-list
```

---

## 7 · Every route

Sorted worst first. Columns: files in the area; `page.tsx` count; own `loading.tsx` count; then use counts of the shared ConsoleTable, PickMenu/FieldPick and ReadFailed.

| Route | Files | Pages | `loading.tsx` | ConsoleTable | PickMenu | ReadFailed | Score | What the scan found |
|---|---:|---:|---:|---:|---:|---:|:---:|---|
| `/admin/_components` | 34 | 0 | 0 | 0 | 2 | 0 | **0** | <44px press ×1 · colour by value ×45 · off-scale type/space ×151 |
| `/admin/app-performance` | 31 | 1 | 1 | 9 | 0 | 9 | **0** | raw `<select>` · legacy .button-* ×6 · spinner/pulse ×3 · <44px press ×1 · equal KPI tiles (Part I3) · off-scale type/space ×158 |
| `/admin/studio` | 23 | 1 | 1 | 6 | 5 | 12 | **0** | legacy .button-* ×23 · spinner/pulse ×2 · equal KPI tiles (Part I3) · colour by value ×25 · off-scale type/space ×202 |
| `/admin/accounts` | 11 | 1 | 1 | 6 | 0 | 1 | **0** | raw `<select>` · legacy .button-* ×4 · equal KPI tiles (Part I3) · side stripe (H3) · off-scale type/space ×76 |
| `/admin/ugat` | 10 | 2 | 1 | 0 | 0 | 1 | **0** | hand table · legacy .button-* ×1 · "Loading…" text · <44px press ×1 · equal KPI tiles (Part I3) · colour by value ×104 |
| `/admin/verify` | 7 | 1 | 1 | 0 | 0 | 0 | **0** | legacy .button-* ×5 · read drops its error · read waterfall · off-scale type/space ×73 |
| `/admin/categories` | 58 | 3 | 2 | 0 | 27 | 0 | **1** | raw `<select>` · "Loading…" text · off-scale type/space ×309 |
| `/admin/payments` | 19 | 2 | 1 | 1 | 2 | 0 | **1** | read waterfall · off-scale type/space ×87 |
| `/admin/settings` | 17 | 3 | 1 | 1 | 1 | 0 | **1** | legacy .button-* ×6 · <44px press ×1 · off-scale type/space ×111 |
| `/admin/vendors` | 15 | 5 | 2 | 2 | 2 | 1 | **1** | raw `<select>` · legacy .button-* ×5 · read drops its error |
| `/admin/integrations` | 8 | 1 | 0 | 0 | 0 | 0 | **1** | raw `<select>` · colour by value ×63 |
| `/admin/connection-logs` | 3 | 1 | 0 | 0 | 0 | 0 | **1** | <44px press ×3 · colour by value ×66 |
| `/admin/pricing` | 23 | 1 | 1 | 2 | 3 | 8 | **2** | off-scale type/space ×163 |
| `/admin/venues` | 9 | 3 | 3 | 0 | 0 | 1 | **2** | raw `<select>` · legacy .button-* ×2 |
| `/admin/demo-vendors` | 8 | 3 | 3 | 1 | 0 | 1 | **2** | spinner/pulse ×4 |
| `/admin/disputes` | 8 | 1 | 1 | 1 | 3 | 0 | **2** | legacy .button-* ×3 · equal KPI tiles (Part I3) |
| `/admin/queues` | 8 | 1 | 1 | 0 | 0 | 0 | **2** | side stripe (H3) |
| `/admin/users` | 8 | 2 | 1 | 0 | 0 | 10 | **2** | legacy .button-* ×1 · read waterfall |
| `/admin/booking-fees` | 5 | 1 | 0 | 0 | 1 | 0 | **2** | read waterfall |
| `/admin/events` | 5 | 2 | 1 | 1 | 0 | 0 | **2** | read waterfall |
| `/admin/force-majeure` | 5 | 2 | 2 | 1 | 1 | 2 | **2** | side stripe (H3) |
| `/admin/compliance` | 4 | 2 | 0 | 2 | 0 | 0 | **2** | hand table |
| `/admin/reveal-studio` | 4 | 1 | 0 | 0 | 0 | 0 | **2** | raw `<select>` · <44px press ×1 |
| `/admin/reviews` | 4 | 1 | 1 | 0 | 1 | 3 | **2** | read drops its error · read waterfall |
| `/admin/website-media` | 4 | 1 | 0 | 1 | 0 | 0 | **2** | colour by value ×47 |
| `/admin/approvals` | 3 | 1 | 0 | 1 | 0 | 0 | **2** | raw `<select>` |
| `/admin/budget-planner` | 3 | 1 | 1 | 1 | 1 | 0 | **2** | side stripe (H3) |
| `/admin/editorial-review` | 3 | 2 | 0 | 0 | 0 | 2 | **2** | colour by value ×17 |
| `/admin/hub-music` | 3 | 1 | 0 | 1 | 1 | 0 | **2** | legacy .button-* ×4 |
| `/admin/spotlight-awards` | 3 | 1 | 0 | 0 | 0 | 0 | **2** | spinner/pulse ×2 |
| `/admin/vendor-partnerships` | 3 | 1 | 1 | 1 | 3 | 0 | **2** | read waterfall |
| `/admin/pax-changes` | 1 | 1 | 0 | 1 | 0 | 0 | **2** | read waterfall |
| `/admin/gifts` | 10 | 1 | 0 | 7 | 2 | 5 | **3** | legacy .button-* ×1 |
| `/admin/discount-codes` | 9 | 3 | 3 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/data-privacy` | 8 | 1 | 0 | 0 | 0 | 3 | **3** | clean by scan |
| `/admin/work` | 7 | 1 | 1 | 0 | 2 | 0 | **3** | clean by scan |
| `/admin/` | 7 | 1 | 1 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/money` | 6 | 1 | 1 | 1 | 0 | 0 | **3** | clean by scan |
| `/admin/moodboard-library` | 6 | 1 | 1 | 0 | 2 | 0 | **3** | clean by scan |
| `/admin/payouts` | 6 | 1 | 1 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/secrets` | 6 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/colours` | 5 | 1 | 0 | 0 | 2 | 0 | **3** | clean by scan |
| `/admin/help` | 5 | 2 | 1 | 0 | 1 | 0 | **3** | clean by scan |
| `/admin/papic-storage` | 5 | 1 | 0 | 2 | 0 | 0 | **3** | clean by scan |
| `/admin/directory` | 4 | 1 | 1 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/repost-watch` | 4 | 1 | 0 | 0 | 2 | 1 | **3** | clean by scan |
| `/admin/team` | 4 | 1 | 1 | 0 | 1 | 0 | **3** | clean by scan |
| `/admin/account-deletions` | 3 | 1 | 1 | 1 | 0 | 0 | **3** | clean by scan |
| `/admin/ask` | 3 | 1 | 1 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/background-videos` | 3 | 1 | 0 | 0 | 0 | 1 | **3** | clean by scan |
| `/admin/business` | 3 | 1 | 1 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/completions` | 3 | 1 | 1 | 1 | 0 | 1 | **3** | legacy .button-* ×2 |
| `/admin/fraud` | 3 | 1 | 0 | 1 | 0 | 0 | **3** | clean by scan |
| `/admin/launch-offer` | 3 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/offers` | 3 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/pakanta` | 3 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/payment-options` | 3 | 1 | 1 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/search-memory` | 3 | 1 | 0 | 1 | 1 | 0 | **3** | clean by scan |
| `/admin/social-queue` | 3 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/songs` | 3 | 1 | 1 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/vendor-recommendations` | 3 | 1 | 0 | 0 | 2 | 2 | **3** | clean by scan |
| `/admin/verification-docs` | 3 | 1 | 1 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/website` | 3 | 1 | 1 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/admin-log` | 2 | 1 | 1 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/catalogue` | 2 | 1 | 1 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/chat-flags` | 2 | 1 | 0 | 0 | 1 | 0 | **3** | clean by scan |
| `/admin/corrections` | 2 | 1 | 0 | 0 | 1 | 1 | **3** | clean by scan |
| `/admin/demand` | 2 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/event-deletions` | 2 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/founder-seats` | 2 | 1 | 0 | 0 | 0 | 1 | **3** | clean by scan |
| `/admin/growth` | 2 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/integrity-watch` | 2 | 1 | 0 | 0 | 1 | 0 | **3** | clean by scan |
| `/admin/journal-spotlights` | 2 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/live-studio-channels` | 2 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/more` | 2 | 1 | 1 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/onboarding` | 2 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/price-bands` | 2 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/real-stories` | 2 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/recaps` | 2 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/receipts` | 2 | 1 | 1 | 1 | 0 | 0 | **3** | clean by scan |
| `/admin/referrals` | 2 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/subscriptions` | 2 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/switches` | 2 | 1 | 1 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/user-reports` | 2 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/email-delivery` | 1 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/funnels` | 1 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/intelligence` | 1 | 1 | 0 | 0 | 0 | 0 | **3** | clean by scan |
| `/admin/menus` | 3 | 1 | 0 | 0 | 0 | 0 | **—** | redirect stub (folded into a tab) |
| `/admin/offline` | 3 | 1 | 0 | 1 | 0 | 0 | **—** | redirect stub (folded into a tab) |
| `/admin/addons` | 2 | 1 | 0 | 0 | 0 | 0 | **—** | redirect stub (folded into a tab) |
| `/admin/npc-readiness` | 2 | 1 | 0 | 0 | 0 | 0 | **—** | redirect stub (folded into a tab) |
| `/admin/operations-hiring` | 2 | 1 | 0 | 0 | 0 | 0 | **—** | redirect stub (folded into a tab) |
| `/admin/brain` | 1 | 1 | 0 | 0 | 0 | 0 | **—** | redirect stub (folded into a tab) |
| `/admin/insights` | 1 | 1 | 0 | 0 | 0 | 0 | **—** | redirect stub (folded into a tab) |
| `/admin/notifications` | 1 | 1 | 0 | 0 | 0 | 0 | **—** | redirect stub (folded into a tab) |
| `/admin/patiktok` | 1 | 1 | 0 | 0 | 0 | 0 | **—** | redirect stub (folded into a tab) |
| `/admin/seo` | 1 | 1 | 0 | 0 | 0 | 0 | **—** | redirect stub (folded into a tab) |
