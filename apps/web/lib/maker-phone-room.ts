/**
 * 📱 THE PAGE KEEPS MOST OF A PHONE — THE MAKER'S ROOM RULE (owner, live iPhone
 * test 2026-10-02: *"the screen is too clumped, not much space to work on"*;
 * 2026-10-05: *"we only maximize the height on the lower third. and all tools
 * can only reside on the thumb area / lower third"* → *"approve"*).
 *
 * On a phone the Maker is three zones, in this order and no other:
 *
 *   TOP NAV      52 px — ✕ · the screen you are on · [↺ | 👁] · ✓
 *   WORKSPACE    the page, full width — nothing editable opens over it
 *   LOWER THIRD  `MAKER_LT_HEIGHT` — where you are · the navigator, or a tool
 *
 * At 390 × 844 and 375 × 667 the page keeps at least 55% of the height, with or
 * without a tool open, because a tool opens INSIDE the lower third
 * (`MAKER_LT_TOOL`) — never over the page, never dimming it. Every piece of
 * phone chrome DECLARES its phone height in its own classes and wears
 * `data-phone-chrome="bar|bottom|panel"`; `lib/the-maker-keeps-the-page-on-a-phone.test.ts`
 * renders each and adds them up.
 */

export const MAKER_PHONE_VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 375, height: 667 },
] as const;

/** The page preview's share of a phone's height, at least. */
export const MAKER_PREVIEW_MIN_SHARE = 0.55;

/** The toolbar on a phone: ONE 44 px row, 4 px padding above and below (owner 2026-10-02: one row, Apply always in it). */
export const MAKER_PHONE_BAR_PX = 52;

/*
 * 🧭 THE HUB KEEPS THE APP'S NAV (owner 2026-10-30, verbatim: *"i was thinking having the bottom nav still and the
 * bottom toolbar to show and hide when not needed?"* — DECISION_LOG "EVENT PRO (look redesign) — THE APP'S NAV
 * STAYS"; reverses 2026-10-01 "EVENT HUB IS FULL SCREEN WITH ONE EXIT" for the Hub tab, as the 2026-10-27 "THE EVENT
 * HUB JOINS THE SAME SHAPE AS HOME · GUESTS · SUPPLIERS" row asked).
 *
 * The Maker no longer covers the screen: it fills the room the app's chrome leaves — under the app's top bar, beside
 * the rail (from 701), above the bottom nav (a phone). The shell measures that room (`useTheAppsRoom`,
 * maker-shell.tsx) and says it as three properties; until it has, the app's own measures stand in, so the first
 * server paint is already in place.
 *
 * 🔑 THE BOTTOM EDGE IS THE NAV'S TOP — EXACTLY (owner, live iPhone 2026-10-31: *"bottom nav of event hub is not
 * fixed"*). Until then the shell ended the home indicator's height BELOW the nav's top, on the reasoning that the strip
 * its tools' safe-area padding leaves would sit "under the nav's own padding". It did not: the nav's padding is at its
 * FOOT, so the strip was the nav's TOP — its icons — under a z-40 cream shell, and an iPhone showed the tab labels
 * alone. And a `fixed` tool is placed from the SCREEN's foot, not the shell's (the shell is no containing block), so
 * the toolbar's rows (`bottom: max(10px, env(…))`) and a lower-third tool (`env(…) + 4px`) stood over the nav on every
 * phone, home indicator or not (measured in /dev/maker-lab at 390: Animate's rows 624–834 over the nav at 780–844).
 * Now the shell ends on the nav's top, and says two properties for what stands in it:
 *
 *   `--maker-safe-b`  the home indicator's room the Maker itself keeps at its foot: the inset where the shell reaches
 *                     the screen's foot (from 701, ▶ held, the keyboard up), 0 above the nav (the nav keeps it). For
 *                     whatever stands IN the shell — the lower third, a part placed `absolute` on the shell.
 *   `--maker-lift`    how far the nav lifts a `fixed` tool above where it stood with no nav: the nav's height less the
 *                     inset that tool already adds; 0 with no nav. Added to every `fixed` phone tool's `bottom`.
 *
 * Held by `lib/the-hub-is-left-by-the-apps-nav.test.ts` (4 · 5).
 *
 * ▶ HELD (the whole page as a guest — Maker_Animate_Preview_Scrub_LOCKED §4: "every bar slides away"): the app's top
 * bar and bottom nav slide away with the Maker's own bar; the canvas is the whole screen (globals.css
 * `[data-stage-previewing]`), over both.
 */
