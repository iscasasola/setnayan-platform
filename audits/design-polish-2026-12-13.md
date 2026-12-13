# Design polish audit, 13 Dec 2026

> The 17 polish rules the owner made part of the template (DESIGN.md § "Polish checklist"). For each: where the app
> stands, the worst offenders, what PR `claude/design-polish-checklist` fixed, and what is left.
> Counts are from `origin/main` @ `5cf78ceeb` plus this PR, `apps/web/{app,components,lib}`, tests, `app/dev/**` and
> `*.lab.tsx` excluded (house rule D 17). **Never trust a count here as current: run the guard or the grep again.**
>
> Constraint honoured: first real event 18 Dec (`cale-ice`). No page was restyled and no flow on the guest Event
> Hub, supplier claim or scanner, sign-in or checkout was changed. This PR is docs, shared pieces and guards.

## Summary

| # | Rule | State | Held by a guard? | This PR |
|---|---|---|---|---|
| 1 | Fewer alignment lines | Mostly met on house pieces; drift on hand-made pages | No (by eye) | Checklist line only |
| 2 | Meta tags + preview image | 47 pages set `openGraph`; root layout has the brand card fallback. `/i/[slug]` has a title only | No | Checklist line only |
| 3 | Motion ≥ 24 fps | Tokens exist; 30 `transition-all`, 43 layout-property transitions, 294 `requestAnimationFrame` | `lint:motion-raw` (timings only) | Checklist line only |
| 4 | One hue per family | Met in tokens (`--color-*` + `/alpha` + numbered steps); broken wherever a raw hex sits | Indirectly, `lint:raw-hex` | Checklist line |
| 5 | Buttons on one line | **Met** by `ActionButton` (`.ab { white-space: nowrap }`); legacy `.button-primary` / `.btn` do not hold it | No | Verified (screens below) |
| 6 | Eased gradients | 692 gradient uses; most are decorative and already banned by DESIGN rule 1 | No | Checklist line only |
| 7 | Slashed zeros | **Not met before:** no shipped face drew a slashed zero except DM Mono, and nothing used it for IDs | No | **`.sn-code` + `code/kbd/samp`** |
| 8 | Fade overlap as a group | Not measured app-wide; avatar stacks fade per child in places | No | Checklist line only |
| 9 | Highlights stick out | Met by `PillSelector` / `PickMenu` / switch; hand-made tabs vary | No | Checklist line only |
| 10 | Use the design system | 8,934 raw hex in 395 files (most in generated art and theme data) | **`lint:raw-hex` (new)** | Ratchet on |
| 11 | Keep the focus ring | Global ring exists (globals A11Y-1); 104 bare `outline-none` in 80 files | **`lint:focus-ring` (new)** | Ratchet on |
| 12 | No sideways scroll at 375 | 17 fixed widths ≥ 380 px in app code | No (e2e only where a spec exists) | Lab checked: `scrollWidth` 375 |
| 13 | No thin small text | 99 light/thin weights, mostly on the Event Hub themes | No | Checklist line only |
| 14 | Urgency in words | ~35 coloured status dots; most sit beside words, not all | No | Checklist line only |
| 15 | svh / dvh, not vh | 61 `vh` full-heights before → **49** after | **`lint:full-height` (new)** | **12 fixed in the shared shell** |
| 16 | Tinted shadows on colour | House shadows are warm (ink hue), but no way to take a surface's hue | No | **`--m-shadow-tint` + `shadow-m-tint`** |
| 17 | Hang the quote marks | No quote component hung its mark | No | **`.sn-hang`, used by `PinnedReviewCard`** |

## Rule by rule

**1 · Alignment lines.** The house pieces (`ActionButton`, `form-row`, `.sn-row`, `PageMasthead`) share one edge.
Drift lives on pages that still hand-nudge (`ml-[3px]`, `-ml-0.5` on icons). Not counted by a guard: a codemod would
guess. Left: fix per page when a page is next touched.

