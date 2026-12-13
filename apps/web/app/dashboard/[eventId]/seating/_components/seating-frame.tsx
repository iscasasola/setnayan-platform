'use client';

/**
 * Scroll-less seat-plan frame + command-bar primitives (council verdict
 * 2026-07-15 · Seat_Plan_Scrollless_Council_Verdict). Pure presentational
 * shells — no seat-plan data logic lives here. The 6k-line editor keeps its
 * state/handlers and drops these shells into its return.
 *
 * Kit (Atelier-Glass, owner-locked 2026-07-12): the command bar is the ONLY
 * backdrop-blur surface on the page; every menu / popover / panel below it is a
 * solid surface. Gold lives ONLY on Auto Arrange + the active view tick. Motion
 * respects `prefers-reduced-motion`.
 */

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { AlertTriangle, Check, ChevronDown, type LucideIcon } from 'lucide-react';
import { Badge } from '@/app/_components/badge';
import { useCloseOutside } from './close-outside';
import { formatCount } from '@/lib/format-number';
import { PillButton, PillTrack } from '@/app/_components/pill-track';
import { OneOpenScope, useOneOpen } from '@/lib/one-open';

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * The fixed 100dvh frame. Measures its own top offset from the viewport (the
 * shell's sticky chrome height) and fills the rest of the screen, so the page
 * never document-scrolls — the canvas absorbs all remaining height. Least
 * invasive shell opt-out (verdict §1 / risk R1): a scoped wrapper INSIDE the
 * page, no `layout.tsx` change. Uses `100dvh` (never `vh`) for iOS toolbar
 * collapse.
 */
export function SeatingFrame({ children, fill = false }: { children: ReactNode; fill?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [topPx, setTopPx] = useState<number | null>(null);

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el || fill) return;
    const measure = () => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      // With the page bled full-height and no document scroll, scrollY is 0 and
      // `top` is the sticky-chrome height below the viewport top.
      setTopPx(Math.max(0, Math.round(el.getBoundingClientRect().top)));
    };
    measure();
    window.addEventListener('resize', measure);
    // Re-measure if the shell chrome height changes (responsive top bar).
    const ro = new ResizeObserver(measure);
    if (el.parentElement) ro.observe(el.parentElement);
    return () => {
      window.removeEventListener('resize', measure);
      ro.disconnect();
    };
  }, [fill]);

  // Dev-only assertion (verdict §9): any future flow sibling that reintroduces
  // scroll by pushing the frame down fails loudly.
  useEffect(() => {
    if (!fill && process.env.NODE_ENV !== 'production' && topPx !== null && topPx > 240) {
      // eslint-disable-next-line no-console
      console.warn(
        `[SeatingFrame] measured a top offset of ${topPx}px — the frame is being pushed down by a flow sibling; the scroll-less budget assumes it sits directly under the shell chrome.`,
      );
    }
  }, [topPx, fill]);

  const style: CSSProperties =
    topPx === null ? { height: '100dvh' } : { height: `calc(100dvh - ${topPx}px)` };

  /* 🪑 `fill` — inside the Maker's Details the frame is its middle part: it
     fills the part it is given (the Maker already owns the viewport), so it
     measures nothing and takes no 100dvh of its own. */
  if (fill) {
    return (
      <div ref={ref} data-seating-frame="fill" className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {children}
      </div>
    );
  }
  return (
    <div ref={ref} data-seating-frame className="flex flex-col overflow-hidden" style={style}>
      {children}
    </div>
  );
}

/**
 * Row 1 — the command bar. 56px, one row, never wraps, the page's single
 * backdrop-blur surface. `overflow-visible` so the menu popovers escape below
 * it. On very narrow widths controls can run past the edge (the mobile condensed
 * bar + `⋯` overflow sheet is a later PR); on desktop the six targets fit.
 */
export function CommandBar({ children }: { children: ReactNode }) {
  return (
    <div
      className="relative z-30 flex h-14 shrink-0 items-center gap-2 overflow-visible border-b border-ink/10 px-3"
      /* 📐 DESIGN TEMPLATE (14 Nov 2026, rule 14): the house glass tokens — they follow light and dark — never a typed white. */
      style={{
        background: 'var(--sn-glass-bg)',
        backdropFilter: 'var(--sn-glass-blur)',
        WebkitBackdropFilter: 'var(--sn-glass-blur)',
      }}
    >
      {children}
    </div>
  );
}

/**
 * Row 2 — banner slot. One single-line strip max (hard height budget). The
 * caller resolves the priority winner + "N notices" overflow.
 */
