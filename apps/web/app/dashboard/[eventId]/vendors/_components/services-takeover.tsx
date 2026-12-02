'use client';

/**
 * ServicesTakeover — THE SUPPLIERS SHELL: one screen, the Maker's shape (owner
 * 2026-10-07 — *"a uni screen interface … which handles everything we have and
 * still keeps it un clumped"*; corpus `SUPPLIERS_HANDOFF_2026-10-07_fable.md`
 * PR1; prototype `prototypes/suppliers_page_2026-10-07_fable.html`).
 *
 *   the date · place line        the ONLY place the date and the place appear
 *   [Booked · Team ▾] · 3 booked · ⚙   ONE dropdown row (`PickMenu`) — at rest and pinned (2026-10-31)
 *   one body                     that swaps — nothing else on the page
 *   the cart peek                `build-cart.tsx` — rises when a supplier is
 *                                added to the build
 *
 * The line and the control are pinned under the app's top bar as the body
 * scrolls. The page's own name ("Suppliers") is the masthead's h1 for a screen
 * reader at every width and a visible title row from 1024 px only — on a phone
 * the bottom bar already names the page.
 *
 * ── EACH BODY IS A STUB, FOR NOW ───────────────────────────────────────────
 * PR1 builds the shell only. Each body mounts the SHIPPED section it will
 * replace, unchanged, so nothing is unreachable while PR2–PR4 land:
 *   Find    `shortlistSlot`  — the bench ("Cover your event"); the door to the
 *                              category marketplace is the bottom search, empty
 *   Build   `buildSlot`      — the picks, then `compareSlot`, the saved builds
 *   Booked  `teamSlot`       — the team's rows, then `budgetSlot`, the payments
 * A body is drawn when it is first shown and then KEPT (hidden, not unmounted),
 * so its own client state — an open category, a typed build name — survives a
 * switch, and nothing is drawn twice. The first paint draws ONE body.
 *
 * ── THE BUS STAYS ──────────────────────────────────────────────────────────
 * `BB_TAB_EVENT` / `goToBuildTab` (`lib/budget-build.ts`) and `?tab=` are
 * UNCHANGED for every caller. The segmented control drives the bus (a press
 * dispatches its mode's own tab key), and the bus drives the control: any tab
 * key resolves to the body that holds it (`suppliersModeOfTab`), `#svc-<tab>`
 * anchors still resolve by id, and `compare` is scrolled to inside Build.
 *
 * Retired here (PR1): the five-row "Your planning" menu, the hidden
 * `#team-find-area` and the second chat icon — the top bar's Messages icon is
 * the only inbox door.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ChevronLeft, Sparkles } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { PageMasthead } from '@/app/_components/page-masthead';
import { MenuSettingsButton } from '@/app/_components/menu-settings-button';
import {
  BUDGET_BUILD_TABS,
  TAB_META,
  tabLabel,
  tabBlurb,
  BB_TAB_EVENT,
  goToBuildTab,
  type BudgetBuildTab,
} from '@/lib/budget-build';
import {
  SUPPLIERS_MODE_TAB,
  isModeTab,
  liveBuildTally,
  suppliersModeOfTab,
  type BuildTally,
  type LiveTallyBase,
  type SuppliersMode,
} from '@/lib/suppliers-shell';
import { isExploreReplanEnabled } from '@/lib/explore-replan-flag';
import { COVERAGE_STRIP_HEADING } from '@/lib/explore-info-copy';
import { BuildCart } from './build-cart';
import { BENCH_BUILT_EVENT, benchLocalStore, builtNowIn } from './bench-local';
import { CoverRingProvider } from './cover-ring';
import { SuppliersModeContext, THUMB_SLIDE_MS } from './suppliers-mode';
import { FindSuppliersButton } from './find-suppliers-button';

/** Where the couple is, beside ‹ Suppliers, inside a body that is not the face. */
const MODE_WHERE: Record<SuppliersMode, string> = { find: 'Find suppliers', build: 'Builds', booked: 'Suppliers' };
import { followColumn } from '../../guests/_components/dock-follows-column';
import { shellBarShows } from '../../guests/_components/use-shell-bar-offset';

/** The rows take the column's edges from here up — the 2026-10-23 full-width line (`lg`). */
const COLUMN_ROWS_FROM = '(min-width: 1024px)';