**2 · Meta + preview image.** `app/layout.tsx` sets `openGraph` and `twitter` (the 1200×630 brand card) for every
page. `/` (`app/(hub)/page.tsx`), the Event Hub (`app/[slug]/page.tsx`) and the shop (`app/v/[slug]/page.tsx`) set
their own. **Gap:** `app/i/[slug]/page.tsx` exports `{ title, robots }` only, so a shared supplier invite link
previews the brand card with the brand title. Left: own `openGraph` there (a page change, after 18 Dec). A guard
idea for later: every public route under `app/(shell)`, `app/[slug]`, `app/v`, `app/i` exports `openGraph.images`.

**3 · Motion.** Durations and easings are tokens (`--sn-m-*`, `lint:motion-raw`). Worst offenders for frame rate:
`transition-all` in `app/_components/site-stage/site-stage.tsx` (6), `app/dashboard/[eventId]/story/_components/editorial-editor.tsx` (2);
JS loops in `seating-editor.tsx` (13 rAF) and `launch/_components/scene-canvas-drag.ts`, which are drag handlers
(expected), and `app/_components/award/seal-plaque.tsx` (7). Left: replace `transition-all` with `transition-[transform,opacity]`;
a cheap ratchet on `transition-all` is the next guard.

**4 · One hue.** The colour set is one hue per job with alpha and numbered steps (`docs/design-token-map.md`). Every
break is a raw hex, so `lint:raw-hex` now holds it.

**5 · Buttons on one line.** `ActionButton` holds `white-space: nowrap` and `useFitRow` drops to the icon when a row
runs out of room; the lab shows a five-word label on one line at 375 (all three buttons measure 44 px tall). The
legacy `.button-primary` and `.btn` (globals) can wrap. Not changed here: adding `nowrap` to a legacy button that
today wraps would make it overflow sideways (rule 12) on the pages that still use it, including checkout. Left:
move those pages to `ActionButton` (Phase 8).

**6 · Gradients.** 692 uses. Worst: `app/_components/award/award.module.css` (80), `gift-moment/gift-box.module.css`
(53), `onboarding/wedding/_styles/onboarding.css` (46), `lib/add-ons-catalog.ts` (44), `home/home-reskin.css` (21).
Most are decorative (DESIGN rule 1 already bans them); awards and gift art are product art. Left: the Part I audit
rounds (`audits/part-i-2026-11-23.md`) remove the decorative ones; scrims should read `--sn-scrim`.

