# DESIGN.md: the design master

> **This repo holds the master copy of the design rules** (owner, 6 Dec 2026, DECISION_LOG controller row, ruling 3:
> *"This repo becomes the MASTER copy of the design rules (`DESIGN.md` + tokens), with the specs file pointing to it."*).
> **Values** live in [`design/design-tokens.json`](design/design-tokens.json) (W3C DTCG; light is `$value`, dark is
> `$extensions.com.setnayan.dark`) and run in `apps/web/app/globals.css`. Today the JSON mirrors `globals.css` value for
> value, except where a ruling is ahead of the code (marked `shipped`). Generating `globals.css` from the JSON is a later
> step (consolidation Phase 5).
>
> **What still lives in the corpus.** The long prose of `HOUSE_DESIGN_STANDARD_2026-11-20.md` (behaviour, motion map,
> loading, speed, process, Parts K1–K5), `MOTION_STANDARD_2026-11-18.md` and `DARK_MODE_STANDARD_2026-11-20.md` still
> live in the specs corpus. Read them there. Where one of them and this file disagree, **this file wins**, and the corpus
> file is fixed to match.

## The five rules: no generic "AI look"

Every screen, sheet, modal and component follows these five rules. A break is a defect, not a style choice.

1. **No decorative gradients** on headers, buttons, backgrounds or chart fills, and never purple-to-blue. One flat accent, only for the main action, the active state and the one key number.
2. **No icon tiles** (a coloured pastel box behind an icon). Icons are monochrome and appear only where they do a job.
3. **One hero metric.** Never a row of 3–4 equal KPI cards with repeated green % badges. One number large; the rest smaller and quieter.
4. **Hairlines, not shadows.** 1 px hairline on static cards, inputs, badges and charts. Shadows only on floating overlays (modal, sheet, dropdown, popover, tooltip, floating button). Radius 4 for badges and inputs, 12 for cards, 22 for sheets; a search, chat or compose pill with its buttons inside stays a full pill.
5. **Exact words and numbers.** No filler ("Welcome back, X 👋", "+12.5% from last month"). Name the exact period. `tabular-nums` on every number. A small sparkline beats a row of % pills. Never show a comparison the app cannot compute.

Where the work stands: [`audits/part-i-2026-11-23.md`](audits/part-i-2026-11-23.md) maps every known break by area and the fix rounds.

## The scales (values in `design/design-tokens.json`)

Use a token by its job. Never type the value.

| Scale | CSS variable | In `design-tokens.json` |
|---|---|---|
| Colour, by job | `--color-*` ("THE ONE COLOUR SET, BY JOB" in `globals.css`) | `color.*`, light and dark paired |
| Type | `--sn-fs-*` (Tailwind `text-sn-*`) | `fontSize.*`: 11 steps, one 30 px title |
| Space | `--sn-space-1…5` (Tailwind `p-sn-*`, `gap-sn-*`) | `space.*` |
| Radius | `--m-r-*` | `radius.*` |
| Motion | `--sn-m-*` | `duration.*` (5 speeds, 1 loop, the waits), `easing.*` (Settle, Spring) |
| Layers | `--sn-z-*` | `zIndex.*` |
| Scrim | `--sn-scrim` | `scrim` |

The pieces that draw with them are in [`CLAUDE.md`](CLAUDE.md) § 3 (one of each). The full token-by-job map and the
measured contrast ratios are in [`docs/design-token-map.md`](docs/design-token-map.md).

## Where the standards disagreed: settled here

The Fable drawing session of 6 Dec listed 11 places where the standards disagree (corpus DECISION_LOG, 6 Dec,
"FOUND WHILE DRAWING (not rulings): WHERE THE STANDARDS DISAGREE"). Each is settled below **only where a written ruling
already decides it**. The rest wait for the controller (next section). Nothing here moves a pixel: where the code is
behind a ruling, the gap is named and is fixed in the fix-once pieces (consolidation Phase 5).