// The cross-tab bus (BB_TAB_EVENT + goToBuildTab) and TAB_META live in
// @/lib/budget-build (2026-06-16) so the layout-mounted nav shares them without
// importing across _components. Re-exported here so the existing imperative
// consumer (build-compare.tsx) keeps importing goToBuildTab from
// './services-takeover' unchanged.
export { BB_TAB_EVENT, goToBuildTab };

/** DOM id for a section's scroll anchor. Keyed by the same tab keys the bus
 *  dispatches, so `goToBuildTab('compare')` resolves to `#svc-compare`. */
const sectionId = (tab: BudgetBuildTab) => `svc-${tab}`;

/** Per-section intro copy. Behind the Explore-Replan flag
 *  (`Explore_Integration_BUILD_SPEC_2026-07-29.md` §2 — one word, one concept):
 *  `compare` is "Your plans" and `budget` is "Payments". The section KEYS /
 *  anchors / bus events stay `compare` and `budget`. (PR2–PR4 redraw each
 *  body with its own heading; these are the shipped sections' own.) */
const SECTION_HEADING: Record<BudgetBuildTab, string> = {
  // The Find body's own heading is the ring's (owner 2026-10-07) — "Saved"
  // named a bench; the rows under it are the categories on the event.
  shortlist: isExploreReplanEnabled() ? COVERAGE_STRIP_HEADING : 'Saved',
  build: isExploreReplanEnabled() ? 'Picks' : 'Build your suppliers',
  budget: isExploreReplanEnabled() ? 'Payments' : 'Your budget',
  compare: isExploreReplanEnabled() ? 'Your plans' : 'Compare saved builds',
};

/** The bench's own anchors (`slfold-…` / `sltile-…`) and every `#svc-*` section
 *  land BELOW the pinned block: `--stick-h` is the top bar plus the block,
 *  measured (as the prototype measures it).
 *
 *  📌 AN OPENED CATEGORY LANDS ON THE LINE ITSELF (owner 2026-10-29, "it made the service card not placed
 *  properly"). Its head is the row's first child and pins at `--stick-h`, so the row's margin is exactly `--stick-h`:
 *  the head rests directly under the pinned row — where it will pin — and its body follows it in the flow. It was
 *  `+ 14px`, a strip the head then jumped across as the page moved. Anything INSIDE an open category (its body, a
 *  card) clears the pinned row AND that head, its own height measured (`--cat-head-h`, `lib/pin-landing.ts`). */
const LANDING_CSS =
  '[data-budget-build-takeover] .slcat [id^="slfold-"]{scroll-margin-top:calc(var(--stick-h,150px) + 14px)}' +
  '[data-budget-build-takeover] .slcat [id^="sltile-"]{scroll-margin-top:var(--stick-h,150px)}' +
  '[data-budget-build-takeover] .slcat .cat.open>.cat-collapse>.cat-body,[data-budget-build-takeover] .slcat .cat.open .cat-body :is(.vcw,[id]){scroll-margin-top:calc(var(--stick-h,150px) + var(--cat-head-h,0px))}' +
  '[data-budget-build-takeover] [id^="svc-"]{scroll-margin-top:calc(var(--stick-h,150px) + 8px)}' +
  // THE PINNED BLOCK TRAVELS WITH THE APP'S TOP BAR. On a phone the bar slides
  // away as the page scrolls down and back as it scrolls up — `.fd-topwrap` in
  // `frontdoor/front-door.css`: `transform 0.3s ease-out`, with no
  // reduced-motion exception. The block's `top` follows the bar's height, so it
  // must move for the SAME time on the SAME curve, always: it ran on Tailwind's
  // `ease-out` (a different, faster curve) and stood still under reduced
  // motion, and each time the bar came back the block reached its place first —
  // leaving a strip between the bar and the date line where the rows behind
  // showed through (controller's walk at 375, 2026-10-08).
  '[data-suppliers-stick]{transition:top var(--sn-tuck-dur) var(--sn-tuck-ease),box-shadow .3s ease-out}' +
  // ⚙ ON THE FACE THE ROW IS THE TITLE ROW (owner's phone, 2 Dec 2026; drawing S1 `Suppliers ⚙`): it does not pin, adds
  // no gutter bleed and no padding of its own — "Suppliers" and its ⚙ sit on one line, the date · place line under it.
  '[data-suppliers-stick][data-sup-title-row]{position:relative;top:auto;margin-left:0;margin-right:0;padding:0;min-height:44px;background:none;box-shadow:none}';
