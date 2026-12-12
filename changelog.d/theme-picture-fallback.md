## 2026-12-11 · fix(themes): a theme picture that fails to load shows its colour, never a broken image

Owner, 11 Dec 2026, on the Maker's Look › Theme cards: "themes need to work and load fast. no broken images please." Five stills (`theme-art/2026-11-23/{perlas,waling,capiz,hagdan,solihiya}.webp`) were never uploaded to the public media bucket. Every card drew the browser's broken-image icon. The upload is the owner's job. This PR is the code half.

- **One picture piece, moved to where all can use it.** `StillOverSwatch` (the 8 Oct "never a broken image" piece) moves from `main-background-panel.tsx` to `components/still-over-swatch.tsx`. It stays invisible until it loads and is removed if it fails, so the swatch stays. It now reads an image that finished before mount, and takes `loading` and `sizes`.
- **The Theme cards** (`maker-theme-set.tsx` `ThemeSetCards`) draw each picture through it, over the theme's own paper (`themeColours(...).colours.canvas`). They fetch at the card's 96 px width through `next/image`, the shipped resizer, never the 140–230 KB whole-page file. The tried and picked cards load first, the rest lazily.
- **The home / Discover poster** (`event-poster.tsx`, theme kind) paints the theme still as a CSS background over the theme's paper (`--hub-paper`). A failed still draws nothing, never a glyph. The guest Event Hub ground already paints its still as a CSS background over the page's paper; it is unchanged and is now guarded.
- **New guard:** `lib/a-theme-picture-never-shows-broken.test.ts`, with no network. Every theme with a picture names a poster key in the shape `scripts/upload-theme-loops-to-r2.ts` writes. Every theme has a paper colour. No surface draws a theme still as a bare `<img>`.
- **New check (network, never in CI):** `pnpm theme-media:check` (`scripts/check-theme-media-live.ts`) HEADs every theme poster and loop on the public bucket and lists any that do not answer.
- No migration. No new server action. No new page.

SPEC IMPACT: None. It holds the shipped 8 Oct rule ("never show a broken image, fall back to a drawn swatch") on every theme picture.