export function BannerSlot({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <div className="shrink-0">{children}</div>;
}

/**
 * Row 3 — body. The left panel + canvas split; the canvas cell owns all
 * remaining height and positions its content `absolute inset-0`.
 */
export function FrameBody({ children, single = false }: { children: ReactNode; single?: boolean }) {
  // Desktop: [320px panel | canvas] grid. Mobile (<lg): a vertical flex split so
  // the canvas is never fully pushed below the fold (the polished bottom-drawer
  // is a later PR — verdict §7). Children add `flex-1 lg:flex-none` to share the
  // mobile height and hand back to the grid at lg.
  // `single` (Details): no panel column — the panel's lists are the Maker's own
  // left and right parts, so the canvas is the whole body.
  if (single) return <div className="flex min-h-0 flex-1 flex-col">{children}</div>;
  return (
    <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[320px_minmax(0,1fr)]">
      {children}
    </div>
  );
}

/**
 * A labeled dropdown menu for the command bar. icon + label + chevron trigger
 * (never a bare icon — verdict §2 discoverability guardrail), a click-away
 * backdrop, and a solid (non-blurred) popover panel. `stateBadge` renders a
 * small dot on the closed trigger (e.g. Arrange when a policy is Off).
 */
export function BarMenu({
  label,
  icon: Icon,
  children,
  disabled,
  align = 'left',
  stateBadge,
  width = 'w-64',
  title,
  onOpenChange,
  onHover,
}: {
  label: string;
  icon: LucideIcon;
  children: ReactNode;
  disabled?: boolean;
  align?: 'left' | 'right';
  stateBadge?: boolean;
  width?: string;
  title?: string;
  onOpenChange?: (open: boolean) => void;
  onHover?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const set = (v: boolean) => {
    setOpen(v);
    onOpenChange?.(v);
  };
  // One open at a time (lib/one-open.ts): another menu opening closes this one;
  // anything that opens INSIDE it is its child and leaves it open.
  const oneOpenId = useOneOpen(open, set);
  // 📐 DESIGN TEMPLATE (14 Nov 2026, rule 9): a press outside (or Esc) closes it — no invisible full-page catcher.
  const holdRef = useCloseOutside<HTMLDivElement>(open, () => set(false));
  return (
    <OneOpenScope id={oneOpenId}>
      <div ref={holdRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => set(!open)}
          onMouseEnter={onHover}
          disabled={disabled}
          title={title}
          aria-haspopup="menu"
          aria-expanded={open}
          className="relative inline-flex h-11 items-center gap-1.5 rounded-full border border-ink/15 bg-cream px-4 text-sm font-medium text-ink transition-colors hover:border-terracotta disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span className="whitespace-nowrap">{label}</span>
          <ChevronDown className="h-3 w-3 text-ink/70" />
          {stateBadge ? (
            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-cream bg-terracotta" />
          ) : null}
        </button>
        {open ? (
          <>
            <div
              role="menu"
              // Verdict §5.1 — close ONLY on a leaf action (an element flagged
              // `data-close`, e.g. MenuRow). Steppers, radios, checkboxes and text
              // inputs inside the body carry no `data-close`, so a click on them
              // keeps the menu open (Arrange's walkway stepper, the Share menu's
              // photo-visibility radios). Fixes the container-level close bug.
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('[data-close]')) set(false);
              }}
              className={`absolute ${
                align === 'right' ? 'right-0' : 'left-0'
              } z-40 mt-1 ${width} max-h-[60dvh] overflow-y-auto overscroll-contain rounded-2xl bg-cream p-1 shadow-lg ring-1 ring-ink/10`}
            >
              {children}
            </div>
          </>
        ) : null}
      </div>
    </OneOpenScope>
  );
}

/** A section caption inside a BarMenu popover. */
export function MenuCaption({ children }: { children: ReactNode }) {
  return (
    <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">
      {children}
    </p>
  );
}

/** A thin divider between menu groups. */
export function MenuDivider() {
  return <div className="my-1 border-t border-ink/10" />;
}

/**
 * A single menu row — icon + label (+ optional hint / trailing badge). Used for
 * both button actions and `<a>` links (pass `as`).
 */
export function MenuRow({
  icon: Icon,
  label,
  hint,
  onClick,
  disabled,
  badge,
  href,
  target,
  emphasized,
  keepOpen,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  onClick?: () => void;
  disabled?: boolean;
  badge?: string;
  href?: string;
  target?: string;
  emphasized?: boolean;
  // Verdict §5.1 — a leaf action closes its BarMenu (via `data-close`). Radio-
  // like rows (the Share menu's photo-visibility picks) pass keepOpen so the
  // menu survives the click for the next choice.
  keepOpen?: boolean;
}) {
  const inner = (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
      <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
        <Icon className={`h-4 w-4 shrink-0 ${emphasized ? 'text-terracotta' : 'text-ink/70'}`} strokeWidth={1.75} />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {badge ? (
          <Badge tone="quiet">{badge}</Badge>
        ) : null}
      </span>
      {hint ? <span className="pl-[22px] text-xs leading-snug text-ink/70">{hint}</span> : null}
    </span>
  );
  const cls = `flex min-h-11 w-full items-start gap-2.5 rounded-lg px-3 py-2 hover:bg-ink/[0.04] disabled:cursor-not-allowed disabled:opacity-40 ${
    emphasized ? 'bg-terracotta/[0.06]' : ''
  }`;
  const closeAttr = keepOpen ? {} : { 'data-close': '' };
  if (href) {
    return (
      <a role="menuitem" href={href} target={target} className={cls} {...closeAttr}>
        {inner}
      </a>
    );
  }
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      disabled={disabled}
      className={cls}
      {...closeAttr}
    >
      {inner}
    </button>
  );
}