// 🛒 FIND · BUILD · BOOK — SEARCH · CART · ORDERS (owner 2026-11-17: *"technically this is like search, view cart and
// ordered on a shopping app"* · *"the find build book"*; drawing v15 `shoprow`). Three plain steps, each an icon with
// its read badge and its word, then the ⚙ — the same at rest and pinned. It OVERTURNS the 30 Oct one-selector rule for
// Suppliers only (his words, 17 Nov): the Find ▾ dropdown, both fractions and the ▶ next button are gone.

/** Each step's icon — the drawing's search · cart · box. */

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function ServicesTakeover({
  eventId,
  initialTab = 'shortlist',
  factsSlot,
  tally: drawnTally,
  liveTally = null,
  shortlistSlot,
  buildSlot,
  buildBody,
  budgetSlot,
  compareSlot,
  premium = false,
  teamSlot,
  bookedSlot,
  settingsSlot,
  settingsOpenAtFirst = false,
}: {
  eventId: string;
  /**
   * ⚙ SUPPLIERS ⚙'S SHEET ROWS (owner 2026-10-27, "SUPPLIERS GETS ITS ⚙ — THE SUPPLIER SETTINGS MOVE THERE"), drawn by
   * the page (`suppliers-settings-rows.tsx`). Given → the menu's ONE ⚙ ends the Find · Build · Booked row, which is
   * also the pinned row ("EVERY MENU'S ⚙ RIDES ITS PINNED ROW TOO"). Absent (a lab, the loading screen) → no ⚙.
   */
  settingsSlot?: ReactNode;
  /** `?settings=1` — the sheet is open on arrival (a moved row's old address forwards here). */
  settingsOpenAtFirst?: boolean;
  /** The `?tab=` the page arrived with (the lock door, a checklist deep link,
   *  the finished-event summary) — the FIRST paint is already that body. */
  initialTab?: BudgetBuildTab;
  /**
   * The date · place line (`date-place-line.tsx`). Server-rendered by the page
   * — it owns the event read — and only PLACED here, pinned with the control.
   */
  factsSlot?: ReactNode;
  /** "Build 2/5" and the build's money — `buildTally` over the page's own plan
   *  model (`lib/suppliers-shell.ts`). */
  tally: BuildTally;
  /** The inputs `tally` was counted from — so a press that answers in place (Add to build) moves Build N/M and
   *  the cart peek at once (`liveBuildTally`). Null: the page's numbers as drawn. */
  liveTally?: LiveTallyBase | null;
  /** "2 booked" — counted from the same rows the Book body draws. (No longer on the row — kept for the lab.) */
  bookedCount: number;
  /** 🛒 The cart badge — no longer drawn: the face has no segments to carry it (owner 1 Dec 2026). Kept for callers. */
  cartCount?: number;
  /** 📦 The orders badge — no longer drawn (the face IS Book, its rows say what waits). Kept for callers. */
  ordersCount?: number;
  /** The team, as rows — booked first, one next step each (`team-rows.tsx`). */
  teamSlot?: ReactNode;
  /**
   * THE BOOKED BODY, WHOLE (`booked-slot.tsx`, Suppliers PR4): Waiting for
   * their yes · Booked · Budget, each under its own heading. When given it IS
   * the body — `teamSlot` and `budgetSlot` are then not drawn.
   */
  bookedSlot?: ReactNode;
  shortlistSlot?: ReactNode;
  buildSlot?: ReactNode;
  /**
   * THE BUILD BODY, WHOLE (Suppliers PR3 — `build-body.tsx`): "This build" and
   * "All builds" under their own headings, carrying the `#svc-build` and
   * `#svc-compare` anchors themselves. Given → it is the Build body, and
   * `buildSlot` / `compareSlot` are not drawn.
   */
  buildBody?: ReactNode;
  budgetSlot?: ReactNode;
  compareSlot?: ReactNode;
  /** Setnayan AI active for this event → the crest strip saying smart matching
   *  and the watch guard are on. Purely presentational. */
  premium?: boolean;
}) {
  // 🧮 COUNTED AGAIN AT EACH PRESS (batch-3 walk, 2026-10-13): the bench answers Add to build in place and says so
  // (`BENCH_BUILT_EVENT`); Build N/M and the cart peek re-count from the page's own inputs with each pick as it
  // stands now — no page render. The leave-Find refresh brings the page's own numbers, which then agree.
  const [builtTick, setBuiltTick] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(settingsOpenAtFirst);
  useEffect(() => {
    const onBuilt = () => setBuiltTick((n) => n + 1);
    window.addEventListener(BENCH_BUILT_EVENT, onBuilt);
    return () => window.removeEventListener(BENCH_BUILT_EVENT, onBuilt);
  }, []);
  const tally = useMemo(
    () => (liveTally ? liveBuildTally(liveTally, (v, g, drawn) => builtNowIn(benchLocalStore(eventId), v, g, drawn)) : drawnTally),
    // `builtTick`: the store is a module map — the event is what says it moved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [liveTally, drawnTally, eventId, builtTick],
  );
  const firstMode = suppliersModeOfTab(initialTab);
  const [mode, setMode] = useState<SuppliersMode>(firstMode);
  // Drawn when first shown, then kept: a body's own state survives a switch.
  const [seen, setSeen] = useState<ReadonlySet<SuppliersMode>>(() => new Set([firstMode]));
  const modeRef = useRef<SuppliersMode>(firstMode);
  const rootRef = useRef<HTMLElement>(null);
  const stickRef = useRef<HTMLDivElement>(null);

  // ── A BODY'S FLOATING ROW LEAVES FIRST (BUTTON_RULE rule 5) ───────────────
  // Find draws a thumb row into <body> (`find-thumb-row.tsx`). It says here
  // whether it is up (`thumbUp`); when the couple asks for another body while
  // it is, the shell says `leaving`, the row slides down, and only then does
  // the body swap. No row up → no wait.
  const thumbUp = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const leaveTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (leaveTimer.current != null) window.clearTimeout(leaveTimer.current);
    },
    [],
  );

  // ── ONE DOOR INTO A SECTION: the segmented control, the bus, `?tab=` ─────
  const goToSection = useCallback((next: BudgetBuildTab, smooth = true) => {
    const nextMode = suppliersModeOfTab(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', next);
      window.history.replaceState(null, '', url);
    } catch {
      // URL/history unavailable — the body still swaps, client-only.
    }
    const land = () => {
      // The body swaps with NO scroll jump: a mode opens at its top (as the
      // prototype does); only a section INSIDE a mode (`compare`) is scrolled to.
      if (isModeTab(next)) {
        window.scrollTo({ top: 0 });
        return;
      }
      document.getElementById(sectionId(next))?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
    };
    const swap = () => {
      leaveTimer.current = null;
      modeRef.current = nextMode;
      // Committed NOW, not on the next render: a caller that scrolls to a row
      // of the body it just asked for (the Build body's "open this category"
      // doorway → the bench) must find that body on screen.
      flushSync(() => {
        setMode(nextMode);
        setSeen((s) => (s.has(nextMode) ? s : new Set(s).add(nextMode)));
        // The wait is over — and a second press on the body being left ends it
        // too, so its row comes back up.
        setLeaving(false);
      });
      land();
    };
    if (leaveTimer.current != null) window.clearTimeout(leaveTimer.current);
    if (nextMode !== modeRef.current && thumbUp.current && !prefersReducedMotion()) {
      setLeaving(true);
      leaveTimer.current = window.setTimeout(swap, THUMB_SLIDE_MS);
      return;
    }
    swap();
  }, []);

  // `?tab=` may have been written (replaceState) while this page was still
  // loading — after the server chose the first body. Adopt the live one once.
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (!t || !(BUDGET_BUILD_TABS as readonly string[]).includes(t)) return;
    const tab = t as BudgetBuildTab;
    if (suppliersModeOfTab(tab) === modeRef.current && isModeTab(tab)) return;
    // One frame later, so the body has laid out before anything is measured.
    const r = requestAnimationFrame(() => goToSection(tab, false));
    return () => cancelAnimationFrame(r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Slots and the nav request a section via the `bb:tab` CustomEvent (see
  // goToBuildTab). The contract is UNCHANGED for callers — the listener swaps
  // the body that holds the section.
  useEffect(() => {
    const onTab = (e: Event) => {
      const next = (e as CustomEvent<BudgetBuildTab>).detail;
      if (!next || !BUDGET_BUILD_TABS.includes(next)) return;
      // ⚙ "Plan and compare builds" asks from inside the sheet — the sheet closes as the body swaps.
      setSettingsOpen(false);
      goToSection(next);
    };
    window.addEventListener(BB_TAB_EVENT, onTab);
    return () => window.removeEventListener(BB_TAB_EVENT, onTab);
  }, [goToSection]);

  // ── THE PINNED BLOCK SITS UNDER THE APP'S TOP BAR ────────────────────────
  // The bar slides away on a phone as the page scrolls (`data-hidden`), so its
  // height is MEASURED, never assumed (the Guests screen does the same):
  //   --sup-top   the top bar's height while it shows, else 0
  //   --stick-h   that plus this block — where a pinned row under it sits
  useEffect(() => {
    const root = rootRef.current;
    const stick = stickRef.current;
    if (!root || !stick) return;
    const bar = document.querySelector<HTMLElement>('.shell-topbar');
    // Written only when a value CHANGES: this runs on every scroll frame, and a
    // custom property re-set to itself still costs the page a style pass.
    let lastTop = -1;
    let lastStick = -1;
    // ⚡ EVERY READING FIRST, THEN THE WRITES (speed pass 24 Nov 2026, measured at 390 px, 4× CPU): a write to `--sup-top`
    // between two readings made the browser lay the whole page out again for the next one — three layouts per call,
    // ~350 ms of the main thread on the Suppliers page's mount. "Stuck" is read before `--sup-top` moves the row, as it
    // was in effect before (the row's `top` follows over .3s, and `transitionend` asks again once it has arrived).
    const sync = () => {
      const top = shellBarShows(bar) ? bar.getBoundingClientRect().height : 0;
      // On the face the row is the title row, not pinned: it adds nothing to where a row head pins.
      const stickH = stick.hasAttribute('data-sup-title-row') ? 0 : stick.offsetHeight;
      const stuck = window.scrollY > 0 && stick.getBoundingClientRect().top <= top + 1;
      if (top !== lastTop) {
        lastTop = top;
        root.style.setProperty('--sup-top', `${top}px`);
      }
      if (top + stickH !== lastStick) {
        lastStick = top + stickH;
        root.style.setProperty('--stick-h', `${top + stickH}px`);
      }
      stick.toggleAttribute('data-stuck', stuck);
    };
    sync();
    const mo = bar ? new MutationObserver(sync) : null;
    if (bar) mo?.observe(bar, { attributes: true, attributeFilter: ['data-hidden', 'style', 'class'] });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
    ro?.observe(stick);
    window.addEventListener('resize', sync);
    window.addEventListener('scroll', sync, { passive: true });
    // 📌 The row's `top` follows the bar over .3s; the bar hides AFTER the last scroll event, so "stuck" is asked again
    // once the row has arrived — measured mid-slide it read "not stuck" and the folded row never showed (WebKit walk,
    // 2026-10-30: scrolled 450 px, row at the top, no fold).
    stick.addEventListener('transitionend', sync);
    return () => {
      mo?.disconnect();
      ro?.disconnect();
      window.removeEventListener('resize', sync);
      window.removeEventListener('scroll', sync);
      stick.removeEventListener('transitionend', sync);
    };
    // The face's title row and Find's / Build's pinned row are one element: read again when the mode turns it.
  }, [mode]);

  // ── ONE BODY COLUMN: THE THUMB ROWS SIT UNDER IT (owner 2026-10-23, "bottom search bar is misaligned") ──
  // Find's thumb row, Build's bar and the cart peek are portaled into <body> and pinned to the bottom edge, so CSS
  // cannot give them this column's edges. The Guests dock's own mechanism writes them on the document root —
  // `--sup-col-left` / `--sup-col-right` / `--sup-col-w` — FROM 1024 ONLY: below it nothing is written and each row's
  // `var(…, fallback)` is its tablet place, unchanged (`the-thumb-row-shares-the-column.test.ts`).
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof window.matchMedia !== 'function') return;
    const desk = window.matchMedia(COLUMN_ROWS_FROM);
    let stop: (() => void) | null = null;
    const apply = () => {
      stop?.();
      stop = desk.matches
        ? followColumn(root, { target: document.documentElement, left: '--sup-col-left', right: '--sup-col-right', width: '--sup-col-w' })
        : null;
    };
    apply();
    desk.addEventListener('change', apply);
    return () => {
      desk.removeEventListener('change', apply);
      stop?.();
    };
  }, []);

  const drawn = (m: SuppliersMode) => m === mode || seen.has(m);
  const modeState = useMemo(() => ({ mode, leaving, thumbUp }), [mode, leaving]);
  // 📅 The date · place line — ONE element, placed by the mode: above Find's / Build's pinned row (it scrolls away), and
  // under the face's title row (drawing S1).
  const factsLine = factsSlot ? (
    <div className={mode === 'booked' ? 'pt-1' : 'pt-2.5'} data-suppliers-facts="">
      {factsSlot}
    </div>
  ) : null;

  return (
    /* 🔴 THE APP'S TOP BAR STAYS ON SUPPLIERS (owner 2026-10-05). This section
       once injected `.shell-topbar{display:none}` below 1024 px, from the days
       it was a full-screen "focus mode" takeover. It is a tab like Guests —
       the pinned block below sits UNDER the bar, never instead of it.
       `suppliers-keeps-the-shell-bar.test.ts` stops the hide coming back. */
    /* 🖥 ONE BODY COLUMN, FULL WIDTH FROM 1024 (owner 2026-10-23, "shouldn't home, guests and suppliers maximize
       the width as well?" → yes; prototype `home_service_widgets_2026-10-23.html` D4/D5 — supersedes the 19 Oct
       64-rem stage and the list's 820-px column). body = viewport − rail − 2 × 32, no cap; the date · place line,
       Find · Build · Booked, the list and the thumb row share its one left edge and one width. */
    <CoverRingProvider>
    <section ref={rootRef} data-budget-build-takeover="" data-suppliers-mode={mode} className="mx-auto w-full max-w-5xl lg:max-w-none">
      <style>{LANDING_CSS}</style>

      {/* The page's name: the shared masthead's h1, DRAWN at every width (walkthrough 5 § 2d, owner 1 Dec 2026 "Build
          all": "A 'Suppliers' title, like every other page" — the page used to open on the date and place). One h1;
          `<PageMasthead shown>` is the shipped component — never re-drawn. */}
      {/* ⚙ ON THE TITLE ROW ON THE FACE (owner's phone, 2 Dec 2026: "a lone ⚙ floats on its own row, with a big empty gap
          above it"; drawing S1 `Suppliers ⚙`): on Booked the row below holds the title and its ⚙ (and, from 1024, Find
          suppliers) and comes FIRST; inside Find or Build the title stays here and the row is the pinned way back. The
          row keeps its one place among these children, so its element (and its measuring) is never re-made. */}
      {mode === 'booked' ? null : <PageMasthead title="Suppliers" shown />}

      {/* ── THE DATE · PLACE LINE — plain content now: it scrolls away under the pinned row (owner 2026-10-27,
          "suppliers, make that 2 row pinned collapse to 1 row" → "pinned approve", Suppliers A). It is still the
          ONLY place the date and the place appear (2026-10-07); each value still opens its sheet. */}
      {mode === 'booked' ? null : factsLine}

      {/* ── 📌 PINNED: ONE row, at rest and pinned alike — `[Booked ▾]` · its count · ⚙ (owner 2026-10-30
          "all yes", DECISION_LOG "ONE SELECTOR FOR EVERY PAGE"; 2026-10-31 *"Suppliers. needs to have that drop down
          effect"*; 2026-11-02 Find · Build · Booked only — "BOOKED IS JUST THE TEAM"). The one shared dropdown (`PickMenu`, its compact face — never a local look), never a segmented row.
          `.sn-ambient` is the page's own ground, so the row reads as the page, not a box; it spans the column's gutters
          so rows scroll clean under it. 🔒 lib/the-pinned-row-is-one-row.test.ts · lib/suppliers-one-dropdown.test.ts */}
      <div
        ref={stickRef}
        data-suppliers-stick=""
        className="sn-ambient sticky top-[var(--sup-top,0px)] z-[15] -mx-4 flex min-h-[52px] items-center gap-2 px-4 py-1.5 data-[stuck]:shadow-[0_1px_0_rgb(var(--color-ink)/0.1)] sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0"
        data-sup-title-row={mode === 'booked' ? '' : undefined}
        data-tour="suppliers-segments"
        data-first-row=""
      >
        {/* 🧭 NO SEGMENTS ON THE FACE (owner 1 Dec 2026, drawing `event_dashboard_simpler_2026-12-01` S1 — it retires the
            2026-10-30 Find · Build · Booked face; inside each, the contract stands). The face is booked + still needed;
            Find is the "Find suppliers" button and Build is a row in ⚙. Inside Find or Build this row is the way back. */}
        {mode === 'booked' ? (
          <div className="min-w-0 flex-1">
            <PageMasthead title="Suppliers" shown />
          </div>
        ) : (
          <nav aria-label="Suppliers" className="flex min-w-0 items-center gap-2" data-sup-back="">
            <ActionButton
              tone="neutral"
              icon={ChevronLeft}
              label="Suppliers"
              name="Back to your suppliers"
              onClick={() => goToBuildTab(SUPPLIERS_MODE_TAB.booked)}
            />
            <span className="truncate text-sn-lg font-semibold text-ink" aria-current="page" data-sup-where={mode}>
              {MODE_WHERE[mode]}
            </span>
          </nav>
        )}
        {mode === 'booked' ? null : <span className="min-w-0 flex-1" aria-hidden />}
        {/* 🖥 From 1024 "Find suppliers" sits in this row (the desktop frame); below it, in the face's thumb row. */}
        {mode === 'booked' ? (
          <span className="hidden lg:contents" data-sup-find-desk="">
            <FindSuppliersButton />
          </span>
        ) : null}
        {/* ⚙ The row ends with the menu's ONE ⚙ (owner 2026-10-27) — at rest and pinned, the same button. */}
        {settingsSlot ? (
          <MenuSettingsButton menu="suppliers" open={settingsOpen} onOpenChange={setSettingsOpen}>
            {settingsSlot}
          </MenuSettingsButton>
        ) : null}
      </div>

      {/* On the face the date · place line sits under the title row (drawing S1). */}
      {mode === 'booked' ? factsLine : null}

      {/* ── ONE BODY ────────────────────────────────────────────────────────
          One column at every width — the section's own width on a computer (owner 2026-10-23). */}
      <SuppliersModeContext.Provider value={modeState}>
      <div className="min-w-0 pt-4">
        {drawn('find') ? (
          <div data-suppliers-body="find" hidden={mode !== 'find'}>
            {/* Room for Find's thumb row is the row's OWN, at every width: it publishes `--sn-thumb-room` and the
                column pads by it (lib/thumb-room.ts). This div's old `max-tab:pb-16` was phone-only — from #6858 the
                computer's row spans the column and the last line hid under it (owner 2026-10-25). */}
            <div>
              {/* NO SECOND DOOR TO FIND (owner 2026-10-21 — "Why do i have this
                  find supplier button? When we have the search bar at the
                  bottom?"). The bottom search is the one door: tapped empty it
                  opens the Find page's own category list (`find-thumb-row.tsx`). */}

              {/* ── THE HONESTY STRING (B2, 2026-08-14) ──────────────────────
                  `premium` is `aiActive`, and while the AI paywall is off that
                  is true for every event — so this says the features are on
                  and free right now, which holds in both worlds. Gold is the
                  ACCENT only (UI-only at 3.37:1): legal on the icon, never on
                  the sentence beside it. */}
              {premium ? (
                // Read, not pressed: it sits on the page and the topic ends in
                // a divider (owner 2026-10-11 — a frame only on what is pressed).
                <p data-sai-line="" className="mb-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-ink/15 pb-3">
                  <Sparkles className="h-4 w-4 shrink-0 text-terracotta" strokeWidth={2} aria-hidden />
                  <span className="text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">
                    Setnayan&nbsp;AI
                  </span>
                  <span className="text-xs text-ink/70">
                    Smart matching, fit scoring, and the watch guard are on — free while we are in launch.
                  </span>
                </p>
              ) : null}

              <ServiceSection tab="shortlist" heading={SECTION_HEADING.shortlist}>
                {shortlistSlot ?? <SectionStub tab="shortlist" />}
              </ServiceSection>
            </div>
          </div>
        ) : null}

        {drawn('build') ? (
          <div data-suppliers-body="build" hidden={mode !== 'build'}>
            {buildBody ? (
              buildBody
            ) : (
            <div className="space-y-8">
              <ServiceSection tab="build" heading={SECTION_HEADING.build}>
                {buildSlot ?? <SectionStub tab="build" />}
              </ServiceSection>
              {/* The saved builds, side by side — its own key on the bus
                  (`compare`), so "Your plans" doorways still land on it. */}
              <ServiceSection tab="compare" heading={SECTION_HEADING.compare}>
                {compareSlot ?? <SectionStub tab="compare" />}
              </ServiceSection>
            </div>
            )}
          </div>
        ) : null}

        {drawn('booked') ? (
          <div data-suppliers-body="booked" hidden={mode !== 'booked'}>
            {bookedSlot ? (
              <div data-booked-slot="">{bookedSlot}</div>
            ) : (
            <div className="space-y-8">
              {teamSlot ? <div data-team-slot="">{teamSlot}</div> : null}
              <ServiceSection tab="budget" heading={SECTION_HEADING.budget}>
                {budgetSlot ?? <SectionStub tab="budget" />}
              </ServiceSection>
            </div>
            )}
          </div>
        ) : null}
      </div>
      </SuppliersModeContext.Provider>

      <BuildCart tally={tally} />
    </section>
    </CoverRingProvider>
  );
}

