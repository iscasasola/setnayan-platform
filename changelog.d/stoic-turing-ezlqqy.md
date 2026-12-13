## 2026-12-13 · fix(type): the made-up `text-sn-13` sizes now draw

The house type scale in `tailwind.config.ts` has **named** steps only (`text-sn-3xs` 9 · `2xs` 10 · `xs` 11 · `sm` 12 · `md` 13 · `base` 14 · `lg` 15 · `xl` 17 · `2xl` 19 · `3xl` 22 · `title` 30). 235 numeric classes such as `text-sn-13` had spread through 51 files. Tailwind generates nothing for them, so that text quietly took its parent's size (16 px in the labs measured) instead of the size the author meant.

- Each numeric class is now its named twin (9→3xs · 10→2xs · 11→xs · 12→sm · 13→md · 14→base · 15→lg · 17→xl · 19→2xl · 22→3xl). Only the `text-` prefix changed; spacing (`gap-sn-3`, `p-sn-4`) stays numeric and valid.
- Where it came from: `CLAUDE.md` § 3 and the `lint:type-scale` fix hint listed the scale as bare numbers (the hint even said `text-sn-9 … text-sn-30`). Both, plus `docs/design-token-map.md`, now name the classes.
- 🔒 `lib/the-type-scale-names-are-real.test.ts`: fails on any `text-sn-<digits>` in `app/`, `components/` or `lib/` (tests skipped) and names the twin; it also checks the config still has no numeric font size.

Measured in the dev labs at 375 px (`/dev/branch-requests-lab?f=admin`, `/dev/gown-maker-lab`): before, every numeric class computed to 16 px; after, `text-sn-lg` 15 · `text-sn-md` 13 · `text-sn-sm` 12, as meant.

SPEC IMPACT: None (class names only; no value in the scale changed).