export const MAKER_IN_THE_APP_CSS =
  '[data-maker-shell]{right:0;top:var(--maker-app-top,var(--fd-bar,0px));left:var(--maker-app-left,0px);' +
  '--maker-nav:var(--maker-app-bottom,var(--sn-bottomdock-h,calc(env(safe-area-inset-bottom) + 64px)));bottom:var(--maker-nav);' +
  '--maker-safe-b:max(0px,calc(env(safe-area-inset-bottom) - var(--maker-nav)));' +
  '--maker-lift:max(0px,calc(var(--maker-nav) - env(safe-area-inset-bottom)))}' +
  '@media (min-width:701px){[data-maker-shell]{left:var(--maker-app-left,var(--fd-rail,0px));--maker-nav:var(--maker-app-bottom,0px)}}' +
  /* 📌 THE APP'S TOP BAR NEVER RIDES OFF ABOVE THE MAKER (the same 2026-10-31 report: the bar gone, an empty band where
     it stood). The lock (`overflow:hidden`, maker-shell.tsx) stops a finger, not a script: a `scrollIntoView` inside the
     Maker (the scene strip's tile on arrival, a part, a list) still scrolled the DOCUMENT — the page under the Maker is
     taller than the screen by the bar's height — and the bar, sticky to a `<body>` that `overflow:hidden` made its own
     scroller, rode up with it while the shell stayed where the bar had ended (measured in /dev/maker-lab at 390:
     scrollY 39, the bar's foot at 12, the shell's top at 51). Sized to the screen, the document has nothing to scroll:
     such a scroll lands on `<body>`, and the bar stays stuck to the top of it. */
  'html.sn-maker-open,html.sn-maker-open body,html:has([data-maker-shell]),html:has([data-maker-shell]) body{height:100%}' +
  /* 🗨 A SHEET OPEN OVER THE MAKER (⚙ Event Hub settings, the app's bell and account panels — all on <body>, over the
     shell): the picked part's frame (`[data-part-edges]`, drawn high on <body> to sit on the canvas) steps out of sight
     under it — it painted crisp over the sheet's dimmed page (seen in the lab, 390 and 1280). */
  'html:has([data-sheet]) [data-part-edges]{visibility:hidden!important}' +
  /* Each bar's own slide (the top bar's hide-on-scroll, the nav's keyboard slide) carries it — no motion of ours. */
  'html:has([data-maker-shell][data-stage-previewing]) .shell-topbar{transform:translateY(-100%)}' +
  'html:has([data-maker-shell][data-stage-previewing]) [data-bottom-dock]{transform:translateY(100%)}' +
  /* 🫥 FULL SCREEN (20 Nov): with the app's top bar stepped away (phone, < 701 — `useChromeAway`) the Maker's own bar is
     the top of the screen, so it keeps the notch's room itself — the room the app's bar used to keep. */
  '@media (max-width:700.98px){html[data-chrome-away] [data-maker-shell] [data-maker-toolbar]{height:auto;min-height:calc(52px + env(safe-area-inset-top,0px));padding-top:env(safe-area-inset-top,0px)}}';

/*
 * 📏 THE TOP NAV — ONE ROW AT 375 PX (owner 2026-10-05, the keynote chrome):
 *
 *   the screen you are on ("RSVP · RSVP form", truncates) · [ ↺ Undo | 👁 Preview ]
 *   (one shared pill) · ✓ Apply (green, its own pill, the count) · ⚙ Event Hub
 *   settings (2026-10-30; ✕ Exit, red, led the row until then) — every button a
 *   44 × 44 icon with its name
 *   (`MAKER_BAR_ICON`); Apply's first tap opens the Apply sheet, and only its
 *   labelled Apply publishes.
 *
 * Each item declares its phone width (`w-[…]`, or `min-w-[…]` for the one that
 * takes what is left); `lib/the-maker-keeps-the-page-on-a-phone.test.ts` adds
 * the row up and fails it over 375, or a bar button under 44 px or unnamed.
 */
