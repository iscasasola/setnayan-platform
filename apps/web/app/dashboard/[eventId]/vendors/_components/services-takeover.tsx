'use client';

/**
 * ServicesTakeover — THE SUPPLIERS SHELL. Since 3 Dec 2026 it is a shopping app with two views (owner, "Approve it";
 * DECISION_LOG 2026-12-03 "OWNER APPROVED"; drawing `prototypes/suppliers_simplest_2026-12-02/` S1 · S7 · D1):
 *
 *   Suppliers                                   ⚙      the title row (the masthead's h1 + the menu's ONE ⚙)
 *   Jun 12, 2027 · Tagaytay · 2 quotes in · 1 to pay   the date · place line, and what waits (opens My list)
 *   [ Find | My list 6 ]                               the ONE switch — pinned under the app's top bar
 *   one body                                           Find (`find-grid.tsx`) or My list (`my-list.tsx`)
 *
 * From 1024 the drawing's D1 lays Find on the left and My list on the right, so there is no switch to press there.
 * The Build tab is gone (the Sets PR, drawing S11 · S12): its saved builds are My list's sets, behind Sets ▾.
 *
 * ── THE BUS STAYS ──────────────────────────────────────────────────────────
 * `BB_TAB_EVENT` / `goToBuildTab` (`lib/budget-build.ts`) and `?tab=` are UNCHANGED for every caller. The switch
 * drives the bus (a press dispatches its view's own tab key) and the bus drives the switch: any tab key resolves to the
 * body that holds it (`suppliersModeOfTab`) — `shortlist` is Find; `budget`, `build` and `compare` are My list.
 * The top bar's Messages icon is the only inbox door.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { List, Search } from 'lucide-react';
import { PillSelector } from '@/app/_components/pill-selector';
import { formatCount } from '@/lib/format-number';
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
  SUPPLIERS_MODE_LABEL,
  SUPPLIERS_MODE_TAB,
  SUPPLIERS_SWITCH,
  isModeTab,
  liveBuildTally,
  suppliersModeOfTab,
  type BuildTally,
  type LiveTallyBase,
  type SuppliersMode,
} from '@/lib/suppliers-shell';
import { BuildCart } from './build-cart';
import { BENCH_BUILT_EVENT, benchLocalStore, builtNowIn } from './bench-local';
import { SuppliersModeContext, THUMB_SLIDE_MS } from './suppliers-mode';
import { LIST_ADDED_EVENT } from '@/lib/find-grid';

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
  findSlot,
  listSlot,
  listCount = 0,
  waitsLine = null,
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
  /**
   * 🛍 FIND (owner 3 Dec 2026, drawing S1) — the service-card grid (`find-grid.tsx`), server-drawn by the page.
   */
  findSlot?: ReactNode;
  /** 🛒 MY LIST (drawing S7) — the cart (`my-list.tsx`), server-drawn by the page. */
  listSlot?: ReactNode;
  /** Everyone on My list — the switch's badge. Moves at an Add (`LIST_ADDED_EVENT`). */
  listCount?: number;
  /** "2 quotes in · 1 to pay" after the date · place line (`listWaitsWords`) — null when nothing waits. */
  waitsLine?: string | null;
}) {
  // 🧮 COUNTED AGAIN AT EACH PRESS (batch-3 walk, 2026-10-13): the bench answers Add to build in place and says so
  // (`BENCH_BUILT_EVENT`); Build N/M and the cart peek re-count from the page's own inputs with each pick as it
  // stands now — no page render. The leave-Find refresh brings the page's own numbers, which then agree.
  const [builtTick, setBuiltTick] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(settingsOpenAtFirst);
  // 🛒 An Add in Find answers at once: the switch's badge counts one more before the page's own read comes back.
  const [addedSince, setAddedSince] = useState(0);
  useEffect(() => setAddedSince(0), [listCount]);
  useEffect(() => {
    const onAdded = () => setAddedSince((n) => n + 1);
    window.addEventListener(LIST_ADDED_EVENT, onAdded);
    return () => window.removeEventListener(LIST_ADDED_EVENT, onAdded);
  }, []);
  const listCountNow = listCount + addedSince;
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
      const section = isModeTab(next) ? null : document.getElementById(sectionId(next));
      if (!section) {
        window.scrollTo({ top: 0 });
        return;
      }
      section.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
    };
    const swap = () => {
      leaveTimer.current = null;
      modeRef.current = nextMode;
      // Committed NOW, not on the next render: a caller that scrolls to a row
      // of the body it just asked for (the Build body's "open this category"
      // doorway → the bench) must find that body on screen.
      flushSync(() => {
        setMode(nextMode);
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

  const modeState = useMemo(() => ({ mode, leaving, thumbUp }), [mode, leaving]);
  const switchOptions = SUPPLIERS_SWITCH.map((m) => {
    const Icon = m === 'find' ? Search : List;
    return {
      key: m,
      label: (
        <span className="inline-flex items-center gap-1.5">
          <Icon className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
          {SUPPLIERS_MODE_LABEL[m]}
          {m === 'list' && listCountNow > 0 ? (
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-cat-asked px-1.5 text-sn-xs font-semibold text-cream" data-list-count="">
              {formatCount(listCountNow)}
            </span>
          ) : null}
        </span>
      ),
    };
  });

  // ⚙ ONE mount (`every-menu-has-one-settings-button.test.ts`): at the right end of the date · place line (owner 11 Dec
  // 2026: the title row is gone). The page always hands that line (`DatePlaceLine`, or its "Couldn't load" line), so the
  // ⚙ never needs a row of its own.
  const gear = settingsSlot ? (
    <MenuSettingsButton menu="suppliers" open={settingsOpen} onOpenChange={setSettingsOpen}>
      {settingsSlot}
    </MenuSettingsButton>
  ) : null;


  return (
    /* 🔴 THE APP'S TOP BAR STAYS ON SUPPLIERS (owner 2026-10-05). This section
       once injected `.shell-topbar{display:none}` below 1024 px, from the days
       it was a full-screen "focus mode" takeover. It is a tab like Guests —
       the pinned block below sits UNDER the bar, never instead of it.
       `suppliers-keeps-the-shell-bar.test.ts` stops the hide coming back. */
    <section ref={rootRef} data-budget-build-takeover="" data-suppliers-mode={mode} className="mx-auto w-full max-w-5xl lg:max-w-none">
      <style>{LANDING_CSS}</style>

      {/* 🛒 FIND · MY LIST (owner 3 Dec 2026, drawing `suppliers_simplest_2026-12-02` S1): the date · place line (with
          what waits on them — a press opens My list) and the ⚙ at its right end, then the ONE switch, `Find | My list`,
          which pins. NO TITLE ROW (owner 11 Dec 2026, pointing at "Suppliers": *"These Title/Headers are not needed
          anymore. they take up a row with no function?"* — his 21 Aug rule, `page-masthead.tsx`): the one h1 is the
          house masthead's screen-reader-only one. */}
      <PageMasthead title="Suppliers" />

      {factsSlot || waitsLine || gear ? (
        <div className="flex items-center gap-2" data-suppliers-facts-row="">
          <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 pt-1" data-suppliers-facts="">
            {factsSlot}
            {waitsLine ? (
              <button
                type="button"
                className="text-sn-sm text-ink/80 underline decoration-dotted underline-offset-4"
                data-suppliers-waits=""
                onClick={() => goToBuildTab(SUPPLIERS_MODE_TAB.list)}
              >
                {/* No dot before it: on a phone this takes the next line, which then began with one (24 Dec 2026). */}
                {waitsLine}
              </button>
            ) : null}
          </div>
          {gear}
        </div>
      ) : null}

      {/* 📌 PINNED: the switch (Find · My list). */}
      <div
        ref={stickRef}
        data-suppliers-stick=""
        className="sn-ambient sticky top-[var(--sup-top,0px)] z-[15] -mx-4 mt-2 flex min-h-[52px] items-center gap-2 px-4 py-1.5 data-[stuck]:shadow-[0_1px_0_rgb(var(--color-ink)/0.1)] sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 lg:data-[sup-switch]:hidden"
        // From 1024 Find and My list sit side by side (D1), so the switch has nothing to switch.
        data-sup-switch=""
        data-tour="suppliers-segments"
        data-first-row=""
      >
        <PillSelector
          label="Suppliers"
          value={mode}
          options={switchOptions}
          onPick={(m) => goToSection(SUPPLIERS_MODE_TAB[m])}
          data="suppliers-switch"
        />
      </div>

      {/* ── ONE BODY ────────────────────────────────────────────────────────
          One column at every width — the section's own width on a computer (owner 2026-10-23). From 1024 the drawing's
          D1 puts the Find on the left and My list on the right, like a cart beside the store, so both are drawn and
          there is no switch to press there (`lg:` below). */}
      <SuppliersModeContext.Provider value={modeState}>
      <div className="min-w-0 pt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-6">
        <div data-suppliers-body="find" className={mode === 'find' ? '' : 'max-lg:hidden'}>
          <section id={sectionId('shortlist')} aria-label="Find">
            {findSlot ?? <SectionStub tab="shortlist" />}
          </section>
        </div>

        <div data-suppliers-body="list" className={mode === 'list' ? '' : 'max-lg:hidden'}>
          <section id={sectionId('budget')} aria-label="My list" data-money="">
            <h2 className="mb-3 hidden text-sn-lg font-semibold text-ink lg:block">{SUPPLIERS_MODE_LABEL.list}</h2>
            {/* Its own box: a server-drawn slot beside the heading would sit in a children array. */}
            <div>{listSlot ?? <SectionStub tab="budget" />}</div>
          </section>
        </div>
      </div>
      </SuppliersModeContext.Provider>

      <BuildCart tally={tally} />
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
