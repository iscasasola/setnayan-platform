import type { Config } from 'tailwindcss';
import defaultTheme from 'tailwindcss/defaultTheme';
import tailwindcssAnimate from 'tailwindcss-animate';
import plugin from 'tailwindcss/plugin';

/* ── WORDS IN GOLD AND GREY READ AT 4.5:1 (quality sweep 2026-10-13, item 9) ──
   The live sweep measured the three brand colours most often used as TEXT under
   the WCAG AA floor on nearly every public page:
     gold  #A9834B  3.48:1 on white   — every `text-terracotta` (349 pages)
     grey  #8B8A89  3.45:1            — `text-ink/55` (357 pages)
     grey  #969594  3.01:1            — `text-ink/50` (155 pages)
   TEXT ONLY, through `theme.extend.textColor` (the `text-gild` precedent above):
   `bg-*`, `border-*`, `fill-*`, `ring-*` keep the raw brand values, so every
   fill, rule, pill and the logo look exactly as they did.
     • `text-terracotta` → the accent's deepest step `--color-terracotta-700`
       (#8C6932, 5.02:1). Every Event Hub look that moves the accent moves -700
       with it (theme-colours, story-light, scene-legibility, candlelight …), so
       a themed hub's words keep their theme. A gold ICON (an `<svg class="text-terracotta">`)
       keeps the brand gold — see the plugin at the bottom; icons need 3:1.
     • `text-ink/50` … `text-ink/65` → rendered at INK_TEXT_FLOOR (ink/70:
       5.40:1 on white, 5.07:1 on the warm wash #F6F1E7). Fainter tints (/45 and
       under) are left alone: those are separators, placeholders and disabled
       states, which AA exempts. `lint:contrast` reads these two numbers from
       this file and fails if either stops clearing 4.5:1.
   ⚠ Two tokens are touched and no token VALUE changes — the light and dark
   values in globals.css are byte-identical; only which value text points at. */
const INK_TEXT_FLOOR = 0.7;
const INK_TEXT_FLOOR_FROM = 0.5;
function inkText({ opacityValue }: { opacityValue?: string }): string {
  const a = Number(opacityValue);
  if (Number.isFinite(a) && a >= INK_TEXT_FLOOR_FROM && a < INK_TEXT_FLOOR) {
    return `rgb(var(--color-ink) / ${INK_TEXT_FLOOR})`;
  }
  return `rgb(var(--color-ink) / ${opacityValue ?? 1})`;
}