**7 · Slashed zeros.** Measured the shipped fonts' glyphs: Hanken Grotesk and Space Mono have **no** `zero` feature
and no slashed glyph (Space Mono's 0 and O are nearly the same shape); only DM Mono draws a slashed zero by default.
`font-variant-numeric: slashed-zero` alone is therefore a no-op in this app. **Fixed:** `.sn-code` (and `code`,
`kbd`, `samp`) = DM Mono + `tabular-nums slashed-zero`. Hanken's figures are already tabular (all digits 560 units).
Left: put `.sn-code` on public IDs, references and promo codes where they are shown (`S89…` IDs, `/pay/[reference]`,
codes in admin); `font-mono` is used 1,303 times and must not be switched globally.

**8 · Group fades.** Not measurable by grep. Left: check avatar stacks (`-space-x-*`) and photo piles when touched.

**9 · Highlights.** Met by the shared choice pieces. Left: hand-made tab rows that mark the active tab with a wash only.

**10 · Design system.** `lint:raw-hex` baseline: 395 files, 8,934 uses. Worst: `lib/print-seal-art.generated.ts`
(1,528, generated art), `app/_components/award/no1-rank-art.ts` (1,261), `lib/color-vocabulary.generated.ts` (716),
`lib/color-names.ts` (278), `award/award.module.css` (214), **`home/home-reskin.css` (182)**, `lib/invite-themes.ts`
(177, couple theme data, allowed), **`onboarding/wedding/_styles/onboarding.css` (155)**, `admin/ugat/_components/ugat-console.css` (105).
Email templates (`lib/email-template.ts`) need hex (mail clients read no CSS variables) and stay in the baseline.
Left: the two bold files are the ones `DESIGN-LANGUAGE-AMENDMENT.md` already names as "will visibly refuse to change".

**11 · Focus ring.** `lint:focus-ring` baseline: 80 files, 104 uses. Worst: `vendor-dashboard/offers/_components/offer-editor.tsx` (5),
`dashboard/[eventId]/vendors/_components/category-search-overlay.tsx` (3), `dashboard/(account)/people/_components/find-or-invite.tsx` (3).
Some are dialog containers focused by script (`tabIndex={-1}`), where no ring is correct; new ones of those use
`Sheet` or carry `// focus-ring-ok: <why>`. `ActionButton` already draws `.ab:focus-visible` (seen in the lab).

**12 · Sideways scroll.** 17 fixed widths ≥ 380 px; worst `app/_components/picked/picked-shell.tsx` (5). The lab
measured `scrollWidth` = viewport at 375 and 1440. Left: walk each, widths become `max-w-*`.

**13 · Thin small text.** 99 light or thin weights. Worst: Event Hub themes (`app/[slug]/_components/dress-code-widget.tsx` 9,
`event-details-styles.tsx` 7, `pahina-masthead.tsx` 6, `our-love-story-styles.tsx` 5). Hanken ships 400–800 only, so
`font-light` on Hanken draws 400; the real thin text is Fraunces 300 on the hub. **Not touched before 18 Dec** (hub).

**14 · Urgency words.** ~35 small coloured dots; most sit beside a status word. Left: audit each dot for a word.

**15 · svh / dvh.** **Fixed in the shared layer (61 → 49):** the one shell `app/_components/frontdoor/front-door.css`
(`.fd` floor, the rail's max/min height, the pinned-bar rail: 9 uses → `dvh`), `app/globals.css` (`.sn-tip`,
`.sn-inspector-panel`, the card inspector: 3 → `dvh`), `vendor-dashboard/_components/supplier-frame.css` (the
pane, → `dvh`), and the supplier layout's ground `min-h-screen` → `min-h-svh`. On a desktop `dvh` = `vh`, so wide
screens do not move; on a phone the floors now stop at the visible screen. Left (49, in the baseline): the Event Hub
(`[slug]/venue/page.tsx` 3), the Papic guest camera (`papic-guest-capture.tsx` 3), the wall and live screens
(projector screens, low risk), `onboarding.css`, `ugat-console.css`. The hub and camera wait until after 18 Dec.

**16 · Tinted shadows.** Light shadows were already ink-tinted (`rgba(30,26,18,…)`), not grey. **Added**
`--m-shadow-tint` (light and dark) reading `--m-shadow-hue`, and the Tailwind key `shadow-m-tint`. Used nowhere in
product yet (no restyle in this PR). Left: floating pieces on a coloured band (the hero band's floating button).

**17 · Hanging quotes.** **Added** `.sn-hang` (a negative start margin on the opening mark; one rule, the same in
every browser rather than Safari-only `hanging-punctuation`) and used it in the shop's `PinnedReviewCard`
(`app/v/[slug]/_components/pinned-review-card.tsx`). Left: the review thanks (`review/_components/review-thanks.tsx`),
the admin request card, and the Event Hub editorial quotes (after 18 Dec).

## Suggested order

1. After 18 Dec: rule 15 on the Event Hub and Papic camera (`[slug]/venue`, `papic-guest-capture.tsx`); rule 13 on the hub themes.
2. Rule 7: `.sn-code` on every shown public ID, reference and code (one shared ID piece, then its uses).
3. Rule 2: `/i/[slug]` own preview; then a guard that every public route exports `openGraph.images`.
4. Rule 3: a `transition-all` ratchet, then replace the 30 uses.
5. Rule 11: walk the 104 bare removals (worst files first); most are one-word deletions.
6. Rule 10: `home-reskin.css` and `onboarding.css` (already named blockers for the design language).
7. Rules 5, 12: move legacy `.button-primary` / `.btn` pages to `ActionButton`; widths to `max-w-*`.
8. By eye, as pages are touched: 1, 6, 8, 9, 14, 16, 17.

Proof: `build-sessions/shots-design-polish/polish-lab-{375,1440}-{light,dark}.png` (the lab `/dev/polish-lab`).