export const MAKER_BAR_PHONE = {
  /* top — ‹ leads the row (20 Nov 2026: the app's bars step away, so the Maker leads out itself); ↺ left the row for ⚙. */
  leave: 'max-md:w-11',
  preview: 'max-md:w-11',
  /** ✓ Done with its word (owner 10 Dec 2026; was the bare ✓ Apply circle): 56 px — under 390 px the ✓ steps aside and
   *  the word stays, so the stage pill keeps its 110 px at 375 (drawing PR #8962 § 4). */
  applyTop: 'max-md:w-14',
  /** ⚙ Event Hub settings — the row's right end (`MenuSettingsButton`, the house 44 px icon-only button). */
  settings: 'max-md:w-11',
  /** The stage pill — it takes what is left of the row (110 px since ⇪ Share joined it, 1 Dec 2026: ‹ · pill · 👁 · ⇪ · ✓ · ⚙). */
  side: 'max-md:min-w-[110px]',
} as const;

/**
 * 🔘 A BAR BUTTON: a 44 × 44 icon, on every width (owner 2026-10-04, *"apply
 * icon · undo icon · exit icon"*). Its name is its `aria-label` (and `title`).
 */
export const MAKER_BAR_ICON =
  'sn-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink/70 transition-colors duration-sn-control ease-sn hover:bg-ink/5 hover:text-ink aria-expanded:bg-ink/[0.09] disabled:cursor-not-allowed disabled:text-ink/35 disabled:hover:bg-transparent';
/**
 * ✓ Apply: the one filled button — a GREEN circle, its own pill, on a phone
 * (owner 2026-10-05: *"apply should show a green color?"*); a desktop keeps
 * the wine circle (`bg-mulberry`, the house primary) this round.
 */
export const MAKER_BAR_APPLY =
  'sn-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-mulberry text-cream transition-colors duration-sn-control ease-sn hover:bg-mulberry-600 max-lg:bg-success-600 max-lg:hover:bg-success-700 disabled:cursor-not-allowed disabled:bg-ink/10 disabled:text-ink/60 disabled:hover:bg-ink/10';
/**
 * ✓ Done (owner 10 Dec 2026, the seat plan's word): the same filled button as `MAKER_BAR_APPLY`, grown to carry its
 * word beside ✓ — a stadium, never a bare circle. Phone width from `MAKER_BAR_PHONE.applyTop`.
 */
export const MAKER_BAR_DONE =
  'sn-press inline-flex h-11 shrink-0 items-center justify-center gap-1 rounded-full bg-mulberry px-3 text-sn-base font-semibold text-cream transition-colors duration-sn-control ease-sn hover:bg-mulberry-600 max-lg:bg-success-600 max-lg:hover:bg-success-700 max-md:px-0 disabled:cursor-not-allowed disabled:bg-ink/10 disabled:text-ink/60 disabled:hover:bg-ink/10';
/** Each bar's gap between items, and its side padding, on a phone. */
export const MAKER_BAR_PHONE_GAP_PX = 4;
export const MAKER_BAR_PHONE_SIDE_PX = 8;

/**
 * 🎞 THE SCENE STRIP NEVER SCROLLS DOWN ON A PHONE (owner, iPhone, 2026-10-05:
 * under the canvas every thumbnail was cut at its TOP — "ticket" and "RSVP"
 * sliced in half). MEASURED on the live Maker at 375 and 430 px: the strip
 * (`<ol>`, `overflow-x: auto`, which makes its Y overflow `auto` too) was 185 px
 * tall and 295 px deep. The extra 110 px were the CLOSED `(i)` bubbles of the
 * tile labels — `.sn-tip` is always in the DOM, `visibility: hidden`, hanging
 * BELOW its label — so the strip had a vertical scroll range, and a diagonal
 * swipe or Page ▾'s `scrollIntoView({ block: 'start' })` slid every tile up
 * under the strip's top edge.
 *
 * On a phone, then: a closed bubble takes no room and the strip cannot scroll
 * on Y at all. An OPEN bubble does not live in the strip either — it floats on
 * the viewport (`lib/float-open-tips.ts`): MEASURED at 375 px with the Maker in
 * Desktop view, a tile label had 81 px above it and 35 below in a 116 px strip,
 * and the longest real note (a fixed scene's "where it comes from") is 132 px,
 * so neither above nor below fits inside the strip.
 * Held by `lib/the-scene-strip-never-scrolls-down.test.ts`.
 */