// Locked breakpoints per kickoff brief — Tailwind defaults match the spec
// (sm 640 / md 768 / lg 1024 / xl 1280). Re-declared explicitly so a future
// theme override can't accidentally shift them.
//
// 2026-05-30 CLEAN EDITORIAL UNIFICATION (CLAUDE.md decision-log).
// Supersedes 2026-05-22 Facebook palette across app chrome.
//
//   - `darkMode: 'class'` so Tailwind respects the `dark` class on <html>
//     toggled by the ThemeProvider client component (light/dark/auto trio
//     retained from 2026-05-22 — only palette values flip).
//   - Legacy slot names (`cream`, `ink`, `terracotta`) PRESERVED. Token
//     values now remap to Clean Editorial palette per `app/globals.css`:
//       Light:  Alabaster #FBFBFA · Obsidian #1E2229 · Champagne #C5A059
//       Dark:   Obsidian #1E2229 · Alabaster #FBFBFA · Champagne #E0CCA0
//   - NEW `mulberry` color family added for CTAs (#5C2542 Rich Mulberry).
//     `.button-primary` in globals.css uses `bg-mulberry` so primary
//     actions read distinct from active-pill highlights (which stay
//     `bg-terracotta`=gold per Clean Editorial accent role).
//   - Static terracotta ladder (50–400, 800–900) flipped from Facebook
//     blue hex literals to champagne gold tints derived from #C5A059.
//   - Canonical semantic tokens (`accent`, `surface`, `surface-soft`,
//     `ink-soft`) carry forward unchanged at the Tailwind layer; their
//     CSS-var values flip per globals.css.
const config: Config = {
  darkMode: 'class',
  // `components/` is a second top-level component root alongside
  // `app/_components/` (owner directive 2026-05-28). It was missing from this
  // list, so any utility used ONLY under components/** was never generated —
  // silently a no-op at runtime. It looked fine only because the heavily-used
  // files there (skeletons, sd-loader) happen to share every class with some
  // app/** file; ManualCheckoutModal, which doesn't, rendered fully unstyled.
  // ⚡ TEST FILES ARE NOT SCANNED (speed pass 2026-11-18). ~4,300 `*.test.ts` guards quote class names in assertions
  // and regexes; Tailwind generated a rule for every one, on every page's stylesheet. A class that appears ONLY in a
  // test can never be on a shipped element, so dropping them is byte-for-byte neutral for every page: measured
  // 650,417 → 642,976 B minified (−114 selectors). Labs (`*.lab.tsx`) stay scanned — `next dev` draws them.
  // 🔒 lib/the-stylesheet-stays-in-budget.test.ts
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}'],
  theme: {
    screens: {
      sm: '640px',
      /* 📱→🖥 THE COUPLE DASHBOARD'S ONE PHONE/TABLET LINE (owner 2026-10-19,
         DECISION_LOG "APPROVED — COUPLE DASHBOARD DESKTOP + TABLET (AREA 2)").
         Below 701 is the phone; from 701 the event tree is the desktop system at
         its width (rail strip, no bottom bar, the 440-px side panel). It is the
         front door's own `max-width: 700.98px` line, and it sits between the
         widest phone portrait (430) and the smallest iPad portrait (744).
         Only surfaces that opt in (`boundary="tab"` on the shell) use it as
         their nav switch; every other tree still switches at `lg`. */
      tab: '701px',
      md: '768px',
      lg: '1024px',
      xl: '1280px',
      '2xl': '1536px',
    },
    extend: {
      /* 🎨 WORDS SET IN GILD read (owner 2026-10-05, "THE 5 MAIN COLOURS"):
         `text-gild` takes the TEXT token a Mood Board's Accent 2 is moved into
         for legibility (`--color-gild-text`, lib/site-palette.ts); with none
         (no board, a theme's own gild) it is `--color-gild`. Only text — the
         ornaments (`bg-gild`, `border-gild`, rings, seals) keep the raw hue. */
      textColor: {
        gild: 'rgb(var(--color-gild-text, var(--color-gild)) / <alpha-value>)',
        // Item 9 (see the note at the top): words in gold use the deepest step.
        terracotta: {
          DEFAULT: 'rgb(var(--color-terracotta-700) / <alpha-value>)',
          500: 'rgb(var(--color-terracotta-700) / <alpha-value>)',
        },
        // Item 9: ink tints /50–/65 render at INK_TEXT_FLOOR when they are WORDS.
        // Tailwind 3 accepts a function colour at runtime (withAlphaValue /
        // withAlphaVariable call it) but its Config type does not say so.
        ink: { DEFAULT: inkText as unknown as string },
        // 🌙 THE ACCENT AS A WORD (supplier navy dark, owner 18 Nov 2026). On the navy the main button is a deep blue
        // with white words (#2272E6, 4.55:1) — and that same blue written as a WORD on the navy card reads 3.46:1. No
        // one blue can be both (white-on-it ≥ 4.5 needs it dark; it-on-navy ≥ 4.5 needs it light), so TEXT may read
        // its own token: `--color-mulberry-word` / `--sn-accent-word`. Unset everywhere else, so each falls back to
        // exactly the token it read before — no pixel moves in Light, or in the couple's dark. Text only: fills,
        // rings and borders keep the accent itself (the `text-terracotta` precedent above).
        mulberry: { DEFAULT: 'rgb(var(--color-mulberry-word, var(--color-mulberry)) / <alpha-value>)' },
        sn: { accent: 'rgb(var(--sn-accent-word, var(--sn-accent)) / <alpha-value>)' },
      },
      // Single radius source of truth — every `rounded-*` class resolves to the
      // --m-r-* token scale in globals.css (Approach B "softer corners", owner-
      // locked 2026-06-20 · UI_UX_Polish_Remediation_2026-06-20.md). Do NOT add
      // arbitrary rounded-[Npx] — the lint:radius guard forbids it.
      borderRadius: {
        none: '0px',
        sm: 'var(--m-r-xs)', // 4
        DEFAULT: 'var(--m-r-sm)', // 8
        md: 'var(--m-r-sm)', // 8
        lg: 'var(--m-r-md)', // 14
        xl: 'var(--m-r-md)', // 14
        '2xl': 'var(--m-r-lg)', // 22
        '3xl': 'var(--m-r-xl)', // 36
        full: 'var(--m-r-full)', // 999
        // Atelier-Glass kit radii (Glass PR-1, 2026-07-15). Named tokens so the
        // kit surface recipes use `rounded-tile`/`rounded-card` instead of the
        // lint:radius-forbidden arbitrary `rounded-[20px]`/`rounded-[18px]`.
        tile: '20px', // .sn-tile / .sn-tile-dark
        card: '18px', // .sn-card
      },
      // DESIGN FOUNDATION (owner 2026-09-24 · build-sessions/DESIGN-FOUNDATION.md).
      // The existing globals.css tokens, EXPOSED — no new values here, so a
      // utility and the CSS recipe can never disagree. Additive keys only:
      // Tailwind's own `shadow-*` / `z-*` / `duration-*` / `ease-*` are intact.
      boxShadow: {
        'sn-sm': 'var(--sn-sh-sm)',
        'sn-md': 'var(--sn-sh-md)',
        'sn-lg': 'var(--sn-sh-lg)',
        'sn-tile': 'var(--sn-sh-tile)',
        'sn-hi': 'var(--sn-sh-hi)',
        'sn-float': 'var(--sn-sh-float)',
        'sn-panel': 'var(--sn-sh-panel)',
        'm-sm': 'var(--m-shadow-sm)',
        'm-md': 'var(--m-shadow-md)',
        'm-lg': 'var(--m-shadow-lg)',
        'm-tint': 'var(--m-shadow-tint)', // polish 16: a shadow on a coloured surface takes its hue (--m-shadow-hue)
        // THE TOKEN LAYER (14 Nov 2026 · docs/design-token-map.md). Every key below names a globals.css
        // token whose value equals what the app types by hand today — swapping a class for one of these
        // moves no pixel. Keys carry the `sn-` family so `lint-colour-exists` reads `sn` as a known key.
        'sn-hair': 'var(--sn-sh-hair)',
        'sn-frame-tile': 'var(--sn-frame-shadow-tile)',
        'sn-frame': 'var(--sn-frame-shadow)', // the frame's soft lift (16 Nov) — read it, never type a shadow
        'sn-sheet': 'var(--sn-sheet-shadow)',
        'sn-sheet-side': 'var(--sn-sheet-shadow-side)',
      },
      // The token layer's type scale: `text-sn-xs` = the `text-[11px]` the app types 1,385 times. Exact
      // sizes only (font-size, no line-height — the same as the arbitrary class it replaces).
      fontSize: {
        'sn-3xs': 'var(--sn-fs-3xs)', // 9
        'sn-2xs': 'var(--sn-fs-2xs)', // 10
        'sn-xs': 'var(--sn-fs-xs)', // 11
        'sn-sm': 'var(--sn-fs-sm)', // 12
        'sn-md': 'var(--sn-fs-md)', // 13
        'sn-base': 'var(--sn-fs-base)', // 14
        'sn-lg': 'var(--sn-fs-lg)', // 15
        'sn-xl': 'var(--sn-fs-xl)', // 17
        'sn-2xl': 'var(--sn-fs-2xl)', // 19
        'sn-3xl': 'var(--sn-fs-3xl)', // 22
        // The ONE screen title (clean warm look, owner 16 Nov 2026): 30 px / 700, tight.
        'sn-title': ['var(--sn-fs-title)', { lineHeight: '1.08', letterSpacing: '-0.02em', fontWeight: '700' }],
      },
      // Template sheet rule 14 (4 · 8 · 12 · 16 · 24) — `p-sn-3`, `gap-sn-2`, `mt-sn-5` …
      spacing: {
        'sn-1': 'var(--sn-space-1)',
        'sn-2': 'var(--sn-space-2)',
        'sn-3': 'var(--sn-space-3)',
        'sn-4': 'var(--sn-space-4)',
        'sn-5': 'var(--sn-space-5)',
      },
      minHeight: {
        'sn-btn': 'var(--sn-btn-min-height)',
        'sn-tap-md': 'var(--sn-tap-md)',
        'sn-tap-lg': 'var(--sn-tap-lg)',
        'sn-tap-xl': 'var(--sn-tap-xl)',
      },
      height: {
        'sn-btn': 'var(--sn-btn-height)',
        'sn-btn-lg': 'var(--sn-btn-height-lg)',
      },
      size: {
        'sn-btn-icon': 'var(--sn-btn-icon-size)',
        'sn-icon-sm': 'var(--sn-icon-sm)',
        'sn-icon-md': 'var(--sn-icon-md)',
      },
      borderWidth: {
        'sn-hair': 'var(--sn-border-w)',
        'sn-strong': 'var(--sn-border-w-strong)',
        'sn-edge': 'var(--sn-border-w-edge)',
      },
      zIndex: {
        'sn-raised': 'var(--sn-z-raised)',
        'sn-sticky': 'var(--sn-z-sticky)',
        'sn-thumb': 'var(--sn-z-thumb)',
        'sn-nav': 'var(--sn-z-nav)',
        'sn-pop': 'var(--sn-z-pop)',
        'sn-modal': 'var(--sn-z-modal)',
        'sn-toast': 'var(--sn-z-toast)',
        'sn-scrim': 'var(--sn-z-scrim)',
        'sn-panel': 'var(--sn-z-panel)',
      },
      transitionDuration: {
        'sn-micro': 'var(--sn-m-tap)', // Phase 6 (19 Nov 2026): the 120 ms micro token is retired — Tap
        'sn-control': 'var(--sn-dur-control)',
        // The brief's "duration-300" — the house element duration (320ms).
        'sn-elem': 'var(--sn-dur-elem)',
        'sn-enter': 'var(--sn-dur-enter)',
        // The pill selector's ONE speed (`app/_components/pill-selector.tsx`): its thumb's travel, its words' cross-fade.
        // ⚠ Named, never `duration-[…ms]`: with `tailwindcss-animate` loaded an arbitrary `duration-[…]` is ambiguous
        // (transition- or animation-duration) and Tailwind emits NOTHING for it.
        'sn-pill': 'var(--sn-pill-dur)',
      },
      transitionTimingFunction: {
        sn: 'var(--sn-ease)',
        'sn-out': 'var(--sn-ease-out)',
        // A landing with a small overshoot — the pill selector's thumb.
        'sn-spring': 'var(--sn-pill-spring)',
      },
      colors: {
        // Themeable surface tokens — values resolve at runtime from CSS vars
        // defined in globals.css per mode. Light mode = Clean Editorial
        // Alabaster + Obsidian + Champagne; dark mode (html.dark) = Obsidian
        // bg + Alabaster text + brighter Champagne accent. Per CLAUDE.md
        // 2026-05-30 row "Clean Editorial unification".
        //
        // Legacy slots preserved so existing class-name call sites work:
        //   - `cream`      → page background (light: #FBFBFA / dark: #1E2229)
        //   - `ink`        → primary text   (light: #1E2229 / dark: #FBFBFA)
        //   - `terracotta` → ACCENT (Champagne Gold #C5A059 / dark #E0CCA0)
        //                     — eyebrows, active filter pills, borders,
        //                     selected-state highlights
        //   - `mulberry`   → NEW · CTA (#5C2542 / dark #B8889C lighter wash)
        //                     — primary action buttons via `.button-primary`
        // The slot names stay semantic ("accent / surface / ink / cta") not
        // literal — see CLAUDE.md 2026-05-30 row for the unification rationale.
        cream: 'rgb(var(--color-cream) / <alpha-value>)',
        // `page` — the page BEHIND everything (body + full-height wrappers only). Its own setting since 12 Nov 2026 so
        // the background can change without greying cards or button labels. See `--sn-page-bg` in globals.css.
        page: 'rgb(var(--sn-page-bg) / <alpha-value>)',
        // The FRAME's fill (clean warm look, 16 Nov 2026) — the white card that sits on the page. `bg-frame`.
        frame: 'rgb(var(--sn-frame-bg) / <alpha-value>)',
        // `paper` — surface slot used widely in dashboard editors
        // (`bg-paper` rows, `text-paper` on dark CTAs like the Build button).
        // It only ever existed as the `--m-paper` CSS var, NEVER as a Tailwind
        // color token, so `bg-paper` / `text-paper` / `border-paper` resolved to
        // NOTHING and broke those surfaces — most visibly the Build tab's primary
        // [Build] button rendered as a blank dark box (its `text-paper` label +
        // icon inherited the ambient ink color → invisible on `bg-ink`). Same
        // failure class as the `burgundy` slot below. Aliased to the canonical
        // cream surface channel (same Warm Alabaster value; flips correctly in
        // dark mode) so `<alpha-value>` modifiers like `text-paper/70` work too.
        paper: 'rgb(var(--color-cream) / <alpha-value>)',
        // Pahina material tokens (guest-site design 2026-07-25 §4) — decor-only
        // roles emitted by buildSitePaletteVars, with :root fallbacks in
        // globals.css so palette-less events resolve them too. Nothing consumes
        // these until the Pahina restyle PRs (wave A).
        gild: 'rgb(var(--color-gild) / <alpha-value>)',
        'paper-deep': 'rgb(var(--color-paper-deep) / <alpha-value>)',
        veil: 'rgb(var(--color-veil) / <alpha-value>)',
        ink: {
          DEFAULT: 'rgb(var(--color-ink) / <alpha-value>)',
          soft: 'rgb(var(--ink-soft) / <alpha-value>)',
          // The ink for text on a surface that stays LIGHT whatever the theme
          // (a tinted notice on a literal `-50` wash). Falls back to
          // `--color-ink`, so it IS `text-ink` everywhere except a dark Event
          // Hub look (Velvet, candlelight), where `--color-ink` is the ground's
          // cream and would vanish on the light surface; those set
          // `--color-ink-on-light` in globals.css.
          'on-light': 'rgb(var(--color-ink-on-light, var(--color-ink)) / <alpha-value>)',
          // The ink for words set straight on the PLATE paper (`bg-paper-deep`)
          // outside a `.pahina-plate` — the host's ribbon. Falls back to
          // `--color-ink`, so it IS `text-ink` on every look whose plate ink is
          // the page's; where the page ink flipped light under a couple's dark
          // background, the plate keeps its own (`pinPlateInk`,
          // app/[slug]/_lib/pro-site-vars.ts) and so does this.
          'on-plate': 'rgb(var(--color-ink-on-plate, var(--color-ink)) / <alpha-value>)',
        },
        terracotta: {
          DEFAULT: 'rgb(var(--color-terracotta) / <alpha-value>)',
          // Champagne Gold tint ladder for fills / hover states / soft
          // pills. 🌗 TOKENS SINCE 2026-10-13 (dark mode, PR 1): each shade is
          // `--ramp-terracotta-N` in globals.css — the SAME light value it
          // held as hex, plus a dark value under html.dark (the ladder read
          // from its other end, so a pale wash stays a quiet wash on a dark
          // page). They were "fine on both" only while dark was never on.
          50: 'rgb(var(--ramp-terracotta-50) / <alpha-value>)',
          100: 'rgb(var(--ramp-terracotta-100) / <alpha-value>)',
          200: 'rgb(var(--ramp-terracotta-200) / <alpha-value>)',
          300: 'rgb(var(--ramp-terracotta-300) / <alpha-value>)',
          400: 'rgb(var(--ramp-terracotta-400) / <alpha-value>)',
          500: 'rgb(var(--color-terracotta) / <alpha-value>)',
          600: 'rgb(var(--color-terracotta-600) / <alpha-value>)',
          700: 'rgb(var(--color-terracotta-700) / <alpha-value>)',
          800: 'rgb(var(--ramp-terracotta-800) / <alpha-value>)',
          900: 'rgb(var(--ramp-terracotta-900) / <alpha-value>)',
        },
        /*
          THE CANDLE — the colour the loudest table on the story's floor plan
          burns (owner ruling 2026-09-09).

          🔑 DELIBERATELY NOT DERIVED FROM THE COUPLE'S PALETTE. Candlelight is
          the same colour at every wedding; owner lock 2 governs the story's
          paper and its ink, not every mark on the page. Only the RIM moves —
          `candle-ink` is corrected per light-stage so a gold table still reads
          as an edge on pale paper (the fill measures ~1.9:1 there).
          Both are painted by lib/story-light.ts; see its CANDLE constant.
        */
        candle: {
          // The literal is the FALLBACK, not a second source of truth: these
          // vars are painted per light-stage on the story's wrapper, and the
          // fallback only decides what a candle looks like somewhere that
          // wrapper is not. Keeping it here rather than in globals.css keeps
          // the token self-contained and out of the locked :root palette.
          DEFAULT: 'rgb(var(--color-candle, 217 164 65) / <alpha-value>)',
          ink: 'rgb(var(--color-candle-ink, 122 90 22) / <alpha-value>)',
        },
        mulberry: {
          DEFAULT: 'rgb(var(--color-mulberry) / <alpha-value>)',
          // TERRACOTTA tint ladder (Warm Editorial Archive, owner 2026-08-01).
          // 500/600/700 track the --color-mulberry vars; the rest were
          // GENERATED from #C24E25 toward the cream page / a warm black —
          // not hand-picked, so they cannot drift out of the hue. Since
          // 2026-10-13 they are `--ramp-mulberry-N` tokens (same light value,
          // dark value = the ladder read from its other end).
          //
          // ⚠ These static shades were GOLD (#f3ecdf … #3f3019) until now — a
          // leftover from when `mulberry` held the gold CTA (2026-07-12). With
          // the slot holding terracotta, a `bg-mulberry-100` would have painted
          // a gold wash under an orange button.
          50: 'rgb(var(--ramp-mulberry-50) / <alpha-value>)',
          100: 'rgb(var(--ramp-mulberry-100) / <alpha-value>)',
          200: 'rgb(var(--ramp-mulberry-200) / <alpha-value>)',
          300: 'rgb(var(--ramp-mulberry-300) / <alpha-value>)',
          400: 'rgb(var(--ramp-mulberry-400) / <alpha-value>)',
          500: 'rgb(var(--color-mulberry) / <alpha-value>)',
          600: 'rgb(var(--color-mulberry-600) / <alpha-value>)',
          700: 'rgb(var(--color-mulberry-700) / <alpha-value>)',
          800: 'rgb(var(--ramp-mulberry-800) / <alpha-value>)',
          900: 'rgb(var(--ramp-mulberry-900) / <alpha-value>)',
        },
        // `link` — NEW SLOT 2026-08-01 (Warm Editorial Archive). The app had no
        // link token; anchors inherited `ink`. Slate indigo, scoped by owner
        // decision to inline links + secondary/ghost buttons ONLY. It is
        // deliberately NOT a decorative colour — gold (`terracotta`) keeps
        // active tabs, rules, pills, eyebrows and selected states, so the
        // "one decorative family" kit rule still holds.
        //   light #3B4E67 → 8.22:1 on the cream page (AAA)
        //   dark  #9DB2CE → 8.37:1 on the obsidian page (AAA · inert today)
        link: {
          DEFAULT: 'rgb(var(--color-link) / <alpha-value>)',
          500: 'rgb(var(--color-link) / <alpha-value>)',
          600: 'rgb(var(--color-link-600) / <alpha-value>)',
        },
        // `burgundy` — DEPRECATED pre-rebrand CTA name. It was never redefined
        // after the Clean Editorial rebrand, so `bg-burgundy` / `text-burgundy`
        // / `border-burgundy` resolved to NOTHING (transparent) and broke the
        // primary buttons on several dashboard editors (hero-photo, living-hero,
        // editorial, mood-board, panood…). Aliased to the canonical Mulberry CTA
        // so those surfaces render. Prefer `mulberry` in new code — this slot is
        // back-compat only. (The alpha placeholder covers `burgundy/NN` opacity.)
        burgundy: {
          DEFAULT: 'rgb(var(--color-mulberry) / <alpha-value>)',
          600: 'rgb(var(--color-mulberry-600) / <alpha-value>)',
          700: 'rgb(var(--color-mulberry-700) / <alpha-value>)',
        },
        // Canonical semantic tokens for new code. Older code referencing
        // `cream` / `ink` / `terracotta` continues to work via the slots above.
        accent: 'var(--accent)',
        // `sn.accent` / `sn.on-accent` — THE APP'S ACCENT BY ITS JOB (owner 2026-10-08:
        // "if we change our color to blue, it will be easy to change the button
        // colors"): what is on / picked / tappable on every template, and the ink of
        // words on it. ONE setting — `--sn-accent` / `--sn-on-accent` in globals.css.
        // Classes: bg-sn-accent · text-sn-accent · ring-sn-accent · border-sn-accent ·
        // text-sn-on-accent. NOT the `accent*` slots around it: those are the kit's
        // GOLD family (`bg-accent-soft` is a gold wash) — the `sn-` keeps the two apart.
        // (One family, `sn`, so `scripts/lint-colour-exists.mjs` — which reads a class's
        // first word as its palette key — finds it.)
        sn: {
          accent: 'rgb(var(--sn-accent) / <alpha-value>)',
          'on-accent': 'rgb(var(--sn-on-accent) / <alpha-value>)',
        },
        'accent-deep': 'var(--accent-deep)',
        'accent-soft': 'var(--accent-soft)',
        surface: 'var(--surface)',
        // `raised` — a CARD above the page (dark mode PR 1, 2026-10-13). In
        // Light it is white, exactly what `bg-white` paints today (the page
        // has been white since 2026-08-20), so a `bg-white` → `bg-raised`
        // swap changes no light pixel; in Dark it is the approved card
        // #232019 on the #17160F page.
        raised: 'rgb(var(--color-raised) / <alpha-value>)',
        // 🎨 The four category colours (THE ONE BUILD F1, 8 Nov 2026): Booked · Schedules · Asked · To collect —
        // `text-cat-booked`, `bg-cat-asked/10`. Values + dark pairs live in globals.css (`--sn-cat-*`).
        // 🔒 lib/category-colours-are-tokens.test.ts
        cat: {
          booked: 'rgb(var(--sn-cat-booked) / <alpha-value>)',
          schedule: 'rgb(var(--sn-cat-schedule) / <alpha-value>)',
          asked: 'rgb(var(--sn-cat-asked) / <alpha-value>)',
          collect: 'rgb(var(--sn-cat-collect) / <alpha-value>)',
        },
        // 🎨 The nine chat-card kind colours (Unichat part A, 20 Nov 2026): `text-kind-quote`, `bg-kind-quote-bg`,
        // `border-kind-quote`. Values + dark pairs live in globals.css (`--sn-kind-*`); `card-bits.tsx` is the one reader.
        kind: {
          quote: 'rgb(var(--sn-kind-quote) / <alpha-value>)',
          'quote-bg': 'rgb(var(--sn-kind-quote-bg) / <alpha-value>)',
          counter: 'rgb(var(--sn-kind-counter) / <alpha-value>)',
          'counter-bg': 'rgb(var(--sn-kind-counter-bg) / <alpha-value>)',
          offer: 'rgb(var(--sn-kind-offer) / <alpha-value>)',
          'offer-bg': 'rgb(var(--sn-kind-offer-bg) / <alpha-value>)',
          meeting: 'rgb(var(--sn-kind-meeting) / <alpha-value>)',
          'meeting-bg': 'rgb(var(--sn-kind-meeting-bg) / <alpha-value>)',
          decision: 'rgb(var(--sn-kind-decision) / <alpha-value>)',
          'decision-bg': 'rgb(var(--sn-kind-decision-bg) / <alpha-value>)',
          payment: 'rgb(var(--sn-kind-payment) / <alpha-value>)',
          'payment-bg': 'rgb(var(--sn-kind-payment-bg) / <alpha-value>)',
          form: 'rgb(var(--sn-kind-form) / <alpha-value>)',
          'form-bg': 'rgb(var(--sn-kind-form-bg) / <alpha-value>)',
          file: 'rgb(var(--sn-kind-file) / <alpha-value>)',
          'file-bg': 'rgb(var(--sn-kind-file-bg) / <alpha-value>)',
          plain: 'rgb(var(--sn-kind-plain) / <alpha-value>)',
          'plain-bg': 'rgb(var(--sn-kind-plain-bg) / <alpha-value>)',
        },
        'surface-soft': 'var(--surface-soft)',
        // ─────────────────────────────────────────────────────────────────
        // SEMANTIC STATUS FAMILIES (Wave-3 token swap · 2026-06-19)
        // ─────────────────────────────────────────────────────────────────
        // The app had ~2,600 untokenized `emerald` / `amber` / `rose` Tailwind
        // utility hits forming a de-facto status palette. They are now swapped
        // to these canonical, brand-derived families so success/warn/danger
        // states read as ONE intentional system instead of stock Tailwind
        // colors. Full 50→950 ramps (every shade the old utilities referenced
        // is defined here — an undefined shade would break the build).
        //
        // Hues are anchored to the locked Clean Editorial palette (globals.css
        // `--m-*` tokens) so they sit beside the brand, not jarring against it:
        //   - `success` ← sage green     (--m-sage #C5D2BD / --m-sage-deep #4F6B4A)
        //   - `warn`    ← champagne gold  (--m-orange #C5A059 / --m-orange-2 #A88340)
        //                  (50–400 reuse the existing terracotta gold ladder verbatim)
        //   - `danger`  ← blush/terracotta(--m-blush #F4D7C9 / --m-blush-deep #B65A3A)
        // 🌗 TOKENS, NOT HEX (dark mode PR 1, owner "approve all" 2026-10-13).
        // Every shade is `--ramp-<family>-<N>` in globals.css, holding the
        // EXACT light value the hex held (so nothing in Light moves), with a
        // dark value under html.dark: the same ladder read from its other end
        // (50 ↔ 950, 100 ↔ 900 … 500 stays), so `bg-success-100
        // text-success-800` is still a quiet chip with readable words on a
        // dark page. One config file + one CSS block reach ~3,700 class uses.
        // `lib/every-colour-token-has-a-dark-pair.test.ts` fails if a
        // literal colour comes back here.
        success: {
          50: 'rgb(var(--ramp-success-50) / <alpha-value>)',
          100: 'rgb(var(--ramp-success-100) / <alpha-value>)',
          200: 'rgb(var(--ramp-success-200) / <alpha-value>)', // --m-sage
          300: 'rgb(var(--ramp-success-300) / <alpha-value>)',
          400: 'rgb(var(--ramp-success-400) / <alpha-value>)',
          500: 'rgb(var(--ramp-success-500) / <alpha-value>)',
          600: 'rgb(var(--ramp-success-600) / <alpha-value>)', // --m-sage-deep
          700: 'rgb(var(--ramp-success-700) / <alpha-value>)',
          800: 'rgb(var(--ramp-success-800) / <alpha-value>)',
          900: 'rgb(var(--ramp-success-900) / <alpha-value>)',
          950: 'rgb(var(--ramp-success-950) / <alpha-value>)',
        },
        warn: {
          50: 'rgb(var(--ramp-warn-50) / <alpha-value>)',
          100: 'rgb(var(--ramp-warn-100) / <alpha-value>)',
          200: 'rgb(var(--ramp-warn-200) / <alpha-value>)',
          300: 'rgb(var(--ramp-warn-300) / <alpha-value>)',
          400: 'rgb(var(--ramp-warn-400) / <alpha-value>)',
          500: 'rgb(var(--ramp-warn-500) / <alpha-value>)', // --m-orange (kit gold-500)
          600: 'rgb(var(--ramp-warn-600) / <alpha-value>)', // --m-orange-2 (kit gold-700)
          700: 'rgb(var(--ramp-warn-700) / <alpha-value>)',
          800: 'rgb(var(--ramp-warn-800) / <alpha-value>)',
          900: 'rgb(var(--ramp-warn-900) / <alpha-value>)',
          950: 'rgb(var(--ramp-warn-950) / <alpha-value>)',
        },
        danger: {
          50: 'rgb(var(--ramp-danger-50) / <alpha-value>)',
          100: 'rgb(var(--ramp-danger-100) / <alpha-value>)', // --m-blush
          200: 'rgb(var(--ramp-danger-200) / <alpha-value>)',
          300: 'rgb(var(--ramp-danger-300) / <alpha-value>)',
          400: 'rgb(var(--ramp-danger-400) / <alpha-value>)',
          500: 'rgb(var(--ramp-danger-500) / <alpha-value>)',
          600: 'rgb(var(--ramp-danger-600) / <alpha-value>)', // --m-blush-deep
          700: 'rgb(var(--ramp-danger-700) / <alpha-value>)',
          800: 'rgb(var(--ramp-danger-800) / <alpha-value>)',
          900: 'rgb(var(--ramp-danger-900) / <alpha-value>)',
          950: 'rgb(var(--ramp-danger-950) / <alpha-value>)',
        },
        /**
         * `gold` — the owner-locked brand gold (`#A9834B`, UI-only), which was
         * being USED in 78 places and had never existed as a colour key.
         *
         * 🚨 EVERY ONE OF THOSE 78 UTILITIES GENERATED ZERO CSS. `text-gold`,
         * `text-gold-deep`, `bg-gold/15`, `border-gold/40` and their siblings are
         * silently dropped by Tailwind when `gold` is not a key — no error, no
         * warning, the class just is not in the output. Measured with this very
         * config: `npx tailwindcss` then `grep -c "\.bg-gold" out.css` → 0, while
         * the control `border-ink/10` → 3. **Rejected, not thrown; the only
         * symptom is an absence** — the same disease as the phantom column, the
         * phantom enum value and the blocked iframe.
         *
         * What a person lost: the milestone highlight on the Year view's "Worth
         * planning for" band and on the home "This year" row rendered with NO
         * fill and Tailwind preflight's default cool-grey border (#e5e7eb) — the
         * row meant to be the most emphasised was the only off-palette one on the
         * tile. Unseen because nothing had ever produced a milestone for an
         * ordinary account until the own-birthday moment shipped (2026-08-15).
         *
         * ⚠ THE SHADES ARE CHOSEN BY MEASURED CONTRAST, not by taste. Against
         * cream `#FDFBF7`, AA text needs 4.5:1 —
         *   DEFAULT #A9834B → 3.37  ✗ text   ✓ fills · borders · decorative icons (>3:1 non-text)
         *   deep    #8A6B39 → 4.79  ✓ text                      (= --sn-gold-700)
         *   dark    #5C4726 → 8.52  ✓ text on a gold wash        (= --sn-gold-800)
         * So DEFAULT is the brand gold for FILLS, and any real text uses `deep`
         * or `dark`. Two label sites that used `text-gold` are moved to
         * `text-gold-deep` in this change for exactly that reason; the rest of the
         * `text-gold` uses are `aria-hidden` icons, which are non-text.
         *
         * Values mirror `--sn-gold-*` in globals.css (held as `--ramp-gold-*`
         * triples since 2026-10-13, so the alpha modifiers work and dark has
         * its own value) — the same ladder the
         * `warn` semantic already carries. Registered under its own name rather
         * than pointed at `warn` because a celebration is not a warning, and a
         * stored/authored value whose NAME misleads is a defect this repo has
         * already paid for twice (`sponsored_included`, `tagged_only`).
         */
        gold: {
          DEFAULT: 'rgb(var(--ramp-gold) / <alpha-value>)', // --sn-gold-500 · fills, borders, decorative icons
          deep: 'rgb(var(--ramp-gold-deep) / <alpha-value>)', // --sn-gold-700 · the readable one — use for TEXT
          dark: 'rgb(var(--ramp-gold-dark) / <alpha-value>)', // --sn-gold-800 · text on a gold wash
          100: 'rgb(var(--ramp-gold-100) / <alpha-value>)',
          300: 'rgb(var(--ramp-gold-300) / <alpha-value>)',
          500: 'rgb(var(--ramp-gold-500) / <alpha-value>)',
          600: 'rgb(var(--ramp-gold-600) / <alpha-value>)',
          700: 'rgb(var(--ramp-gold-700) / <alpha-value>)',
          800: 'rgb(var(--ramp-gold-800) / <alpha-value>)',
        },
        /**
         * `champagne` — the second dead colour family, found by the guard this
         * change adds: 17 uses of `bg-champagne-gold` · `ring-champagne-gold` ·
         * `border-champagne-gold`, none of which emitted a rule. The hex is not
         * invented — line 194 of this file already names it
         * (`champagne gold (--m-orange #C5A059 / --m-orange-2 #A88340)`), and
         * `globals.css` already states its contrast lock verbatim:
         * *"champagne on cream  3.37:1  NON-TEXT UI + LARGE TEXT ONLY"* — which
         * is exactly why every shipped use is a fill, a ring or a border.
         */
        champagne: {
          DEFAULT: 'rgb(var(--ramp-champagne) / <alpha-value>)',
          gold: 'rgb(var(--ramp-champagne) / <alpha-value>)', // --m-orange
          deep: 'rgb(var(--ramp-champagne-deep) / <alpha-value>)', // --m-orange-2
        },
        /**
         * `sage` — the third. 4 uses (`text-sage` · `border-sage` · `bg-sage`)
         * against tokens that have existed all along as `--m-sage` /
         * `--m-sage-deep`; the config had folded them into the `success`
         * semantic and nothing carried the plain name the components use.
         * `DEFAULT` is the pale fill, `deep` the readable text tone.
         */
        sage: {
          DEFAULT: 'rgb(var(--ramp-sage) / <alpha-value>)', // --m-sage
          deep: 'rgb(var(--ramp-sage-deep) / <alpha-value>)', // --m-sage-deep
        },
        // `info` ← INFO-SLATE (Atelier-Glass kit `--sn-info` #4E6C82). The
        // sanctioned NEUTRAL semantic — for outcomes that are neither success
        // nor danger (e.g. a dispute resolved for the couple, or a high skill
        // tier). Added 2026-07-15 to retire the last raw `violet` one-offs on the
        // vendor surface (kit: gold + info-slate + warm semantics only).
        info: {
          50: 'rgb(var(--ramp-info-50) / <alpha-value>)',
          100: 'rgb(var(--ramp-info-100) / <alpha-value>)', // --sn-info-soft
          200: 'rgb(var(--ramp-info-200) / <alpha-value>)',
          300: 'rgb(var(--ramp-info-300) / <alpha-value>)',
          400: 'rgb(var(--ramp-info-400) / <alpha-value>)',
          500: 'rgb(var(--ramp-info-500) / <alpha-value>)',
          600: 'rgb(var(--ramp-info-600) / <alpha-value>)', // --sn-info
          700: 'rgb(var(--ramp-info-700) / <alpha-value>)',
          800: 'rgb(var(--ramp-info-800) / <alpha-value>)',
          900: 'rgb(var(--ramp-info-900) / <alpha-value>)',
          950: 'rgb(var(--ramp-info-950) / <alpha-value>)',
        },
      },
      fontFamily: {
        // Brand typography wired via `next/font/google` in `app/layout.tsx`
        // (--font-sans / --font-display / --font-mono CSS variables). Defaults
        // fall back to the system stack so SSR HTML and a font-load failure
        // both keep rendering instead of going blank.
        //
        // Use `font-sans` for body / buttons / nav (Manrope).
        // Use `font-display` (or its `font-serif` alias) for h1/h2 hero +
        //   section titles (Cormorant Garamond — editorial serif).
        // Use `font-mono` for brand eyebrows + accent labels (DM Mono).
        sans: ['var(--font-sans)', ...defaultTheme.fontFamily.sans],
        display: ['var(--font-display)', ...defaultTheme.fontFamily.serif],
        // Pahina display face (guest-site design 2026-07-25 §3) — Fraunces,
        // loaded in app/layout.tsx under --font-pahina-display.
        pahina: ['var(--font-pahina-display)', 'Georgia', ...defaultTheme.fontFamily.serif],
        serif: ['var(--font-display)', ...defaultTheme.fontFamily.serif],
        mono: ['var(--font-mono)', ...defaultTheme.fontFamily.mono],
        // Extra display faces (already loaded as CSS vars on <html> in
        // app/layout.tsx) — used by the Save-the-Date film themes for genuine
        // font variety. All readable display faces; the script font is reserved
        // for accents only (too ornate for body/date text).
        playfair: ['var(--font-playfair)', ...defaultTheme.fontFamily.serif],
        caslon: ['var(--font-libre-caslon)', ...defaultTheme.fontFamily.serif],
        vidaloka: ['var(--font-vidaloka)', ...defaultTheme.fontFamily.serif],
        // A theme's own script face (`--font-theme-script`, set by its
        // `[data-hub-theme]` block — lib/hub-theme-faces.ts) wins inside that
        // theme; everywhere else this is Great Vibes, as before. Not a redefined
        // `--font-script`: that is Great Vibes' own variable, which a host's
        // font choice also resolves through.
        script: ['var(--font-theme-script, var(--font-script))', 'cursive'],
        // The story's clock face — every big time stamp, the dial's readout and
        // its labels (Design_Editorial_By_The_Minute_2026-09-07, §7).
        //
        // ⚠ A KNOWN DELTA FROM THE PROTOTYPE, AND IT IS A FONT-ASSET DECISION,
        // NOT A DESIGN ONE. The prototype sets these in Big Shoulders Display;
        // no condensed face ships in this repo — the v2.1 marketing quartet
        // (Saira Condensed among them) was retired 2026-07-12 and `globals.css`
        // aliases `--font-condensed` to Hanken Grotesk. Pointing the spine at
        // that EXISTING SLOT rather than hard-coding a family is what lets a
        // condensed face be added later in one line, with no page to re-port.
        condensed: ['var(--font-condensed)', 'Saira Condensed', ...defaultTheme.fontFamily.sans],
      },
    },
  },
  plugins: [
    tailwindcssAnimate,
    // A gold ICON is not a word: it keeps the brand gold (3:1 is the non-text
    // floor, and #A9834B clears it). `svg[class~=…]` out-specifies the
    // `.text-terracotta` utility (0,1,1 > 0,1,0) — and is an attribute
    // selector, not a class, so Tailwind does not mint `hover:`/`md:` copies.
    plugin(({ addBase }) => {
      addBase({
        "svg[class~='text-terracotta']": { color: 'rgb(var(--color-terracotta) / var(--tw-text-opacity, 1))' },
      });
    }),
  ],
};

export default config;
