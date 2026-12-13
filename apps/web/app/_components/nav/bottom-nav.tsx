'use client';

/**
 * BottomNav — THE canonical bottom navigation for the whole app.
 *
 * 🔒 UNBREAKABLE TEMPLATE (owner-locked 2026-06-13 ·
 *    project_setnayan_bottom_nav_canonical · DECISION_LOG 2026-06-13).
 * Every bottom-nav surface — customer dashboard, vendor dashboard,
 * admin/HQ — mounts THIS component and passes only its own tabs. No
 * surface hand-rolls a bar. The matching lint guard
 * (scripts/lint-bottom-nav.mjs) fails the build if a `*bottom-nav*`
 * wrapper is added that does not delegate here.
 *
 * THE LOCKED INTERACTION (measured off Instagram's Liquid-Glass bar):
 *  - Frosted-glass stadium bar (translucent --m-paper + backdrop-blur).
 *  - Active indicator = a FULL stadium pill that fills its tab cell and
 *    TRAVELS ON RELEASE (selection commits on finger-up → the route
 *    changes → the active index flips → the pill glides over) with a
 *    spring + a subtle horizontal "liquid" stretch (.nav-pill-stretch).
 *  - Press feedback = a diffused WHITE light that blooms under the finger
 *    ON PRESS-DOWN (pointerdown, not release): it fills the pill
 *    top-to-bottom solid and feathers only at the left/right ends (tall
 *    element clipped by the row's overflow-hidden), fading on release.
 *  - The pressed icon grows while held, settles on release.
 *  This nav treatment SUPERSEDES the generic .sn-bounce for bottom navs.
 *
 * CENTRAL TUNING: the four motion knobs live as CSS custom props on the
 * nav root (--bn-dur / --bn-grow / --bn-glow / --bn-stretch). Retune the
 * whole app's nav feel by editing those four values here — nowhere else.
 * Owner-locked baseline 2026-06-13: 500ms · grow 1.15 · glow 1.2 ·
 * stretch 1.1 · white light. ⏱ The duration moved to 0.7 s on 18 Nov 2026
 * (owner: *"move bottom nav to 0.7s"*) — `--bn-dur` reads `--sn-m-rise`.
 *
 * SCOPE: mobile-only (`lg:hidden`). ⚓ AN ANCHORED BAR (2026-09-25) — it
 * sits FLUSH on the bottom edge inside <BottomDock>, edge to edge, and the
 * dock's own padding covers the home-indicator safe area, so nothing scrolls
 * visibly beneath it. It USED to be a floating pill (inset 14px, 12px above
 * the safe area, rounded-full — owner-locked 2026-06-13). The owner, testing
 * the iOS app on 2026-09-25: *"the bottom nav is not fixed."* It was
 * `position: fixed` all along; what read as loose was the page showing
 * through the 12px gap and the 14px margins, which a native tab bar never
 * does (DESIGN_BRIEF_2026-09-24, Mobile Portrait: "a persistent bottom
 * navigation bar", native app shell). The interaction lock — the traveling
 * pill, the press light, the icon grow, the four knobs — is untouched: those
 * are INSIDE the bar. Evenly distributed columns, one per item up to 6; the
 * active pill is a consistent centered capsule so 3/4/5/6-tab bars all read
 * the same.
 *
 * ACTIVE DETECTION: each item's `activeMatch` accepts a single prefix
 * string OR an array of prefixes (any-of). Match is exact-equal OR
 * `startsWith(prefix + '/')` — same trailing-slash rule as <SidebarItem>
 * so `/budgets` never mis-matches `/budget`. `activeMatchExact` suppresses
 * the startsWith branch for Home-style tabs that prefix every sibling.
 *
 * SAFE-AREA: the DOCK pads its own bottom by `env(safe-area-inset-bottom)`,
 * so the tabs clear the iOS home indicator while the glass reaches the very
 * edge. Z-INDEX: z-30 (same layer as <SidebarShell>).
 *
 * ONE DOCK, NEVER TWO PILLS: a section/moment strip (<SubNav>) renders INSIDE
 * the same <BottomDock>, directly above the tabs, as one unit. Mount
 * `<BottomDock>{strip}{bar}</BottomDock>`; a bar mounted without a dock
 * wraps itself in one, so the vendor and admin doorways are anchored too.
 *
 * ──────────────────────────────────────────────────────────────────────
 * ACCORDION MODE (0021 ADDENDUM · owner-locked 2026-06-15). A strictly
 * ADDITIVE second render path: pass `menus={BottomNavMenu[]}` instead of
 * `items` to get SIX fixed top-level menus where any menu with `children`
 * (≤5) extracts an inline accordion ON TAP — no "More" overflow, no
 * horizontal scroll. When `items` (the legacy flat prop) is passed, the
 * accordion code never runs and the vendor/admin doorways stay byte-for-
 * byte identical. The accordion REUSES the locked machinery verbatim — the
 * traveling pill, the press-light bloom, the icon-grow — the only new
 * wiring is `activeIndex` resolving against the CURRENT mode's slot map
 * (primary mode = menu index · section mode = anchor slot 0 + children
 * slots 1..n). See <BottomNavAccordion> below for the choreography.
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
// The router by context, not `useRouter()`: a bar drawn outside the app router (a guard's server render) gets null and
// falls back to a plain page load instead of throwing.
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import type { BottomNavItem, BottomNavMenu, NavBadgeTone } from './types';
import { isStoreShellWebOnlyPath } from '@/lib/store-shell';
import { useIsStoreShell } from '@/lib/use-store-shell';
import { formatCount } from '@/lib/format-number';
import type { ShellBoundary } from '@/app/_components/shell-boundary';
import { useKeyboardRide } from '@/lib/keyboard-ride';
import { dispatchTabReselect } from './use-chrome-away';
import { bottomNavItemMatches } from './match-path';
import {
  forgetTabView,
  isTwinTap,
  markTabRestore,
  reselectInPlace,
  retapToTop,
  saveTabView,
  tabDoor,
  tabForgets,
  tabOwnsView,
  takeTabRestore,
} from './tab-memory';

type FlatProps = {
  items: BottomNavItem[];
  menus?: undefined;
};

type AccordionProps = {
  items?: undefined;
  /**
   * Accordion mode — SIX fixed top-level menus, each optionally extracting
   * an inline accordion of ≤5 children. When present, the accordion render
   * path runs instead of the flat path. (0021 ADDENDUM 2026-06-15.)
   */
  menus: BottomNavMenu[];
};

type Props = FlatProps | AccordionProps;

/** Which bar tab a URL lights — the bar's rule, kept in `match-path.ts` (2 Dec 2026) so the rail lights by it too. */
export { bottomNavItemMatches };

function useIsActive(pathname: string) {
  return useCallback(
    (item: BottomNavItem) => bottomNavItemMatches(pathname, item),
    [pathname],
  );
}

/** Honors prefers-reduced-motion → the accordion collapses to a near-instant
 *  cross-fade per the spec §4. Returns true when the user prefers reduced
 *  motion. SSR-safe (defaults to false on the server / before mount). */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);
  return reduced;
}

/**
 * The tabs a bar may DRAW in the App Store / Play Store shell: every item whose
 * door `lib/store-shell.ts` refuses is dropped, and the grid is sized from what
 * is left — so the remaining tabs re-spread instead of leaving a gap.
 *
 * 🔑 THE NET, NOT THE FILTER. The couple's bar never hands this a refused tab:
 * `buildEventMenuSections` drops it server-side (`storeShellRefusesMenuRow`),
 * so the first paint is already right. This catches a doorway that forgets —
 * the vendor and admin bars, or a tab added tomorrow. Before it, the only
 * thing between a refused tab and the bar was `StoreShellLinkGuard`, which
 * hides the `<a>` and leaves its `<li>` holding a grid column: the blank slot
 * the owner saw between Overview and Your Team (2026-09-25).
 */
export function barItemsForShell<T extends { href: string }>(items: T[], storeShell: boolean): T[] {
  if (!storeShell) return items;
  return items.filter((it) => !isStoreShellWebOnlyPath(it.href.split('#')[0]!.split('?')[0]!));
}