/**
 * One section of a body: an anchored `<section>` with a serif heading — the
 * shipped section, drawn whole. (The "Show" / "Hide" disclosure that used to
 * fold Payments and Your plans is gone with the one tall scroll that needed
 * it: a body shows one thing, so nothing of it is folded away.)
 */
function ServiceSection({
  tab,
  heading,
  children,
}: {
  tab: BudgetBuildTab;
  heading: string;
  children: ReactNode;
}) {
  const blurb = tabBlurb(tab);
  // 📋 FIND'S HEADER FOLDED INTO THE PINNED ROW (owner 2026-11-12, the organized-Find prototype — it overturns the
  // 2026-10-26 "Cover your event ⓘ · N of M covered" block): the count sits beside Find ▾ and its bar along the row's
  // foot — and since 2026-11-17 it is one quiet line atop Build (`CoveredLine`). The heading stays for a screen reader.
  const folded = tab === 'shortlist' && isExploreReplanEnabled();
  return (
    // Lands below the pinned block when scrolled to (`LANDING_CSS`).
    <section
      id={sectionId(tab)}
      aria-labelledby={`${sectionId(tab)}-h`}
      // 💾 The budget and the plans' totals are money — never kept as
      // last-seen data (lib/last-seen).
      data-money={tab === 'budget' || tab === 'compare' ? '' : undefined}
    >
      <header className={folded ? 'sr-only' : 'mb-4'}>
        <h2 id={`${sectionId(tab)}-h`} className={folded ? undefined : 'text-[17px] font-semibold leading-tight text-ink'}>
          {heading}
        </h2>
        {folded ? null : <p className="mt-0.5 text-sm text-ink/70">{blurb}</p>}
      </header>
      <div id={`${sectionId(tab)}-body`}>{children}</div>
    </section>
  );
}

/** Fallback body when a slot isn't supplied (e.g. a slot still being built). */
function SectionStub({ tab }: { tab: BudgetBuildTab }) {
  const { icon: Icon } = TAB_META[tab];
  const blurb = tabBlurb(tab);
  const label = tabLabel(tab);
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-terracotta/10 text-terracotta">
        <Icon className="h-6 w-6" strokeWidth={1.5} aria-hidden />
      </span>
      <h3 className="text-lg font-semibold text-ink">{label}</h3>
      <p className="text-sm text-ink/70">{blurb}</p>
      <p className="mt-1 text-xs text-ink/70">Coming together as we build this out.</p>
    </div>
  );
}