export const MAKER_STRIP_PHONE = 'max-lg:overflow-y-hidden max-lg:[&_.sn-tip:not([data-open=true])]:hidden';

/*
 * 🧰 THE LOWER THIRD — every phone editing tool lives here (owner, 2026-10-05:
 * *"we only maximize the height on the lower third. and all tools can only
 * reside on the thumb area/ lower third"* → *"approve"* of
 * `prototypes/maker_lower_third_interactive_2026-10-05_fable.html`).
 *
 *   TOP NAV      ✕ · the screen you are on · [↺ | 👁] · ✓          (52 px)
 *   WORKSPACE    the page, full width — nothing editable opens over it
 *   LOWER THIRD  where you are (menu ▾ + the pick) · the navigator   (`MAKER_LT_HEIGHT`)
 *                — or, with a tool open, the collapsed column + the tool
 *
 * The shell sets `--maker-lt-h` (`MAKER_LT_HEIGHT`) and draws the lower third
 * in its flow, under the workspace. A tool is `fixed` over the lower third,
 * right of the collapsed column (`MAKER_LT_TOOL`): at 375 px it is 311 px wide.
 * Phone only (`max-lg:`) — the desktop keeps its columns.
 */
/** The lower third's height, the home indicator's room added by the shell. */
export const MAKER_LT_HEIGHT = 'clamp(216px,30dvh,236px)';
/** `MAKER_LT_HEIGHT` in px at a phone's visible height — the guard's arithmetic, the same three numbers. */
export function makerLtHeightPx(viewportH: number): number {
  return Math.min(236, Math.max(216, 0.3 * viewportH));
}
/*
 * ↕ THE LOWER THIRD CAN BE RESIZED (owner, live iPhone 2026-10-06: *"Also the
 * lower third screen can be resized up to lower half of the screen. Drag the
 * edge to resize"* — DECISION_LOG "THE LOWER THIRD CAN BE RESIZED"). The new
 * Maker only (`stagesStudio`, the one Maker since 2026-10-25): a grab handle on its top edge drags
 * it between its default (`MAKER_LT_HEIGHT`) and the LOWER HALF of the screen
 * (`MAKER_LT_HALF`), never more; a tap on the handle toggles default ↔ half.
 * The size is remembered per device as a SHARE of the screen (a convenience in
 * localStorage, `MAKER_LT_SIZE_KEY`), so a rotated phone re-clamps it. A Studio
 * tool drawn full screen rests its editor at `MAKER_LT_HALF` too.
 * The shipped Maker keeps `MAKER_LT_HEIGHT` and no handle.
 */
/** The most the lower third may take — the lower half of the screen. */
export const MAKER_LT_HALF = '50dvh';
export const MAKER_LT_HALF_SHARE = 0.5;
/* The drag's arithmetic (clamp · tap · remembered share) is `lib/maker-lt-size.ts` — it loads with
   the handle, never in the Maker's first load. */

/** The collapsed column a tool leaves on the left: the tool's name, ‹ ›, ×. */
export const MAKER_LT_COLUMN_PX = 52;
/** A tool's width at the narrowest phone, at least (owner: "make sure it doesn't feel too cramped"). */
export const MAKER_LT_TOOL_MIN_PX = 300;
/** A tool in the lower third: fixed over it, 60 px from the left (column 52 + 4 + 4), 4 px from the right. */
export const MAKER_LT_TOOL =
  'max-lg:fixed max-lg:left-[60px] max-lg:right-1 max-lg:top-auto max-lg:bottom-[calc(env(safe-area-inset-bottom)+4px+var(--maker-lift,0px))] max-lg:z-30 max-lg:h-[calc(var(--maker-lt-h)-8px)] max-lg:max-h-none max-lg:w-auto max-lg:rounded-2xl max-lg:bg-cream max-lg:shadow-none max-lg:ring-1 max-lg:ring-ink/10';

/* ─── the measuring half (pure — for the guard) ─────────────────────────── */