| # | The disagreement | Settled as | The written ruling | Code today |
|---|---|---|---|---|
| 1 | Press: `MOTION_STANDARD` § 4 row 1 (and § 4 rows 16, 19, § 5 row 35) still say 120 ms in / 700 ms out, "dims to 70 %". | **Press in Tap 100 to scale 0.97, back in Release 280 on Spring.** No dim. | `MOTION_STANDARD` § 0, which replaced § 4 (the stale rows were never re-typed); HOUSE D1 and E3. | Tokens match (`--sn-m-tap` 100, `--sn-m-release` 280, `--sn-m-spring`). The corpus § 4 rows need re-typing. |
| 2 | HOUSE D2 says a `PickMenu` rises as a sheet on a phone; the shipped one does so only in the Maker and Suppliers `booked-where`, and its K3 backdrop is opt-in. | **A `PickMenu` rises as a sheet on a phone and always draws the shared backdrop.** | HOUSE D2; HOUSE K3 (owner, 24 Nov: every layer on top dims, blurs and locks what is behind it). | Behind: the sheet and the backdrop are opt-in. |
| 5 | Card radius 12 and a hairline edge vs the shipped `--m-r-md: 14px` and soft lift; `CLAUDE.md` § 3 still lists 14. | **Cards: radius 12, a 1 px hairline, no shadow.** | HOUSE Part I rule 4 (owner, 23 Nov, "outranks anything above that disagrees"); HOUSE B6 (md 12, "was 14 until 23 Nov"). | Behind: `--m-r-md` is 14 (`radius.md` in the tokens file carries `shipped: 14px`). `CLAUDE.md` § 3's "14" is out of date. |
| 6 | HOUSE F3 asks for sample rows marked "Example" on an empty part; the 27 Nov row retired Example previews. | **An empty part is one honest line plus one action. No sample rows.** | DECISION_LOG 27 Nov, R3: "Example previews are retired app-wide" (newer than F3). | Matches (the Example system was deleted in #8423). HOUSE F3 needs re-typing. |
| 8 | The shipped `EmptyState` draws an icon disc and `ErrorState` a 3 px accent top edge. | **Neither: no icon disc, no accent edge.** | HOUSE Part I rules 1–2 (owner, 23 Nov: no icon tiles, no decoration). | Behind: both pieces still draw them. |

## Controller to decide

No written ruling decides these. Each keeps the default the 6 Dec drawings used until the controller (or the owner)
rules. **Nothing here is a ruling.**

| # | The open point | Default used until ruled |
|---|---|---|
| 3 | Are Celebrate takeovers layers under K3 (backdrop, `inert`, tap to close)? | Not drawn either way. |
| 4 | HOUSE § 12 open conflicts #1 (website dark palette), #2 (button height 40 vs 44), #3 (Features "premium pass"), #4 (hero heights), #5 (plan rows built three ways), #7 (easings not unified in shipped CSS). | The "Default until ruled" column of HOUSE § 12, row by row. |
| 7 | When does a sheet stop being a bottom sheet? HOUSE C2 says it becomes a dialog from 640 px; the shipped `Sheet` becomes a right-hand drawer from 1024 (701 on the host side). | As drawn 6 Dec: a bottom sheet on a phone, a right pane or drawer when wide, a small centred box for a confirm. |
| 9 | `HOUSE_TEMPLATES.md` (10 Nov) is stale against motion, Part I and K1–K5, and has no template for confirm, toast, skeleton, form rows, settings, print or admin. | The 25 house-template boards of 6 Dec (corpus, not yet approved). |
| 10 | Long-press hold: the token is 350 ms; the 3 Dec multi-select drawing says "about 0.5 s". | 350 ms (`--sn-m-hold`, `duration.hold`). |
| 11 | "Shop v10" (`spaces_final_screens_2026-11-19.html`) is cited as the public shop page but draws the supplier's own Shop tab. Which drawing is the public shop page? | None named. |

## Polish checklist: 17 rules, checked before `STATUS: ready`

Owner, 13 Dec 2026: these 17 polish rules are part of the template, so every page we build follows them. Each line
says how the rule reads in this system. **A builder walks all 17 on every changed screen before the hand-over**
(`.claude/rules/design-and-wiring.md` § E; the redesign prompts in `build-sessions/`). Where a guard holds a rule it is
named; the rest are checked by eye on the 375 px and 1440 px screenshots. Where the app stands today, and the order to
fix it: [`audits/design-polish-2026-12-13.md`](audits/design-polish-2026-12-13.md).

| # | Rule | How it applies here |
|---|---|---|
| 1 | Fewer alignment lines | One left edge per column. Rows, icons, labels and their numbers share it; spacing only from the 4 · 8 · 12 · 16 · 24 scale (`p-sn-*`, `gap-sn-*`), never a nudge like `ml-[3px]`. A quote's opening mark hangs (rule 17) so the words sit on the edge. |
| 2 | Meta tags and a preview image | Every public page (`/`, the Event Hub `/[slug]`, the shop `app/v/[slug]`, `/i/[slug]`, the supplier pages) exports `metadata` / `generateMetadata` with its own `title`, `description`, `openGraph.images` and `twitter.card: 'summary_large_image'`. The root layout's brand card is the fallback, not the answer. |
| 3 | Motion at 24 fps or more | Move only `transform` and `opacity`, timed by the `--sn-m-*` tokens (5 speeds, 2 easings). No JS loop that writes `width`, `height`, `top` or `left` each frame; no `transition-all`. `components/count.tsx` is the one JS-driven number, and it writes text only. |
| 4 | One hue per colour family | A tint is the same token at a lower alpha (`rgb(var(--color-mulberry) / 0.12)`, `bg-mulberry/10`) or a `color-mix(in srgb, rgb(var(--color-…)) N%, …)` of it, or its numbered step (`--color-mulberry-600`, `-700`). Never a nearby hex picked by eye. |
| 5 | Buttons on one line | `ActionButton` (`.ab`) already holds `white-space: nowrap`. A label is one or two words; when it does not fit, shorten the word or let `useFitRow` drop to the icon. Never let a button wrap; never add `whitespace-normal` to one. |
| 6 | Eased gradients | DESIGN rule 1 still bans decorative gradients. A working one (a scrim over a photo, a fade at a scroll edge) uses the `--sn-scrim` token or at least three stops that ease out, fading to the same colour at alpha 0 (`rgb(var(--color-page) / 0)`), never a two-stop ramp across a large area. |
| 7 | Slashed zeros where 0 and O matter | A code, ref, ID or reference number wears `.sn-code` (DM Mono, the face with a slashed zero, plus `slashed-zero` for its fallback); `<code>`, `<kbd>` and `<samp>` get it for free. `font-mono` (Space Mono) and Hanken draw 0 and O alike: never for an ID. Every amount and count also carries `tabular-nums`. |
| 8 | Fade overlapping things as a group | Put `opacity` (and its transition) on the parent of an avatar stack, a photo pile or an icon over a badge, never on each child, so the overlap never shows through. |
| 9 | Highlights stick out | A selected or active item changes at least two things: the accent fill or ink (`--color-mulberry` / `--color-toggle`) and the weight or a check mark, plus `aria-current` / `aria-pressed` / `aria-selected`. A 5 % wash alone is not a highlight. Use `PillSelector`, `PickMenu` and the switch: they already do this. |
| 10 | Use our design system | Tokens only: `--color-*` by job, `text-sn-*`, `--m-r-*`, `--sn-m-*`, the space scale. **Held by `lint:raw-hex`** (new), `lint:type-scale`, `lint:radius` and `lint:no-card`. |
| 11 | Keep the focus ring | `app/globals.css` (A11Y-1) draws the house ring on every `:focus-visible`. Never `outline-none` unless the same class string puts a visible one back (`focus-visible:ring-2 focus-visible:ring-mulberry`). **Held by `lint:focus-ring`** (new). |
| 12 | Nothing scrolls sideways at 375 px | Flex and grid children that hold text get `min-w-0`; widths are `max-w-*`, never a fixed `w-[Npx]` wider than 343 px; long words and links `break-words`. Check: at 375 px `document.documentElement.scrollWidth` is 375. |
| 13 | No thin small text | Below `text-sn-xl` (17 px) the weight is 400 or more; `font-light`, `font-thin` and `font-extralight` only at `text-sn-3xl` and up. `text-sn-3xs` and `text-sn-2xs` (9, 10) are for badges and micro-labels only, at weight 500+. |
| 14 | Urgency in words, not only colour | Every warn or danger colour carries words: "Due in 2 days", "Overdue · 3 days", "1 seat left". A dot or a red number alone fails; the colour is the second signal, never the only one. |
| 15 | Full-height screens use svh or dvh | `min-h-svh` for a floor that must fit with the browser bars showing; `h-dvh` / `100dvh` for a box that follows them. Never `h-screen`, `min-h-screen` or `100vh`. **Held by `lint:full-height`** (new). |
| 16 | Tint shadows on coloured backgrounds | Shadows stay on floating layers only (DESIGN rule 4). On a coloured surface use `shadow-m-tint` and set `--m-shadow-hue` to the surface's triplet (`[--m-shadow-hue:var(--color-mulberry)]`), never a grey or black shadow. The house shadows are already warm, not grey. |
| 17 | Hang the quote marks | Wrap a pull quote's opening mark in `<span className="sn-hang">“</span>` so the words, not the mark, sit on the text edge (`PinnedReviewCard` is the example). |