export type SaveState = 'saved' | 'dirty' | 'saving' | 'error';

/**
 * The permanent save-status chip (verdict §2, SAVE row). Always visible — the
 * old appear/disappear Save button is why drags got lost. No autosave in v1
 * (sign-off S2); the chip + a `beforeunload` guard is the safety net.
 */
export function SaveStatusChip({
  state,
  unsavedCount,
  savedAt,
  onSave,
  disabled,
  words,
}: {
  state: SaveState;
  unsavedCount: number;
  savedAt: string | null;
  onSave: () => void;
  disabled?: boolean;
  /** 🪑 The changes chip (owner 10 Dec 2026): its own words ("3 changes"), shown on a phone too; its press opens the
   *  changes sheet. Without it the chip is the layout's "N unsaved" as before (a venue's plan). */
  words?: string;
}) {
  const dirty = state === 'dirty' || state === 'error';
  const clickable = dirty;
  const label =
    state === 'saving'
      ? 'Saving…'
      : state === 'error'
        ? 'Retry save'
        : state === 'dirty'
          ? (words ?? `${formatCount(unsavedCount)} unsaved`)
          : savedAt
            ? `Saved · ${savedAt}`
            : 'Saved';
  // Verdict §5.6 — tiered, permanent. Saved is quiet muted text; "N unsaved" is
  // ink/70 + a dot (calm, NOT the terracotta loud state); Saving says "Saving…"
  // beside a still dot (📐 design template, 14 Nov 2026, rule 15: never a
  // spinner); Retry is the ONLY warm/loud state. Gold stays on Auto Arrange.
  const tone =
    state === 'error'
      ? 'cursor-pointer border-warn-400/60 bg-warn-50 text-warn-800 hover:border-warn-500'
      : state === 'dirty'
        ? 'cursor-pointer border-ink/20 bg-cream text-ink/70 hover:border-ink/35'
        : 'border-ink/12 bg-cream text-ink/70';
  const leading =
    state === 'saving' ? (
      <span className="h-1.5 w-1.5 rounded-full bg-ink/70" aria-hidden />
    ) : state === 'error' ? (
      <AlertTriangle className="h-3 w-3" aria-hidden />
    ) : state === 'dirty' ? (
      <span className="h-1.5 w-1.5 rounded-full bg-ink/60" aria-hidden />
    ) : (
      <Check className="h-3 w-3 text-ink/70" aria-hidden />
    );
  return (
    <button
      type="button"
      onClick={clickable ? onSave : undefined}
      disabled={disabled || state === 'saving' || (!dirty && state === 'saved')}
      title={
        words ? (dirty ? 'Changes not saved yet — see them (⌘S saves)' : 'All changes saved') : dirty ? 'Unsaved layout changes — click to save (⌘S)' : 'All layout changes saved'
      }
      aria-label={label}
      aria-live="polite"
      className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors sm:px-4 ${tone} disabled:cursor-default`}
    >
      {leading}
      {/* Phone: condense to the leading glyph/dot; the label re-appears at sm+. */}
      <span className={words && dirty ? 'whitespace-nowrap' : 'hidden whitespace-nowrap sm:inline'}>{label}</span>
    </button>
  );
}

/**
 * The [2D · 3D · List] segmented view control (verdict §4). One control for the
 * whole view axis. Gold tick on the active segment (kit). The 3D segment hides
 * when `NEXT_PUBLIC_SEATING_3D === 'false'` (never link to the lab's 404 gate).
 * Shared between the 2D editor and the 3D lab chrome so 2D↔3D is one click and
 * the doorway is never orphaned (directive §4).
 */
export function SeatingViewSegment({
  active,
  onSelect,
  on3DHover,
  no3D = false,
}: {
  active: '2d' | '3d' | 'list';
  onSelect: (target: '2d' | '3d' | 'list') => void;
  on3DHover?: () => void;
  /** 🏛 A venue's own plan (Spaces) has no 3D room. */
  no3D?: boolean;
}) {
  const show3D = !no3D && process.env.NEXT_PUBLIC_SEATING_3D !== 'false';
  // Order LIST | 2D | 3D (Lab chrome rules, owner 2026-07-17) — supersedes the
  // prior [2D · 3D · List]. Shared by the 2D editor + the 3D lab chrome, so both
  // render the same order. 3D still hides when the flag is off.
  const items: { key: '2d' | '3d' | 'list'; label: string }[] = [
    { key: 'list', label: 'List' },
    { key: '2d', label: '2D' },
    ...(show3D ? ([{ key: '3d', label: '3D' }] as const) : []),
  ];
  return (
    <PillTrack className="shrink-0" data-seating-view-segment="">
      {items.map((it) => {
        const on = active === it.key;
        return (
          <PillButton
            key={it.key}
            on={on}
            aria-pressed={on}
            onClick={() => onSelect(it.key)}
            onMouseEnter={it.key === '3d' ? on3DHover : undefined}
          >
            {it.label}
          </PillButton>
        );
      })}
    </PillTrack>
  );
}