const PHONE_PREFIXES = ['max-md:', 'max-lg:', 'max-sm:'];
const WIDE_PREFIX = /^(sm|md|lg|xl|2xl|min-\[[^\]]+\]):/;

/** Is this class list hidden on a phone? */
export function hiddenOnPhone(classes: string): boolean {
  const tokens = classes.split(/\s+/).filter(Boolean);
  const phone = tokens.filter((t) => PHONE_PREFIXES.some((p) => t.startsWith(p))).map((t) => t.slice(t.indexOf(':') + 1));
  const base = tokens.filter((t) => !t.includes(':'));
  const display = ['hidden', 'flex', 'block', 'grid', 'inline-flex', 'contents', 'inline-block'];
  const last = (list: string[]) => [...list].reverse().find((t) => display.includes(t));
  return (last(phone) ?? last(base)) === 'hidden';
}

/** One length token → px at this viewport height (null when it is not a length this guard reads). */
function lengthPx(v: string, viewportH: number): number | null {
  // 🧰 The lower third and what sits in it (\`--maker-lt-h\`, \`MAKER_LT_HEIGHT\`).
  if (v === 'calc(var(--maker-lt-h)+var(--maker-safe-b,env(safe-area-inset-bottom)))') return makerLtHeightPx(viewportH);
  let m = /^calc\(var\(--maker-lt-h\)-(\d+)px\)$/.exec(v);
  if (m) return makerLtHeightPx(viewportH) - Number(m[1]);
  // A bar over the phone's own safe area: the inset is the device's, not the page's.
  m = /^calc\((\d+)px\+env\(safe-area-inset-[a-z]+\)\)$/.exec(v);
  if (m) return Number(m[1]);
  m = /^calc\((\d+(?:\.\d+)?)dvh-(\d+)px\)$/.exec(v);
  if (m) return (Number(m[1]) * viewportH) / 100 - Number(m[2]);
  m = /^(\d+(?:\.\d+)?)dvh$/.exec(v);
  if (m) return (Number(m[1]) * viewportH) / 100;
  m = /^(\d+)px$/.exec(v);
  if (m) return Number(m[1]);
  return null;
}

/**
 * The most this element can take of a phone's height, from its classes — a
 * fixed height, else a max-height. A percentage cap is relative to whatever
 * holds it, so it is NOT read: it returns null, and the guard fails it ("declare
 * a phone height"). Phone variants win over the base; wide variants are ignored.
 */
export function phoneHeightPx(classes: string, viewportH: number): number | null {
  const tokens = classes.split(/\s+/).filter(Boolean).filter((t) => !WIDE_PREFIX.test(t));
  const phone = tokens.filter((t) => PHONE_PREFIXES.some((p) => t.startsWith(p))).map((t) => t.slice(t.indexOf(':') + 1));
  const base = tokens.filter((t) => !t.includes(':'));
  const read = (list: string[], kind: 'h' | 'max-h'): number | null => {
    for (const t of [...list].reverse()) {
      const m = new RegExp(`^${kind}-\\[([^\\]]+)\\]$`).exec(t);
      if (m) return lengthPx(m[1]!, viewportH);
      const n = new RegExp(`^${kind}-(\\d+(?:\\.5)?)$`).exec(t);
      if (n) return Number(n[1]) * 4;
    }
    return null;
  };
  return read(phone, 'h') ?? read(phone, 'max-h') ?? read(base, 'h') ?? read(base, 'max-h');
}

export type PhoneChrome = { kind: string; classes: string; label: string };

/** Every `data-phone-chrome` element in rendered markup, with its classes (attribute order-free). */
export function phoneChromeIn(html: string): PhoneChrome[] {
  const out: PhoneChrome[] = [];
  for (const m of html.matchAll(/<[a-z]+\b[^>]*\bdata-phone-chrome="([a-z]+)"[^>]*>/g)) {
    const tag = m[0];
    const classes = /\bclass="([^"]*)"/.exec(tag)?.[1] ?? '';
    const label = /\baria-label="([^"]*)"/.exec(tag)?.[1] ?? /\bdata-phone-chrome-name="([^"]*)"/.exec(tag)?.[1] ?? m[1]!;
    if (/\shidden=""/.test(tag)) continue;
    out.push({ kind: m[1]!, classes, label });
  }
  return out;
}