export function BottomNav(props: Props) {
  const storeShell = useIsStoreShell();
  if (props.menus) {
    return <BottomNavAccordion menus={barItemsForShell(props.menus, storeShell)} />;
  }
  return <BottomNavFlat items={barItemsForShell(props.items ?? [], storeShell)} />;
}

/* ════════════════════════════════════════════════════════════════════════
 * FLAT BOTTOM NAV — the canonical, owner-locked baseline (unchanged).
 * Vendor + admin doorways render this path. Customer doorway opts into the
 * accordion path below.
 * ════════════════════════════════════════════════════════════════════════ */

function BottomNavFlat({ items }: { items: BottomNavItem[] }) {
  const pathname = usePathname() ?? '';
  const isActive = useIsActive(pathname);

  // Owner REVERTED the 2026-06-16 "icons-only when a <SubNav> is docked" shrink
  // (2026-06-17): the bottom nav now keeps its LABELS and its full height
  // whether or not a sub-nav is docked. `compact` is hard-false so the per-cell
  // min-height + label stay constant; the SubNav re-tuned its dock offset to
  // clear the (now taller) bar. Stage D (2026-09-29) retired the sub-nav and
  // deleted sub-nav.tsx, so nothing docks above the bar any more.
  const compact = false;

  // Which tab is being physically pressed right now (pointerdown → up).
  // Drives the white press-light + the icon grow. Cleared on release,
  // pointer-leave, cancel, and any window-level pointerup (release outside
  // the bar) so the light never sticks on.
  const [pressed, setPressed] = useState<number | null>(null);
  useEffect(() => {
    if (pressed === null) return;
    const clear = () => setPressed(null);
    window.addEventListener('pointerup', clear);
    window.addEventListener('pointercancel', clear);
    return () => {
      window.removeEventListener('pointerup', clear);
      window.removeEventListener('pointercancel', clear);
    };
  }, [pressed]);

  // One-shot press-light flash: re-keyed on every press-down so even a quick
  // tap plays the full bloom-and-fade (NOT tied to holding). Persists at the
  // last-pressed column; the keyframe self-fades to invisible between taps.
  const [flash, setFlash] = useState<{ index: number; id: number } | null>(
    null,
  );

  // Surface a dev warning when callers exceed the 6-tab budget — beyond 6,
  // labels get cramped at common PH mobile widths (360-414px).
  useEffect(() => {
    if (items.length > 6) {
      // eslint-disable-next-line no-console
      console.warn(
        `BottomNav: rendering ${items.length} items — > 6 will not fit gracefully on mobile.`,
      );
    }
  }, [items.length]);

  const activeIndex = items.findIndex((it) => isActive(it));
  const memory = useTabMemory(items, activeIndex >= 0 ? items[activeIndex]!.key : null, pathname);

  /*
   * 👆 THE TAB LIGHTS UNDER THE FINGER (owner 10 Dec 2026, on his phone: *"pressing a button is not realtime. there is
   * like a 1 second delay"* · *"facebook's buttons responds instantaneously"*). The pill and the ink used to move only
   * when the next page had landed, so on a phone nothing moved for the whole round trip. Now the press of another tab
   * lights it at once (`going`): the pill travels and the ink follows it from the pointerdown, while the page is
   * still on its way. Only the LOOK moves: `aria-current` and the tap's meaning stay the address's (the slide reads the
   * lit tab from `aria-current`), and the bar's own answer takes over again the moment the address moves.
   * A press taken back (the finger slides off, the browser cancels) or one that never became a tap gives the look back;
   * a tap whose page never lands gives it back after `GOING_GIVES_UP_MS`. 🔒 app/_components/nav/a-tap-answers-at-once.test.ts
   */
  const [going, setGoing] = useState<number | null>(null);
  const goingTimer = useRef(0);
  /** The lit press became a tap: a pointer leaving afterwards (a mouse) must not give the look back. */
  const goingTapped = useRef(false);
  useEffect(() => {
    window.clearTimeout(goingTimer.current);
    setGoing(null);
  }, [pathname, activeIndex]);
  useEffect(() => () => window.clearTimeout(goingTimer.current), []);
  const giveBack = (ms: number) => {
    window.clearTimeout(goingTimer.current);
    goingTimer.current = window.setTimeout(() => setGoing(null), ms);
  };
  const litIndex = going ?? activeIndex;

  if (items.length < 1) return null;

  const n = Math.min(items.length, 6);
  const colW = 100 / n;

  return (
    <NavShell current={litIndex >= 0 ? items[litIndex]!.icon : undefined}>
      <div className="relative overflow-hidden">
        {/* Active pill — travels on release. Outer track carries the
            horizontal position (transitioned); inner span carries the
            stretch keyframe (re-keyed per active index). Hidden when no
            tab matches the current route. */}
        {litIndex >= 0 ? (
          <TravelPill index={litIndex} colW={colW} />
        ) : null}

        {/* Press light — a one-shot WHITE bloom under the finger on
            press-down. Re-keyed per press (flash.id); never travels. */}
        {flash ? <PressFlash index={flash.index} colW={colW} flashId={flash.id} /> : null}

        <ul
          className="relative z-10 grid py-1"
          style={{
            gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`,
          }}
        >
          {items.map((item, i) => (
            <BottomNavTab
              key={item.key}
              item={item}
              active={i === activeIndex}
              lit={i === litIndex}
              pressed={pressed === i}
              compact={compact}
              door={memory.door(item)}
              onGo={() => {
                memory.go(item);
                goingTapped.current = true;
                giveBack(GOING_GIVES_UP_MS);
              }}
              onReselect={(e) => memory.reselect(item, e)}
              onPressStart={(e) => {
                setPressed(i);
                setFlash((f) => ({ index: i, id: f ? f.id + 1 : 1 }));
                if (i !== activeIndex && !item.onSelect && e.button === 0) {
                  window.clearTimeout(goingTimer.current);
                  goingTapped.current = false;
                  setGoing(i);
                }
              }}
              onPressEnd={() => {
                setPressed(null);
                // A release that is not followed by its tap (the finger slid off) gives the look back.
                if (going === i && !goingTapped.current) giveBack(GOING_UNTAPPED_MS);
              }}
              onPressCancel={() => {
                setPressed(null);
                window.clearTimeout(goingTimer.current);
                setGoing(null);
              }}
            />
          ))}
        </ul>
      </div>
    </NavShell>
  );
}

/* ════════════════════════════════════════════════════════════════════════
 * ACCORDION BOTTOM NAV — 0021 ADDENDUM (owner-locked 2026-06-15).
 *
 * SIX fixed top-level menus. A menu WITH children extracts the accordion
 * in place; a menu WITHOUT children navigates straight. Two modes:
 *   - PRIMARY  : the six menus, evenly distributed (slot i = menu i).
 *   - SECTION  : an open menu's accordion. Slot 0 = the hinge (the tapped menu,
 *                KEEPS its own glyph — e.g. the Setnayan logo — and toggles the
 *                section closed on tap; owner 2026-06-15 "the logo stays"), slots
 *                1..n = its children.
 *
 * The locked machinery is REUSED verbatim: the traveling dark pill, the
 * white press-light bloom on press-DOWN, the icon-grow on press. The pill's
 * target index resolves against the CURRENT mode's slot map.
 *
 * CHOREOGRAPHY (validated · spec §3) — two overlapping beats on expand:
 *   1. Clear + glide. The tapped menu glides to the FAR-LEFT corner; menus
 *      to its left slide off the left edge, menus to its right slide off the
 *      right edge.
 *   2. Unfurl. The children slide out from behind the corner anchor,
 *      cascading left→right (staggered) into slots 1..n. Beat 2 starts at
 *      ~45% of beat 1.
 * Collapse reverses. Input is locked while animating. prefers-reduced-motion
 * → near-instant cross-fade.
 *
 * LAYOUT: all menus + every menu's children are rendered as absolutely-
 * positioned cells inside the bar's relative container; we animate
 * `left` / `width` / `opacity`. The anchor (back-hinge) sits above its
 * children (z-index) on a --m-paper-2 backdrop so the cascade emerges from
 * behind it.
 * ════════════════════════════════════════════════════════════════════════ */

// Accordion timing (spec §4 · "do not re-invent"). Item slide duration,
// the beat-2 overlap fraction, and the per-child stagger. These are the
// accordion-specific knobs; the trail/pill/glow stay on the four --bn-* knobs.
const ACC_DUR = 280; // ms — the accordion slide, per beat
const ACC_STAGGER = 40; // ms — slide-from-corner cascade, per child
const ACC_EASE = 'cubic-bezier(.32,.72,0,1)'; // decelerate-out

type CellTransform = {
  /** left edge as a % of the bar width */
  left: number;
  /** width as a % of the bar width */
  width: number;
  opacity: number;
  /** transition-delay in ms (for the staggered cascade) */
  delay: number;
};

function BottomNavAccordion({ menus }: { menus: BottomNavMenu[] }) {
  const pathname = usePathname() ?? '';
  const reduced = usePrefersReducedMotion();

  // Cap at 6 menus (spec §2). Beyond that the bar can't lay out cleanly.
  const topMenus = menus.slice(0, 6);

  useEffect(() => {
    if (menus.length > 6) {
      // eslint-disable-next-line no-console
      console.warn(
        `BottomNav(accordion): ${menus.length} menus — only the first 6 render (spec §2 "six fixed menus").`,
      );
    }
    for (const m of menus) {
      if (m.children && m.children.length > 5) {
        // eslint-disable-next-line no-console
        console.warn(
          `BottomNav(accordion): menu "${m.key}" has ${m.children.length} children — capped at 5 (spec §5.4).`,
        );
      }
    }
  }, [menus]);

  // open = the index (into topMenus) of the currently expanded menu, or null
  // for primary mode. `animating` locks input during a beat (spec §4).
  const [open, setOpen] = useState<number | null>(null);
  const [animating, setAnimating] = useState(false);
  const animTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);

  // `entering` = true for the FIRST paint after a mode change so the FRESHLY-
  // MOUNTED CHILD cells start parked behind the corner anchor (left:0,
  // opacity:0) and then transition out to their slots — that's what makes the
  // children "slide out from behind the corner" (spec §3 beat 2) rather than
  // fade in place. The top-menu cells (primary slots + hinge + parked) are NOT
  // parked by `entering`: they carry a STABLE `m-${key}` key across modes, so
  // they persist and glide from their real current positions on their own —
  // parking them would re-snap them and reintroduce the jump this fix removed.
  // Flipped to false on the next animation frame so the CSS transition runs.
  const [entering, setEntering] = useState(false);

  // Press feedback — shared with the flat path's machinery. `pressed` drives
  // the icon-grow; `flash` drives the one-shot white press-light bloom. Both
  // index into the CURRENT mode's slot map.
  const [pressed, setPressed] = useState<number | null>(null);
  const [flash, setFlash] = useState<{ index: number; id: number } | null>(
    null,
  );
  useEffect(() => {
    if (pressed === null) return;
    const clear = () => setPressed(null);
    window.addEventListener('pointerup', clear);
    window.addEventListener('pointercancel', clear);
    return () => {
      window.removeEventListener('pointerup', clear);
      window.removeEventListener('pointercancel', clear);
    };
  }, [pressed]);

  useEffect(
    () => () => {
      if (animTimer.current) clearTimeout(animTimer.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  // Drop the `entering` park on the next frame after a mode change so the
  // CSS transition animates the cells from the corner out to their slots.
  useEffect(() => {
    if (!entering) return;
    rafRef.current = requestAnimationFrame(() =>
      requestAnimationFrame(() => setEntering(false)),
    );
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [entering]);

  // Which menu's section claims the current route (so the back-hinge pill +
  // child highlight resolve correctly while a section is open) AND which top
  // menu lights in primary mode.
  const activeMenuIndex = useMemo(
    () =>
      topMenus.findIndex(
        (m) =>
          bottomNavItemMatches(pathname, m) ||
          (m.children?.some((c) => bottomNavItemMatches(pathname, c)) ?? false),
      ),
    [topMenus, pathname],
  );

  // Keep the OPENED section expanded across navigation — owner 2026-06-15:
  // "when I tap a button, the bottom nav must NOT reset; it should stay where
  // the icon is pressed." This REVERSES the prior auto-collapse-on-route-change:
  // tapping a child now navigates AND keeps its section open, so the traveling
  // pill simply glides to the freshly-active child. `open` persists naturally
  // because the bar lives in the dashboard layout (Next.js doesn't remount it
  // across in-section navigation). We only (a) clear any stale animation lock
  // from a fast nav, and (b) if a section is open and the new route belongs to a
  // DIFFERENT top menu (an on-page link that jumped sections), follow it into
  // that menu's section. Primary mode stays primary — navigation NEVER auto-
  // opens a section the user didn't tap (open === null is preserved).
  useEffect(() => {
    if (animTimer.current) clearTimeout(animTimer.current);
    setAnimating(false);
    setEntering(false);
    setOpen((prev) =>
      prev === null ? null : activeMenuIndex >= 0 ? activeMenuIndex : prev,
    );
  }, [pathname, activeMenuIndex]);

  const openMenu = open !== null ? topMenus[open] : null;
  const openChildren = openMenu?.children?.slice(0, 5) ?? [];

  // Slot count of the CURRENT mode: primary = #menus; section = 1 (hinge) + #children.
  const n =
    open !== null ? 1 + openChildren.length : topMenus.length;
  const colW = 100 / Math.max(n, 1);

  // Active slot index in the CURRENT mode (drives the traveling pill).
  let activeSlot = -1;
  if (open !== null && openMenu) {
    // Section mode — light the active child (slot 1..n) or the hinge (slot 0)
    // if the menu's own route is active.
    const childIdx = openChildren.findIndex((c) => bottomNavItemMatches(pathname, c));
    if (childIdx >= 0) activeSlot = 1 + childIdx;
    else if (bottomNavItemMatches(pathname, openMenu)) activeSlot = 0;
    else activeSlot = 0; // default: the hinge anchors the section
  } else {
    activeSlot = activeMenuIndex;
  }

  // Transition string honoring reduced-motion (near-instant cross-fade).
  const cellTransition = reduced
    ? 'opacity 80ms linear'
    : `left ${ACC_DUR}ms ${ACC_EASE}, width ${ACC_DUR}ms ${ACC_EASE}, opacity ${ACC_DUR}ms ${ACC_EASE}`;

  // Begin a mode change with the input-lock window (spec §4 "ignore taps
  // while animating"). The lock clears after one beat-stack (~ACC_DUR +
  // the full cascade), or instantly under reduced motion.
  const beginAnim = useCallback(() => {
    if (animTimer.current) clearTimeout(animTimer.current);
    setAnimating(true);
    // Park the incoming cells behind the corner for one frame so they slide
    // OUT (skipped under reduced motion → instant cross-fade, no slide).
    if (!reduced) setEntering(true);
    const total = reduced
      ? 90
      : ACC_DUR + ACC_STAGGER * 5 + 60; // worst-case 5-child cascade + buffer
    animTimer.current = setTimeout(() => setAnimating(false), total);
  }, [reduced]);

  const expand = useCallback(
    (menuIndex: number) => {
      if (animating) return;
      beginAnim();
      setOpen(menuIndex);
    },
    [animating, beginAnim],
  );

  const collapse = useCallback(() => {
    if (animating) return;
    // The persisted parked menu cells (stable `m-${key}`) already sit off-edge
    // in section mode, so flipping back to primary mode lets them glide from
    // their off-edge positions to `i*colW` — the collapse reverses naturally
    // without tracking which menu was open.
    beginAnim();
    setOpen(null);
  }, [animating, beginAnim]);

  // ── Build the absolutely-positioned cell list for the CURRENT mode ──────
  // Each top menu AND each child of the open menu gets a cell. Cells the
  // current mode doesn't show are parked off-edge at opacity 0 so the slide
  // reads (menus to the hinge's left exit left; to its right exit right).

  type Cell = {
    nodeKey: string;
    item: BottomNavItem;
    /** the slot this cell occupies in the CURRENT mode, or -1 if off-stage */
    slot: number;
    transform: CellTransform;
    /** role for press/active resolution + chevron swap */
    role: 'menu' | 'hinge' | 'child';
    /** for hinge: collapse on tap; for child/menu: navigate or expand */
    onActivate?: () => void;
    /** menu index it belongs to (for expand) */
    menuIndex?: number;
  };

  const cells: Cell[] = [];

  if (open === null) {
    // PRIMARY MODE — six menus in their slots, each at its REAL position.
    //
    // 🔑 STABLE KEY + NO ENTERING PARK (FIX 2026-06-15). Every top menu `i`
    // uses the SAME `m-${m.key}` key it carries in section mode (as the hinge
    // or a parked cell), so React PERSISTS the element across the mode flip
    // instead of unmounting + remounting it at its destination. Because the
    // element persists, simply rendering its real `left`/`width`/`opacity`
    // here lets the CSS transition GLIDE it from wherever it was (off-edge
    // when collapsing back from a section) to `i*colW`. We do NOT apply the
    // `entering` park to these menu cells — they must start from their real
    // current positions for the transition to run (parking them would re-snap
    // them off-edge for a frame and reintroduce the very jump we're killing).
    topMenus.forEach((m, i) => {
      cells.push({
        nodeKey: `m-${m.key}`,
        item: m,
        slot: i,
        role: 'menu',
        menuIndex: i,
        transform: {
          left: i * colW,
          width: colW,
          opacity: 1,
          delay: 0,
        },
      });
    });
  } else if (openMenu) {
    // SECTION MODE — hinge at slot 0, children at slots 1..n.
    // The hinge is the open menu and KEEPS its own glyph (the logo); tapping it
    // collapses the section (owner 2026-06-15 "the logo stays, not a back button").
    //
    // 🔑 STABLE KEY (FIX 2026-06-15). The hinge reuses the open menu's primary
    // key `m-${openMenu.key}` (NOT a fresh `hinge-*` key), so it is the SAME
    // element that sat at slot `open` in primary mode — it persists and
    // transitions `open*colW` → 0 (glides to the corner) instead of snapping.
    // No `entering` park here for the same reason as the primary menus.
    cells.push({
      nodeKey: `m-${openMenu.key}`,
      item: openMenu,
      slot: 0,
      role: 'hinge',
      transform: { left: 0, width: colW, opacity: 1, delay: 0 },
    });
    openChildren.forEach((c, i) => {
      const slot = 1 + i;
      cells.push({
        nodeKey: `c-${openMenu.key}-${c.key}`,
        item: c,
        slot,
        role: 'child',
        // Children are FRESHLY MOUNTED on expand, so the `entering` park is
        // kept ONLY for them — they start parked behind the hinge corner
        // (slot 0, invisible) and slide OUT to their slots (spec §3 beat 2).
        transform: entering
          ? // Beat 2 start: parked behind the hinge corner (slot 0), invisible.
            { left: 0, width: colW, opacity: 0, delay: 0 }
          : {
              left: slot * colW,
              width: colW,
              opacity: 1,
              // Cascade: beat 2 starts at ~45% of beat 1, then each child
              // staggers ~40ms after the previous (slide-from-corner).
              delay: reduced ? 0 : Math.round(ACC_DUR * 0.45) + i * ACC_STAGGER,
            },
      });
    });
    // Park the OTHER top menus off-edge. They keep their STABLE `m-${m.key}`
    // key so they are the SAME elements that sat at `i*colW` in primary mode:
    // on expand they persist and transition `i*colW` → off-edge (left of the
    // open menu slide off the left, right slide off the right). They're
    // invisible + non-interactive while parked.
    topMenus.forEach((m, i) => {
      if (i === open) return; // the hinge already represents the open menu
      cells.push({
        nodeKey: `m-${m.key}`,
        item: m,
        slot: -1,
        role: 'menu',
        menuIndex: i,
        transform: {
          // left of the open menu exits left (negative); right exits right.
          left: i < open ? -colW : 100,
          width: colW,
          opacity: 0,
          delay: 0,
        },
      });
    });
  }

  if (topMenus.length < 1) return null;

  return (
    <NavShell current={(activeMenuIndex >= 0 ? topMenus[activeMenuIndex] : undefined)?.icon}>
      {/* Fixed-height stage so the absolutely-positioned cells have a box to
          lay out in. 64px ≈ the flat bar's `py-1` + `min-h-[56px]` cells, so
          the accordion bar is the same height as the flat one. */}
      <div className="relative overflow-hidden" style={{ height: 64 }}>
        {/* Active pill — travels to the active slot in the CURRENT mode. */}
        {activeSlot >= 0 ? (
          <TravelPill index={activeSlot} colW={colW} />
        ) : null}

        {/* Press light — one-shot white bloom on press-down at the pressed
            slot. Re-keyed per press; never travels. */}
        {flash ? (
          <PressFlash index={flash.index} colW={colW} flashId={flash.id} />
        ) : null}

        {/* Absolutely-positioned cells — animate left/width/opacity. */}
        <div className="relative z-10 h-full" aria-hidden={false}>
          {cells.map((cell) => {
            const slotActive = cell.slot >= 0 && cell.slot === activeSlot;
            const isPressed = cell.slot >= 0 && pressed === cell.slot;
            const interactive = cell.slot >= 0; // parked cells are inert
            const press = () => {
              if (!interactive) return;
              setPressed(cell.slot);
              setFlash((f) => ({
                index: cell.slot,
                id: f ? f.id + 1 : 1,
              }));
            };
            const release = () => setPressed(null);

            return (
              <AccordionCell
                key={cell.nodeKey}
                item={cell.item}
                role={cell.role}
                active={slotActive}
                pressed={isPressed}
                interactive={interactive}
                transform={cell.transform}
                transition={cellTransition}
                // The anchor (hinge) sits above its children so the cascade
                // emerges from behind it; parked menus sit below everything.
                z={cell.role === 'hinge' ? 3 : cell.slot >= 0 ? 2 : 1}
                onPressStart={press}
                onPressEnd={release}
                onActivate={() => {
                  if (animating) return;
                  if (cell.role === 'hinge') {
                    collapse();
                  } else if (cell.role === 'menu') {
                    const m = cell.item as BottomNavMenu;
                    if (m.children && m.children.length > 0) {
                      expand(cell.menuIndex!);
                    }
                    // No children → the cell is a real <Link>, navigation
                    // happens via the anchor; nothing to do here.
                  }
                  // children → real <Link> navigation; the section STAYS open
                  // on route change (owner 2026-06-15) so the pill glides to
                  // the freshly-active child — see the keep-open effect above.
                }}
              />
            );
          })}
        </div>
      </div>
    </NavShell>
  );
}

/* ── shared chrome ─────────────────────────────────────────────────────── */

/* ── the dock: ONE anchored unit for the strip and the bar ─────────────── */

/**
 * True inside a <BottomDock>. A <BottomNav> or <SubNav> that reads `true`
 * renders IN the dock's flow (no `fixed` of its own); a bar that reads `false`
 * wraps itself in a dock — so no doorway can mount a bar that floats.
 */
const BottomDockContext = createContext(false);

/** Is this component rendering inside a <BottomDock>? */
export function useInBottomDock(): boolean {
  return useContext(BottomDockContext);
}

/**
 * <BottomDock> — the phone's bottom chrome, ANCHORED (owner 2026-09-25: *"the
 * bottom nav is not fixed"*).
 *
 * One `fixed` box, flush to the bottom edge and edge to edge, whose own
 * padding covers `env(safe-area-inset-bottom)` — so the glass reaches the
 * screen's edge and nothing scrolls visibly beneath it, the way a native tab
 * bar sits. Its children stack top to bottom: the moment/section strip (when
 * one is up), then the bar. That is what "the moment strip docks above the
 * bar" means — ATTACHED, one unit — rather than a second pill floating over
 * the page with content showing between the two (as measured in the iOS
 * simulator on the Event Hub Controller, 2026-09-25).
 *
 * It publishes its REAL height to `--sn-bottomdock-h`, which globals.css
 * turns into the page's bottom padding (`[data-shell-main]`), so the last row
 * of content always clears the dock whether or not a strip is up.
 *
 * 🔒 The fill is the bar's locked frosted paper (`--sn-dock-bg`, which is
 * `rgba(248, 246, 240, 0.92)` in light — NAV-9, the white press light reads
 * against it; `lint-bottom-nav.mjs` pins that light value in globals.css).
 * 🌗 It is a TOKEN so dark has a pair (dark B1, 2026-10-23): painted inline,
 * the bar stayed light under html.dark and its labels read 1.15:1. It moved from the pill to
 * the dock so the strip and the bar are one surface. No border: depth (blur +
 * shadow) separates chrome from page (house style 2026-09-24).
 *
 * The view-transition name `sn-bottomnav` sits on THIS box (globals.css), so
 * the strip rides above the sliding page with the bar instead of vanishing
 * under it for 320ms on every tab press.
 *
 * ↔ AND IT SLIDES WHEN THE BAR CHANGES SET (owner 2026-10-22: account → Shop,
 * the account icons leave left and the shop's enter from the right; account →
 * an event, the reverse way). The listener is fetched AFTER mount with a plain
 * `import()` — never `next/dynamic`, whose loadable runtime once put the Maker
 * over its ceiling (customer-bottom-nav.tsx) — so it is in no first load.
 * `bar-set-slide.tsx` has the whole story; `lib/bar-set.ts` the direction map.
 */
type Slide = typeof import('./bar-set-slide').BarSetSlide;
export function BottomDock({
  children,
  boundary = 'lg',
}: {
  children: ReactNode;
  /**
   * Where the phone dock stops being drawn — the same answer the shell gives
   * (`shell-boundary.tsx`). `'tab'` (701) is the couple's event tree only
   * (owner 2026-10-19); every other doorway keeps the shipped `lg`.
   */
  boundary?: ShellBoundary;
}) {
  const dockRef = useRef<HTMLDivElement>(null);
  const [SetSlide, setSetSlide] = useState<Slide | null>(null);
  useEffect(() => {
    void import('./bar-set-slide').then((m) => setSetSlide(() => m.BarSetSlide));
  }, []);
  /* ⌨ KEYBOARD UP → BAR DOWN (owner 2026-10-24, "Yes", `prototypes/keyboard_rides_the_input_2026-10-24.html`): the
     dock listens to the one keyboard reading (`lib/keyboard-ride.ts`) — listening is what publishes
     `html[data-keyboard="open"]`, under which the bar slides away and cannot be focused (globals.css) — on every page
     that has a bar, whatever field took the focus. Its clearance (`--sn-bottomdock-h`) stays ITS OWN height; a row
     that stood on it stands on the keyboard through `--sn-ride-h` instead. */
  useKeyboardRide();
  useEffect(() => {
    const el = dockRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const root = document.documentElement;
    const publish = () =>
      root.style.setProperty(
        '--sn-bottomdock-h',
        `${Math.round(el.getBoundingClientRect().height)}px`,
      );
    publish();
    const ro = new ResizeObserver(publish);
    // 📱 The BORDER box: the dock's home-indicator room is its padding (`env(safe-area-inset-bottom)`), and an iPhone's
    // WebView can report that inset after the first paint. Watching the content box (the default) misses that change,
    // so the clearance stayed short by the home indicator and the nav covered the foot of every bar standing on it
    // (the iPhone walk, 25 Nov: Event services' Pay bar). Pinned by the-pay-bar-and-its-step-clear-the-nav.test.ts.
    ro.observe(el, { box: 'border-box' });
    return () => {
      ro.disconnect();
      // A doorway without a dock must not inherit this one's clearance.
      root.style.removeProperty('--sn-bottomdock-h');
    };
  }, []);

  return (
    <BottomDockContext.Provider value={true}>
      <div
        ref={dockRef}
        data-bottom-dock
        className={
          boundary === 'tab'
            ? 'pointer-events-none fixed inset-x-0 bottom-0 z-sn-nav flex flex-col tab:hidden'
            : 'pointer-events-none fixed inset-x-0 bottom-0 z-sn-nav flex flex-col lg:hidden'
        }
        style={{
          // ✨ THE DOCK IS CLEAR NOW (clean warm look, owner 16 Nov 2026): it stays the ONE anchored box, flush to
          // the edge with the home indicator inside it, but it paints nothing — the bar inside it is the floating
          // white pill (NavShell). Clicks fall through the clear margin around the pill to the page.
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        {children}
      </div>
      {SetSlide ? <SetSlide /> : null}
    </BottomDockContext.Provider>
  );
}

/** The bar itself + the four central tuning knobs. Shared by both the flat
 *  and accordion render paths so the bar geometry + the --bn-* knobs stay a
 *  single source of truth (lint guard markers live here). */
function NavShell({ children, current }: { children: ReactNode; /** The lit tab's icon — the tucked pill wears it. */ current?: BottomNavItem['icon'] }) {
  // Publish the bar's REAL rendered height to a CSS var (--sn-bottomnav-h) so
  // anything that sits against the bar row — the <NavFab> centres itself in
  // it, the Your Team chip docks above it — reads the measured height rather
  // than a guess. Falls back to the 64px design height until measured.
  const shellRef = useRef<HTMLElement>(null);
  const docked = useInBottomDock();
  useEffect(() => {
    const el = shellRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const publish = () => {
      // The untransformed box (`offset*`): a tucked bar is scaled, and its own scale must not feed back into itself.
      const h = el.offsetHeight;
      const w = el.offsetWidth;
      const root = document.documentElement.style;
      root.setProperty('--sn-bottomnav-h', `${h}px`);
      // 🫳 TUCK: how far the bar shrinks to become the pill — the pill is as wide as the bar is tall.
      if (w > 0) root.setProperty('--sn-tuck-k', (h / w).toFixed(4));
    };
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const bar = (
    <nav
      ref={shellRef}
      aria-label="Primary navigation"
      // IN the dock's flow — never `fixed` itself. The dock is the anchored
      // box; the bar is its bottom row. `px-1.5` keeps the outer tabs' pills
      // off the screen edge now that the bar runs edge to edge.
      className="pointer-events-auto relative mx-3.5 mb-3.5 rounded-full px-1.5"
      style={
        {
          // ✨ THE FLOATING WHITE PILL (clean warm look, owner 16 Nov 2026 — "floating pill bottom nav, active =
          // filled terracotta"): the bar reads the frame's fill and lift and floats 14 px above the edge. Its
          // room is still reserved by `--sn-bottomdock-h` (the dock measures the pill + its margin).
          background: 'var(--sn-dock-bg)',
          boxShadow: 'var(--sn-dock-lift)',
          // 🔒 The four central tuning knobs (owner-locked baseline 2026-06-13).
          // Retune the whole app's nav feel by editing ONLY these four.
          // ⏱ 18 Nov 2026 (owner: *"move bottom nav to 0.7s"*, MOTION_STANDARD § 5 Highlight): the knob reads the
          // standard's Rise (700 ms) and the pill travels on the standard's Spring — like every other chosen tab.
          // 🔒 app/_components/nav/the-nav-highlight-is-0-7s.test.ts · scripts/lint-bottom-nav.mjs
          '--bn-dur': 'var(--sn-m-rise)',
          '--bn-grow': '1.15',
          '--bn-glow': '1.5',
          '--bn-stretch': '1.1',
        } as CSSProperties
      }
    >
      {children}
    </nav>
  );

  const both = (
    <>
      {bar}
      <TuckPill Icon={current} />
    </>
  );

  // A bar mounted without a dock (the vendor and admin doorways) docks
  // itself, so every bottom bar in the app is anchored the same way.
  return docked ? both : <BottomDock>{both}</BottomDock>;
}

/**
 * 🫳 THE TUCKED PILL (motion standard 18 Nov 2026, § 5 #37 — owner: bottom nav *"shrinks to a pill (was: hides)"*).
 * While the page scrolls down (`html[data-tuck]`, written by `use-hide-on-scroll.ts`) the bar shrinks away to the left
 * and THIS takes its place: a small floating pill wearing the lit tab's icon, at the bar's own left edge, on the bar's
 * own surface tokens. ONE tap opens the bar again (`sn:tuck-open` — `TUCK_OPEN_EVENT`), and the tab you then tap is the
 * tab you land on; scrolling up, or reaching the page's end, opens it too. The floating thumb row sits on the same row,
 * to its right. All of the drawing is globals.css (transform and opacity only; reduced motion: at once); at rest the
 * pill is not drawn and takes no tap or focus. Phone only — from 701 the bar does not tuck.
 * 🔒 app/_components/nav/tuck-keeps-the-rows.test.ts
 */
function TuckPill({ Icon }: { Icon?: BottomNavItem['icon'] }) {
  return (
    <button
      type="button"
      data-tuck-pill=""
      aria-label="Show the menu bar"
      onClick={() => window.dispatchEvent(new Event('sn:tuck-open'))}
      className="absolute flex items-center justify-center rounded-full"
      style={{
        left: 'calc(var(--sn-safe-l) + 14px)',
        bottom: 'calc(env(safe-area-inset-bottom) + 14px)',
        width: 'var(--sn-bottomnav-h, 64px)',
        height: 'var(--sn-bottomnav-h, 64px)',
        background: 'var(--sn-dock-bg)',
        boxShadow: 'var(--sn-dock-lift)',
        color: 'var(--sn-dock-pill)',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      {Icon ? (
        <Icon aria-hidden className="h-[22px] w-[22px]" strokeWidth={1.75} />
      ) : (
        // No tab is lit on this page: three plain bars (no icon import — this file is in every first load).
        <span aria-hidden className="flex flex-col gap-1">
          <span className="block h-0.5 w-5 rounded-full bg-current" />
          <span className="block h-0.5 w-5 rounded-full bg-current" />
          <span className="block h-0.5 w-5 rounded-full bg-current" />
        </span>
      )}
    </button>
  );
}

/**
 * 🎨 A TAB'S INK FOLLOWS THE PILL (owner 10 Dec 2026, Today → Guests: the new tab turned white on the white bar while
 * the pill was still on Today). The motion standard's Highlight (§ 5 #36): the thumb moves on the Spring and the labels
 * CROSS-FADE — colour on Settle, never overshooting (§ 3 rule 1) — over the pill's own `--bn-dur`, so the word and icon
 * reach their lit colour as the pill reaches them. Reduced motion: the global freeze makes it instant.
 * 🔒 app/_components/nav/the-tab-ink-follows-the-pill.test.ts
 */
const TAB_INK_FOLLOWS_PILL = 'color var(--bn-dur) var(--sn-m-settle)';

/** A press lit but never tapped (the finger slid off) goes back after this — a WAIT, not a speed. */
const GOING_UNTAPPED_MS = 400;
/**
 * A tap whose page never lands gives the bar back its own answer after this — a WAIT, and a safety net only. It is
 * long on purpose: a slow phone network can take many seconds, and a light given back too early moves the pill back,
 * then forward again when the page lands (seen in the lab at 10 s). A failed soft navigation reloads the page anyway.
 */
const GOING_GIVES_UP_MS = 30_000;

/** The traveling dark stadium pill (--m-ink @ 15%) — travels on release with
 *  the spring + the .nav-pill-stretch liquid stretch keyframe (re-keyed per
 *  index). The single active-indicator for BOTH render paths. */
function TravelPill({ index, colW }: { index: number; colW: number }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-y-1 z-0"
      style={{
        left: 0,
        width: `${colW}%`,
        // ✨ The active item is a FILLED pill around its icon and word (16 Nov) — so the capsule spans the cell's
        // height (4 px in from the bar's own edge), not a 44 px band through its middle.
        transform: `translateX(${index * 100}%)`,
        transition: 'transform var(--bn-dur) var(--sn-m-spring)',
      }}
    >
      <span
        key={index}
        className="nav-pill-stretch absolute inset-y-0"
        style={{
          // CONSISTENT capsule, centered in the cell — NOT cell-filling.
          // A fixed ~52px width (capped to the cell on a tight 6-tab bar)
          // keeps the pill identical across 3/4/5/6-tab consoles, instead
          // of ballooning in admin's wide 4-tab cells. marginInline:auto
          // centers it without a transform so the stretch keyframe stays
          // clean. (owner 2026-06-13 "template must adjust for 3/4/5/6")
          left: 0,
          right: 0,
          marginInline: 'auto',
          width: 'min(76px, calc(100% - 4px))',
          borderRadius: 'var(--m-r-full)',
          background: 'var(--sn-dock-pill)', // the accent, filled (16 Nov) — the active tab's words read on it in --sn-on-accent
        }}
      />
    </span>
  );
}

/** The one-shot WHITE press-light bloom under the finger on press-down. Fills
 *  the pill top-to-bottom (tall element clipped by the row) and feathers only
 *  at the left/right ends. Re-keyed per press (flashId) so even a quick TAP
 *  plays the full bloom-and-fade; never travels — it jumps to the pressed
 *  column. The .nav-press-flash hook is a lint-guard marker. */
function PressFlash({
  index,
  colW,
  flashId,
}: {
  index: number;
  colW: number;
  flashId: number;
}) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute top-1/2 z-[1]"
      style={{
        left: 0,
        width: `${colW}%`,
        height: 44,
        transform: `translateY(-50%) translateX(${index * 100}%)`,
      }}
    >
      <span
        key={flashId}
        className="nav-press-flash absolute left-1/2 top-1/2"
        style={{
          // Consistent width (slightly wider than the pill for the feather),
          // capped to the cell — matches the pill so the press-light reads
          // identically across 3/4/5/6-tab bars. Centered via translate.
          width: 'min(64px, calc(100% - 2px))',
          height: 90,
          borderRadius: 'var(--m-r-full)',
          background: 'var(--sn-dock-press)', // white @ 95% in light; a softer bloom in dark
          filter: 'blur(12px)',
          opacity: 0,
          transform: 'translate(-50%, -50%)',
        }}
      />
    </span>
  );
}

/** 🔦 A tab's spotlight anchor: `tab-` + the last path segment (`/dashboard/<id>/guests` → `tab-guests`), or the `?seg=`
 *  it names (`/dashboard?seg=people` → `tab-people` — My Home's tabs share one path, 2 Dec 2026). */
function tabTourToken(href: string): string {
  return 'tab-' + (/[?&]seg=([\w-]+)/.exec(href)?.[1] ?? href.split(/[?#]/)[0]!.split('/').filter(Boolean).pop() ?? '');
}

/**
 * 🔁 useTabMemory — EVERY TAB KEEPS ITS LAST VIEW; A RE-TAP GOES TO ITS TOP; ONE DOUBLE TAP (owner 9 Nov 2026,
 * DECISION_LOG row 44a4c660 — *"tapping home returns you to your last view on home"* — widened 13 Nov: *"this should
 * apply to any menu"*; the Home ⇄ shop double tap, 13 Nov). One mechanism for every bar that draws this flat path
 * (account · event · supplier · admin). The rules and the storage live in `tab-memory.ts`, keyed by each tab's own
 * address; this wires them to the page: keep the active tab's address + scroll, put an opened tab's scroll back once
 * its page is drawn, point every other tab at its last view, and answer the re-tap.
 */
function useTabMemory(items: BottomNavItem[], activeKey: string | null, pathname: string) {
  const router = useContext(AppRouterContext);
  const active = items.find((it) => it.key === activeKey) ?? null;
  const activeTab = active ? active.href : null;
  const sig = items.map((it) => `${it.key}=${it.href}${it.onSelect ? '!' : ''}`).join('|');
  const activeRef = useRef(activeTab);
  activeRef.current = activeTab;
  /* 🔁 The pages the active tab lights but never keeps (Walkthrough 5 C2) — read at each save. */
  const forgetsRef = useRef(active?.forgets);
  forgetsRef.current = active?.forgets;
  /* 🧭 The active tab itself — a view is kept only when this tab lights it (`tabOwnsView`, 2 Dec 2026 live fault). */
  const activeItemRef = useRef(active);
  activeItemRef.current = active;
  const lastRetap = useRef<{ tab: string; at: number } | null>(null);
  const [doors, setDoors] = useState<Record<string, string>>({});
  const here = () => window.location.pathname + window.location.search;

  // Keep where you are in the tab you are on (rAF-throttled).
  useEffect(() => {
    let pending = 0;
    const save = () => {
      pending = 0;
      const tab = activeRef.current;
      if (!tab) return;
      if (!tabOwnsView(here(), activeItemRef.current)) return;
      try {
        saveTabView(window.sessionStorage, tab, { href: here(), y: window.scrollY }, forgetsRef.current);
      } catch {
        /* storage refused — the tab then opens at its own address, a correct answer */
      }
    };
    const onScroll = () => {
      if (!pending) pending = requestAnimationFrame(save);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(pending);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  // Each page: record its address, put back an opened tab's scroll, point the other tabs at their last views.
  useEffect(() => {
    const at = here();
    let frame = 0;
    try {
      const s = window.sessionStorage;
      const back = takeTabRestore(s, activeTab, at);
      if (activeTab && tabOwnsView(at, active)) saveTabView(s, activeTab, { href: at, y: back ?? window.scrollY }, forgetsRef.current);
      if (back !== null) {
        const y = back;
        let tries = 0;
        // The page may still be filling in: retry until it is tall enough (or ~1 s has passed).
        const put = () => {
          const max = document.documentElement.scrollHeight - window.innerHeight;
          window.scrollTo({ top: Math.min(y, Math.max(0, max)), behavior: 'auto' });
          if (max < y && ++tries < 60) frame = requestAnimationFrame(put);
        };
        frame = requestAnimationFrame(put);
      }
      const next: Record<string, string> = {};
      for (const it of items) {
        if (it.key === activeKey || it.onSelect) continue;
        // 🔁 A view kept before the tab learned to forget it (Walkthrough 5 C2) opens the tab's own address instead.
        const door = tabDoor(s, it.href);
        // 🧭 …and a view this tab does not light (another area's address, kept mid-navigation) opens its own address.
        next[it.key] = tabForgets(door, it.forgets) || !tabOwnsView(door, it) ? it.href : door;
      }
      setDoors(next);
    } catch {
      setDoors({});
    }
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `sig` stands for `items`
  }, [pathname, activeKey, activeTab, sig]);

  return {
    door: (it: BottomNavItem) => (it.key === activeKey ? it.href : doors[it.key] ?? it.href),
    /** A tap on ANOTHER tab: keep this tab's place, and mark the tapped one's scroll to be put back. */
    go: (it: BottomNavItem) => {
      lastRetap.current = null;
      try {
        const s = window.sessionStorage;
        if (activeTab && tabOwnsView(here(), activeItemRef.current)) saveTabView(s, activeTab, { href: here(), y: window.scrollY }, forgetsRef.current);
        markTabRestore(s, it.href);
      } catch {
        /* storage refused */
      }
    },
    /**
     * A tap on the tab you are ON: its top, in one tap — and its kept view is forgotten. 👆👆 The second tap within
     * `TWIN_TAP_MS` on a tab with a `twin` opens the twin's last view (Home ⇄ the shop's Today).
     */
    reselect: (it: BottomNavItem, e: ReactMouseEvent) => {
      const now = Date.now();
      const twinTap = isTwinTap(lastRetap.current, it.href, it.twin, now);
      lastRetap.current = twinTap ? null : { tab: it.href, at: now };
      if (twinTap && it.twin) {
        e.preventDefault();
        let to = it.twin;
        try {
          const s = window.sessionStorage;
          if (tabOwnsView(here(), it)) saveTabView(s, it.href, { href: here(), y: window.scrollY }, it.forgets);
          to = tabDoor(s, it.twin);
          markTabRestore(s, it.twin);
        } catch {
          /* storage refused — the twin opens at its own address */
        }
        if (router) router.push(to);
        else window.location.assign(to);
        return;
      }
      try {
        forgetTabView(window.sessionStorage, it.href);
      } catch {
        /* storage refused */
      }
      if (dispatchTabReselect({ key: it.key, href: it.href })) {
        e.preventDefault();
        return;
      }
      if (reselectInPlace(here(), it.href, it.firstScreenAnyQuery)) {
        e.preventDefault();
        retapToTop();
      }
      // Else: the Link opens the tab's first screen — a fresh page, at its top.
    },
  };
}

/* ── flat-path tab cell (unchanged) ────────────────────────────────────── */

function BottomNavTab({
  item,
  active,
  lit,
  pressed,
  compact,
  door,
  onGo,
  onReselect,
  onPressStart,
  onPressEnd,
  onPressCancel,
}: {
  item: BottomNavItem;
  active: boolean;
  /** Drawn lit: the address's tab, or the one just pressed (`going`). Paint only; `active` keeps the meaning. */
  lit: boolean;
  pressed: boolean;
  /** Where a tap opens: the tab's last view (`useTabMemory`), else its own address. */
  door: string;
  onGo: () => void;
  onReselect: (e: ReactMouseEvent) => void;
  /** Icons-only mode — a <SubNav> is docked, so collapse the label row. The
   *  icon size is unchanged (owner 2026-06-16: "do not shrink the icon"). */
  compact: boolean;
  onPressStart: (e: ReactPointerEvent) => void;
  onPressEnd: () => void;
  onPressCancel: () => void;
}) {
  const Icon = item.icon;

  return (
    <li>
      <Link
        href={door}
        aria-current={active ? 'page' : undefined}
        /* 👆 The tab you are on answers every tap (its top, or its first screen), so a repeat is not a fault: the
           watcher's existing opt-out (`lib/telemetry/fault-observer.ts`). 🔒 a-tap-on-where-you-are-stays.test.ts */
        data-tap-ok={active ? '' : undefined}
        aria-haspopup={item.onSelect ? 'dialog' : undefined}
        data-tour={tabTourToken(item.href)}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
          if (item.onSelect) {
            e.preventDefault();
            item.onSelect();
            return;
          }
          /* 🔁 A re-tap on the ACTIVE tab = its top, in one tap (`useTabMemory().reselect`: the page answers first —
             THE ONE BUILD F4, Clients goes back to its unselected list — else the bar scrolls up or opens the tab's
             first screen). A tap on ANOTHER tab opens its last view (`door`) and puts its scroll back.
             🔒 app/_components/nav/the-chrome-steps-away.test.ts · app/_components/nav/every-tab-keeps-its-last-view.test.ts */
          if (active) onReselect(e);
          else onGo();
        }}
        onPointerDown={onPressStart}
        onPointerUp={onPressEnd}
        onPointerLeave={onPressEnd}
        onPointerCancel={onPressCancel}
        className="flex min-h-[56px] min-h-[44pt] select-none flex-col items-center justify-center gap-0.5 px-1 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        style={{
          color: lit ? 'var(--sn-dock-on-pill)' : 'var(--m-slate)',
          outlineColor: 'var(--m-nav-active)',
          WebkitTapHighlightColor: 'transparent',
          touchAction: 'manipulation',
          // Compact: drop the cell's min-height so losing the label row makes
          // the bar shorter (inline wins over the min-h-[…] classes). Stays a
          // ≥44px tap target. Transitioned so the collapse reads as motion.
          minHeight: compact ? 48 : undefined,
          transition: `min-height 200ms ease, ${TAB_INK_FOLLOWS_PILL}`,
        }}
      >
        <span className="relative inline-flex">
          <Icon
            aria-hidden
            className="h-[22px] w-[22px]"
            strokeWidth={1.75}
            style={{
              color: lit ? 'var(--sn-dock-on-pill)' : 'var(--m-slate)',
              transform: `scale(${pressed ? 'var(--bn-grow)' : '1'})`,
              transition: `transform 175ms cubic-bezier(0.34, 1.56, 0.64, 1), ${TAB_INK_FOLLOWS_PILL}`,
            }}
          />
          {item.badge && (item.badge.count > 0 || item.badge.text) ? (
            <BadgeDot tone={item.badge.tone} count={item.badge.count} label={item.badge.label} text={item.badge.text} />
          ) : null}
        </span>
        {/* Label collapses to nothing in compact mode (height + fade) — only the
            text is lost, the icon above is untouched. Kept in the DOM (not
            unmounted) so the accessible name survives and the transition runs.

            ⚠ TWO LINES, NEVER AN ELLIPSIS (2026-09-25). On a 390pt phone the
            fifth tab read "Event Hub …". The fix is NOT a shorter word: owner
            ruling 2026-09-03 — "Event Hub" is the GUEST site, "Event Hub
            Controller" is this dashboard (`the-hub-and-its-controller-are-two-
            words.test.ts`) — so the bar may not say the guest word. The binding
            drawing (`event_menu_by_moment_2026-09-24.html`, `.bb label`) wraps a
            long label onto a second centred line instead, and so does this. */}
        <span
          className="line-clamp-2 max-w-full break-words text-center text-[10px] leading-[1.1] tracking-wide"
          style={{
            fontWeight: lit ? 600 : 400,
            maxHeight: compact ? 0 : 24,
            opacity: compact ? 0 : 1,
            overflow: 'hidden',
            transition: 'max-height 200ms ease, opacity 150ms ease',
          }}
        >
          {item.label}
        </span>
      </Link>
    </li>
  );
}

/* ── accordion-path cell ───────────────────────────────────────────────── */

/**
 * AccordionCell — one absolutely-positioned cell in the accordion bar. A
 * menu without children + every child renders as a <Link> (real navigation);
 * a menu WITH children + the back-hinge render as a <button> (open/close the
 * section). All share the locked icon-grow-on-press + the wine active icon.
 *
 * The hinge KEEPS the open menu's own glyph (e.g. the Setnayan logo) rather than
 * swapping to a back-chevron, and tapping it collapses the section back to the
 * six menus (owner 2026-06-15 "the logo stays, not a back button").
 */
function AccordionCell({
  item,
  role,
  active,
  pressed,
  interactive,
  transform,
  transition,
  z,
  onPressStart,
  onPressEnd,
  onActivate,
}: {
  item: BottomNavItem;
  role: 'menu' | 'hinge' | 'child';
  active: boolean;
  pressed: boolean;
  interactive: boolean;
  transform: CellTransform;
  transition: string;
  z: number;
  onPressStart: () => void;
  onPressEnd: () => void;
  onActivate: () => void;
}) {
  const Icon = item.icon;
  const isMenuWithChildren =
    role === 'menu' &&
    Array.isArray((item as BottomNavMenu).children) &&
    ((item as BottomNavMenu).children?.length ?? 0) > 0;

  // A real navigation happens for: a menu WITHOUT children, and every child.
  // The back-hinge + a menu WITH children are buttons (open/close), no nav.
  const asLink = role === 'child' || (role === 'menu' && !isMenuWithChildren);

  const inner = (
    <>
      <span className="relative inline-flex">
        {/* The hinge keeps its OWN glyph (e.g. the Setnayan logo) — NOT a
            back-chevron (owner 2026-06-15: "the logo stays, not a back button").
            It still toggles the section closed on tap; rendered in ink so it
            reads as the section anchor while a child holds the active pill. */}
        <Icon
          aria-hidden
          className="h-[22px] w-[22px]"
          strokeWidth={role === 'hinge' ? 2 : 1.75}
          style={{
            color:
              role === 'hinge'
                ? active
                  ? 'var(--sn-dock-on-pill)'
                  : 'var(--m-ink)'
                : active
                  ? 'var(--sn-dock-on-pill)'
                  : 'var(--m-slate)',
            transform: `scale(${pressed ? 'var(--bn-grow)' : '1'})`,
            transition: `transform 175ms cubic-bezier(0.34, 1.56, 0.64, 1), ${TAB_INK_FOLLOWS_PILL}`,
          }}
        />
        {item.badge && (item.badge.count > 0 || item.badge.text) ? (
          <BadgeDot
            tone={item.badge.tone}
            count={item.badge.count}
            label={item.badge.label}
            text={item.badge.text}
          />
        ) : null}
      </span>
      <span
        className="line-clamp-2 max-w-full break-words text-center text-[10px] leading-[1.1] tracking-wide"
        style={{ fontWeight: active ? 600 : 400 }}
      >
        {item.label}
      </span>
    </>
  );

  const cellStyle: CSSProperties = {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: `${transform.left}%`,
    width: `${transform.width}%`,
    opacity: transform.opacity,
    transition,
    transitionDelay: `${transform.delay}ms`,
    zIndex: z,
    // The hinge sits on a paper backdrop so the children cascade emerges from
    // behind it (spec §7 "anchor above children with a --m-paper-2 bg").
    background: role === 'hinge' ? 'var(--m-paper-2)' : 'transparent',
  };

  const className =
    'flex min-h-[56px] min-h-[44pt] h-full w-full select-none flex-col items-center justify-center gap-0.5 px-1 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
  const contentStyle: CSSProperties = {
    color: active ? 'var(--sn-dock-on-pill)' : 'var(--m-slate)',
    transition: TAB_INK_FOLLOWS_PILL,
    outlineColor: 'var(--m-nav-active)',
    WebkitTapHighlightColor: 'transparent',
    touchAction: 'manipulation',
  };

  const pointerHandlers = {
    onPointerDown: onPressStart,
    onPointerUp: onPressEnd,
    onPointerLeave: onPressEnd,
    onPointerCancel: onPressEnd,
  };

  return (
    <div style={cellStyle}>
      {asLink ? (
        <Link
          href={item.href}
          aria-current={active ? 'page' : undefined}
          aria-hidden={!interactive}
          tabIndex={interactive ? undefined : -1}
          {...pointerHandlers}
          onClick={onActivate}
          className={className}
          style={{
            ...contentStyle,
            pointerEvents: interactive ? undefined : 'none',
          }}
        >
          {inner}
        </Link>
      ) : (
        <button
          type="button"
          aria-expanded={
            role === 'menu' ? false : role === 'hinge' ? true : undefined
          }
          aria-label={
            role === 'hinge'
              ? `Collapse ${item.label} menu`
              : `Open ${item.label}`
          }
          aria-hidden={!interactive}
          tabIndex={interactive ? undefined : -1}
          {...pointerHandlers}
          onClick={onActivate}
          className={className}
          style={{
            ...contentStyle,
            pointerEvents: interactive ? undefined : 'none',
          }}
        >
          {inner}
        </button>
      )}
    </div>
  );
}

/**
 * Compact badge dot over the top-right of the icon. Same tone palette as
 * the sidebar badge but smaller — bottom-nav real-estate is too tight for
 * a full pill, so the dot + sr-only label carries the count for AT.
 */
function BadgeDot({
  tone,
  count,
  label,
  text,
}: {
  tone: NavBadgeTone;
  count: number;
  label?: string;
  /** In place of the number ("—" for a count that could not be read). */
  text?: string;
}) {
  const toneStyle: Record<NavBadgeTone, { bg: string; fg: string }> = {
    neutral: { bg: '#E7E5E4', fg: '#44403C' },
    amber: { bg: '#FEF3C7', fg: '#78350F' },
    red: { bg: '#FEE2E2', fg: '#7F1D1D' },
    orange: { bg: 'var(--m-orange-2)', fg: 'var(--m-paper)' },
  };
  const { bg, fg } = toneStyle[tone];
  const display = text ?? (count > 9 ? '9+' : String(count));

  // aria-label on a role-less <span> is naming-prohibited (ignored by most
  // screen readers) — the visible/sr-only pair below actually announces the
  // built label ("12 pending, 2 overdue"). Council fix #6 2026-07-09.
  return (
    <span
      className="absolute -top-1.5 inline-flex min-h-[16px] min-w-[16px] items-center justify-center whitespace-nowrap rounded-full px-1 text-[9px] font-semibold leading-none"
      // 🔁 2 Dec 2026 (owner's phone: "9+" sat over the Guests icon): anchored by its LEFT edge just inside the
      // icon's top-right corner, so a wider "9+" grows outward, away from the glyph, never back over it.
      style={{ background: bg, color: fg, left: 'calc(100% - 0.375rem)' }}
    >
      <span aria-hidden>{display}</span>
      <span className="sr-only">{label ?? `${formatCount(count)} new`}</span>
    </span>
  );
}
