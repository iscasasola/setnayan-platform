'use client';

import Link from 'next/link';
import { createPortal } from 'react-dom';
import { useModalA11y } from '@/lib/use-modal-a11y';
import { usePortalHost } from '@/lib/use-portal-host';
import { useBackCloses } from '@/lib/use-back-closes';
import { MOTION_TABLE, MOVE_MS } from '@/lib/motion-table';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { X, ArrowUpRight } from 'lucide-react';
import { StatusLine } from '@/app/_components/status-line';
import { FoldRowsSkeleton } from '@/components/skeletons';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react';

/**
 * Inspector Column — the desktop "Finder-style" master ▸ detail primitive.
 *
 * On desktop (≥xl) clicking a list/catalog item SELECTS it and opens a
 * right-side inspector column instead of navigating: a sticky glass `.sn-tile`
 * panel beside the master list. Selection is reflected in the URL as a
 * `?<paramKey>=<id>` search param (deliberately NOT a pathname change, so the
 * route-entrance template animation does not replay — see [eventId]/template.tsx)
 * so refresh/share restores the selection. Below xl the column is hidden and the
 * triggers fall back to plain navigation (existing sheets / standalone routes).
 *
 * Three pieces:
 *   • useInspector(paramKey)  — selection ↔ URL binding + optimistic open state.
 *   • InspectorLayout         — the 2-column grid, provider, width transition,
 *                               and close-focus-restore.
 *   • InspectorTrigger        — a list row / catalog row: an anchor that
 *                               navigates below xl (and on modified clicks), but
 *                               selects-into-the-inspector on a plain desktop click.
 *   • InspectorColumn         — the sticky glass panel itself (role=complementary,
 *                               `.sn-eye` eyebrow, scaled `.sn-h1` title, ✕ close,
 *                               "Open full page ↗", `.sn-lens-swap` keyed body).
 *
 * The BODY of the inspector is rendered server-side by the page from the
 * `?<paramKey>=` param and handed to <InspectorLayout inspector={…}> — so it is
 * a new PRESENTATION of the same server data/actions, never fabricated content.
 */

// ── Selection ↔ URL hook ────────────────────────────────────────────────────

export function useInspector(paramKey = 'inspect') {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlId = searchParams.get(paramKey);
  const [, startTransition] = useTransition();

  const buildUrl = useCallback(
    (id: string | null) => {
      const sp = new URLSearchParams(searchParams.toString());
      if (id) sp.set(paramKey, id);
      else sp.delete(paramKey);
      const qs = sp.toString();
      return qs ? `${pathname}?${qs}` : pathname;
    },
    [pathname, searchParams, paramKey],
  );

  const push = useCallback(
    (id: string | null) => {
      // scroll:false — a preview swap must never yank the master list's scroll
      // position. The search-param change does not remount template.tsx, so the
      // route-entrance animation correctly does not replay.
      startTransition(() => router.push(buildUrl(id), { scroll: false }));
    },
    [router, buildUrl],
  );

  /* 🪪 The address moves WITHOUT a server render — for a surface that draws the body itself (`InspectorHeld`). Next
     follows a native `pushState` (useSearchParams updates, Back closes it), and nothing is asked of the server. */
  const shallow = useCallback(
    (id: string | null) => {
      window.history.pushState(null, '', buildUrl(id));
    },
    [buildUrl],
  );

  return { paramKey, selectedId: urlId, push, shallow };
}

/**
 * 🪪 A BODY THE SURFACE DRAWS ITSELF, AT THE TAP (guest card opens fast, owner 2026-10-27: a guest's card took ~2 s to
 * open on his iPhone). The Guest list used to open a card by moving the address (`?inspect=`), which re-rendered the
 * WHOLE page on the server and sent all of it back — every name on the list, ~312 KB for 182 guests — while the sheet
 * said only "Opening…". Measured in /dev/guests-lab (390 × 844, Chromium at 4× CPU): ~3.1 s from tap to name.
 *
 * Handed to `select()`, it opens the sheet AT ONCE with `head` — drawn from what the row already has on screen — while
 * `load` reads that ONE body; the address moves without a server render (`shallow`). A body the page itself renders
 * for the same id later (a save's revalidation, a deep link) is newer and takes over.
 */
export type InspectorHeld = {
  /** The one body, read alone (the Guest list: `openGuestCard`). A refusal is a plain sentence. */
  load: () => Promise<{ ok: true; card: ReactNode } | { ok: false; reason: string }>;
  /** The head, drawn at the tap from the row on screen, around whatever the body says meanwhile. */
  head: (body: ReactNode) => ReactNode;
};

// ── Context (shared by triggers + the panel) ────────────────────────────────

type InspectorContextValue = {
  paramKey: string;
  selectedId: string | null;
  open: boolean;
  select: (id: string, trigger?: HTMLElement | null, held?: InspectorHeld) => void;
  close: () => void;
  /** True once per user-initiated open — the panel uses it to decide whether to
   *  steal focus (it must NOT on a cold refresh/share load). */
  consumePanelFocus: () => boolean;
  /** This layout also presents BELOW xl, as a peek sheet, so its triggers must
   *  select at every width instead of navigating away. Opt-in per surface —
   *  see `mobileSheet` on InspectorLayout. */
  sheet: boolean;
};

const InspectorContext = createContext<InspectorContextValue | null>(null);

export function useInspectorContext() {
  return useContext(InspectorContext);
}

/**
 * ⚡ ONLY THE WAY IN — a value that never changes while the layout lives (guest card opens fast, 2026-10-28). A list
 * that opens items (the Guest list: every row) needs `select`, not which item is open; reading the whole context made
 * it redraw EVERY row on each open and close — measured in /dev/guests-lab at 4× CPU, the 182-row list held the card's
 * first paint back by over a second. Read this instead; the panel and its parts keep `useInspectorContext`.
 */
export type InspectorSelect = Pick<InspectorContextValue, 'select' | 'sheet'>;
const InspectorSelectContext = createContext<InspectorSelect | null>(null);
export function useInspectorSelect() {
  return useContext(InspectorSelectContext);
}

// ── Viewport gate (≥xl is where the inspector lives) ────────────────────────

const XL_QUERY = '(min-width: 1280px)';

/** True at ≥xl — the viewport where the inspector lives. Exported so bespoke
 *  triggers that can't use <InspectorTrigger> (e.g. a row's secondary "quick
 *  view" button whose below-xl action is a sheet, not a navigation) can gate
 *  select-vs-fallback on the SAME breakpoint instead of hardcoding it. */
export function useIsInspectorViewport(): boolean {
  const [isXl, setIsXl] = useState(false);
  useEffect(() => {
    const mql = window.matchMedia(XL_QUERY);
    const sync = () => setIsXl(mql.matches);
    sync();
    mql.addEventListener('change', sync);
    return () => mql.removeEventListener('change', sync);
  }, []);
  return isXl;
}

// ── Layout: 2-column grid + provider ────────────────────────────────────────

export function InspectorLayout({
  paramKey = 'inspect',
  hasSelection,
  master,
  inspector,
  className,
  mobileSheet = false,
  inspectorId,
  inspectorSpeaks = false,
}: {
  paramKey?: string;
  /**
   * OPT-IN (2026-10-28, the guest card): WHICH id the server-rendered `inspector` is for. Given, the layout may also hold
   * a body it read itself (`InspectorHeld`, handed to `select`) and moves the address without a server render; the
   * server's body is shown only while it is for the id the address names. Left out (Studio, Vendors, Overview), nothing
   * changes: every open and close is a navigation, as before.
   */
  inspectorId?: string | null;
  /** With `inspectorId`: the server's body carries something to say that a body read here cannot (a save that failed, "a new
   *  QR and link") — it replaces the held one. Otherwise the held body stays, and only its facts are read again. */
  inspectorSpeaks?: boolean;
  /**
   * OPT-IN (2026-09-22, for the guest card). Below xl this layout normally
   * hides the rail and its triggers navigate to a standalone route. With
   * `mobileSheet`, the SAME server-rendered `inspector` node is presented as a
   * sheet that slides in from the right and leaves the master peeking on the
   * left — the geometry of the shipped payment drawer
   * (`_components/inline-checkout-drawer.tsx`), which is the pattern the owner
   * named. Tapping the dimmed strip goes back.
   *
   * ⚠ Default false ON PURPOSE. Studio, Vendors and Overview keep their
   * standalone routes below xl; turning this on for them would replace a real
   * page with a panel nobody designed for it.
   */
  mobileSheet?: boolean;
  /** Server truth: is a VALID inspector body being rendered right now? Drives the
   *  resting open state (so an unknown/stale `?inspect=` id renders closed rather
   *  than a blank rail). */
  hasSelection: boolean;
  master: ReactNode;
  /** Server-rendered inspector body (an <InspectorColumn>…</InspectorColumn>),
   *  present only when `hasSelection`. */
  inspector: ReactNode;
  className?: string;
}) {
  const { selectedId, push, shallow } = useInspector(paramKey);
  const isXl = useIsInspectorViewport();
  const [measured, setMeasured] = useState(false);
  useEffect(() => setMeasured(true), []);
  const inPlace = inspectorId !== undefined;

  // 🪪 A body this layout read itself (`InspectorHeld`) — for one id; `card` null while it is being read.
  const [held, setHeld] = useState<{ id: string; seq: number; head: InspectorHeld['head']; card: ReactNode | null; reason: string | null; load: InspectorHeld['load'] } | null>(null);
  const seq = useRef(0);
  const read = useCallback((id: string, h: InspectorHeld) => {
    const mine = ++seq.current;
    setHeld({ id, seq: mine, head: h.head, card: null, reason: null, load: h.load });
    const settle = (card: ReactNode | null, reason: string | null) =>
      setHeld((cur) => (cur && cur.seq === mine ? { ...cur, card, reason } : cur));
    h.load().then(
      (r) => (r.ok ? settle(r.card, null) : settle(null, r.reason)),
      () => settle(null, 'This couldn’t open just now — try again.'),
    );
  }, []);
  /* The page rendered a body for the id we hold → our facts are older than its. Every save does this, and so does the bell
     when a notification arrives. The body on screen is NOT swapped for the page's: the two are different trees, so the swap
     drew a new card with every row shut again, 0.2 s after one was opened, taking unsaved words with it (the whole-event
     walk, 30 Dec 2026). Its facts are read again instead, into the same card. The page's own body takes over when it has
     something to say (`inspectorSpeaks`), when ours has not arrived yet, or when the re-read fails.
     🔒 app/_components/inspector/an-open-card-stays-open.test.ts */
  const heldRef = useRef(held);
  heldRef.current = held;
  const speaks = useRef(inspectorSpeaks);
  speaks.current = inspectorSpeaks;
  const rereading = useRef<number | null>(null);
  useEffect(() => {
    const cur = heldRef.current;
    if (!cur || !hasSelection || inspectorId !== cur.id) return;
    if (speaks.current || cur.card === null) {
      setHeld(null);
      return;
    }
    if (rereading.current === cur.seq) return; // one re-read at a time: it already asks for the newest facts
    const mine = cur.seq;
    rereading.current = mine;
    const land = (card: ReactNode | null) => {
      if (rereading.current === mine) rereading.current = null;
      setHeld((now) => (now && now.seq === mine ? (card === null ? null : { ...now, card, reason: null }) : now));
    };
    cur.load().then(
      (got) => land(got.ok ? got.card : null),
      () => land(null),
    );
  }, [inspector, inspectorId, hasSelection]);

  // The server's body counts only while it is for the id the address names (in place), else as before.
  const serverBody = hasSelection && (!inPlace || inspectorId === selectedId) ? inspector : null;
  const heldNow = held && held.id === selectedId ? held : null;
  const shown: ReactNode = heldNow
    ? (heldNow.card ??
      serverBody ??
      heldNow.head(
        heldNow.reason ? (
          <StatusLine tone="bad" data="inspector-held" action={{ label: 'Try again', onClick: () => read(heldNow.id, heldNow) }}>
            {heldNow.reason}
          </StatusLine>
        ) : (
          <div data-inspector-opening="">
            <FoldRowsSkeleton label="Opening their card…" />
          </div>
        ),
      ))
    : serverBody;
  const has = Boolean(shown);

  // Optimistic open so the width transition fires on click, before the server
  // round-trip that renders the body. Cleared once server truth catches up.
  const [optimisticOpen, setOptimisticOpen] = useState<boolean | null>(null);
  useEffect(() => {
    setOptimisticOpen(null);
  }, [has, selectedId]);
  const open = isXl && (optimisticOpen ?? has);

  const lastTrigger = useRef<HTMLElement | null>(null);
  const wantPanelFocus = useRef(false);
  const prevOpen = useRef(open);

  const select = useCallback(
    (id: string, trigger?: HTMLElement | null, h?: InspectorHeld) => {
      lastTrigger.current =
        trigger ?? (document.activeElement as HTMLElement | null);
      wantPanelFocus.current = true;
      setOptimisticOpen(true);
      // ⚡ In place: the head at once, the one body read alone, the address moved with no server render.
      if (inPlace && h) {
        read(id, h);
        shallow(id);
        return;
      }
      push(id);
    },
    [push, shallow, read, inPlace],
  );

  const closeNow = useCallback(() => {
    setOptimisticOpen(false);
    if (inPlace) {
      // Closing asks the server for nothing either — the list behind is already the list.
      setHeld(null);
      shallow(null);
      return;
    }
    push(null);
  }, [push, shallow, inPlace]);
  // 👤 Side peek: the sheet slides back out first (every way of closing — ✕, Esc, the strip, a save), then it closes.
  const close = useCallback(() => playPeekOut(closeNow), [closeNow]);

  const consumePanelFocus = useCallback(() => {
    if (wantPanelFocus.current) {
      wantPanelFocus.current = false;
      return true;
    }
    return false;
  }, []);

  // On close, return focus to the row that opened the inspector.
  useEffect(() => {
    if (prevOpen.current && !open) {
      const el = lastTrigger.current;
      if (el && el.isConnected) el.focus();
    }
    prevOpen.current = open;
  }, [open]);

  // Below xl with `mobileSheet`, the sheet is open whenever the server says a
  // selection resolved — `open` above is gated on isXl, which the rail needs and
  // the sheet must not inherit.
  const sheetOpen = mobileSheet && !isXl && (optimisticOpen ?? has);

  const ctx = useMemo<InspectorContextValue>(
    () => ({
      paramKey,
      selectedId,
      open,
      select,
      close,
      consumePanelFocus,
      sheet: mobileSheet,
    }),
    [paramKey, selectedId, open, select, close, consumePanelFocus, mobileSheet],
  );

  // The way in, stable: it always calls the latest `select`, and its identity never changes (`useInspectorSelect`).
  const selectNow = useRef(select);
  useEffect(() => {
    selectNow.current = select;
  }, [select]);
  const way = useMemo<InspectorSelect>(
    () => ({ select: (id, trigger, h) => selectNow.current(id, trigger, h), sheet: mobileSheet }),
    [mobileSheet],
  );

  return (
    <InspectorSelectContext.Provider value={way}>
      <InspectorContext.Provider value={ctx}>
        <div
          className={`sn-inspector-shell${className ? ` ${className}` : ''}`}
          data-open={open ? 'true' : 'false'}
        >
          <div className="sn-inspector-master">{master}</div>
          {/* Persistent rail so the width transition can play on both open AND
              close (the body inside comes/goes with the server render). */}
          <div className="sn-inspector-rail" aria-hidden={open ? undefined : true}>
            {/* Below xl the sheet draws the card. A second, unseen copy here ran everything the card runs: its seat map
                arriving counted as an opening and shut the row just opened in the sheet (the walk, 30 Dec 2026). Until
                the width is known it is drawn, so a computer's first paint has its card. */}
            {isXl ? shown : mobileSheet && measured ? null : serverBody}
          </div>
        </div>
        {sheetOpen ? (
          <InspectorSheet onClose={close}>{shown}</InspectorSheet>
        ) : null}
      </InspectorContext.Provider>
    </InspectorSelectContext.Provider>
  );
}

/**
 * 👤 SIDE PEEK, THE WAY OUT (motion standard 18 Nov 2026, § 5 #31: "close = the open mirrored at 80 %"). The sheet on
 * screen slides back out to the right and its dim fades, THEN `done` runs (the caller unmounts it). The drawing is
 * globals.css (`.sn-inspector-sheet[data-closing]`); this only marks the two elements and waits for the slide to end —
 * with a timer behind it, so a missed event can never strand the card. No sheet on screen (the ≥ 1280 rail, a second
 * call while it is already leaving): `done` at once. Under reduced motion the slide is frozen and ends at once.
 */
function playPeekOut(done: () => void): void {
  const sheet = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('.sn-inspector-sheet:not([data-closing])');
  if (!sheet || getComputedStyle(sheet).display === 'none') return done();
  const dim = sheet.previousElementSibling?.matches('.sn-inspector-peek') ? sheet.previousElementSibling : null;
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    window.clearTimeout(timer);
    // Out of sight from the very frame the slide ends (nothing is held by the animation), until the caller unmounts it.
    sheet.setAttribute('data-closed', '');
    dim?.setAttribute('data-closed', '');
    done();
  };
  const timer = window.setTimeout(end, Math.round(MOVE_MS * MOTION_TABLE.growCloseFactor) + PEEK_OUT_SLACK_MS);
  sheet.addEventListener('animationend', (e) => (e.target === sheet ? end() : undefined));
  sheet.setAttribute('data-closing', '');
  dim?.setAttribute('data-closing', '');
}
/** How long past the slide's own length the timer waits before closing anyway. */
const PEEK_OUT_SLACK_MS = 80;

/**
 * The below-xl frame: the panel slides in from the right and stops short of the
 * left edge, so a strip of the list stays visible behind a dimmed, blurred
 * scrim. Tapping that strip is the way back — owner 2026-09-22: *"on mobile it
 * will peek from the left and will leave a small space so when we tap on that
 * space it returns to the guestlist"*, *"similar to our payment page that peeks
 * from the right side of the screen."*
 *
 * Portalled to `document.body` so no ancestor's `overflow`/`transform` can clip
 * a fixed panel, and gated on mount so SSR and first paint agree.
 */
function InspectorSheet({
  onClose,
  alone = false,
  layer,
  children,
}: {
  onClose: () => void;
  /** Opened by a surface with no list behind it (`InspectorSheetAlone`): shown at EVERY width, the 440 panel from 701. */
  alone?: boolean;
  /** A positioned, z-indexed wrapper for the portal — a surface drawn over a higher layer (the Maker) lifts the sheet with it. */
  layer?: string;
  children: ReactNode;
}) {
  // <body> on the first draw of a tap, and the hook below opens once there is one (null while a page hydrates). With a
  // plain `open: true` it looked once, found no sheet, and never held the page behind it still (30 Dec 2026).
  const portal = usePortalHost();
  const ref = useRef<HTMLDivElement>(null);

  /* The shared hook, not a hand-rolled copy: focus-in on open, Tab trap, Esc to
   * close, body-scroll lock, and focus RESTORED to the trigger on close.
   *
   * 🔑 `aria-modal="true"` is a PROMISE that focus is managed. Making it while
   * leaving focus loose strands a screen-reader user behind the sheet with no
   * way back — which is what `lib/modal-a11y-adoption.test.ts` exists to catch,
   * and did catch, on the first draft of this component. */
  useModalA11y({ open: portal !== null, onClose, containerRef: ref, back: false });

  if (!portal) return null;
  const sheet = (
    <>
      <button
        type="button"
        aria-label={alone ? 'Close' : 'Back to the list'}
        onClick={onClose}
        className={alone ? 'sn-inspector-peek sn-inspector-peek--alone' : 'sn-inspector-peek'}
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className={alone ? 'sn-inspector-sheet sn-inspector-sheet--alone' : 'sn-inspector-sheet'}
      >
        {/* The tap opens the panel at once; until the card arrives it says so,
            never a blank white sheet that reads as "nothing happened". */}
        {children ?? (
          <p className="text-sm text-ink/55" role="status" data-inspector-opening="">
            Opening…
          </p>
        )}
      </div>
    </>
  );
  return createPortal(layer ? <div className={layer}>{sheet}</div> : sheet, portal);
}

/**
 * 🪪 THE SAME PANEL, OPENED WHERE THERE IS NO LIST BEHIND IT (owner 2026-10-24: *"the guest card on wedding march is not
 * same with the guest card"*). A surface that opens ONE guest's card in place — the Wedding March, the parents on the
 * invitation — draws the very sheet the Guest list draws (`InspectorSheet`, the peek, the 440 panel from 701), holding the
 * very `<InspectorColumn>` (its sticky eyebrow · name · reply header, its ✕, Escape). It gives the column the context a
 * list would: ✕ and Escape close it, focus goes to its heading once. Unlike the list's sheet it stays at ≥ 1280 too
 * (`.sn-inspector-sheet--alone`): there is no rail to hand the card to.
 */
export function InspectorSheetAlone({ onClose: onClosed, layer, children }: { onClose: () => void; layer?: string; children: ReactNode }) {
  /* ← The phone's Back closes it (owner 2026-10-29, a guest card opened from a seat: no list behind it, so no address of
     its own to step back from). ✕, Escape and the scrim step back through the same one history entry. */
  const onClose = useBackCloses(true, () => playPeekOut(onClosed));
  const focused = useRef(false);
  const ctx = useMemo<InspectorContextValue>(
    () => ({
      paramKey: '',
      selectedId: null,
      open: true,
      select: () => undefined,
      close: onClose,
      consumePanelFocus: () => {
        if (focused.current) return false;
        focused.current = true;
        return true;
      },
      sheet: true,
    }),
    [onClose],
  );
  return (
    <InspectorContext.Provider value={ctx}>
      <InspectorSheet onClose={onClose} alone layer={layer}>
        {children}
      </InspectorSheet>
    </InspectorContext.Provider>
  );
}

// ── Trigger: a selectable row / catalog item ────────────────────────────────

type InspectorTriggerProps = {
  /** Selection id written to the URL (`?<paramKey>=<inspectId>`). When null the
   *  element is a plain navigating link (e.g. an owned service → its tool). */
  inspectId: string | null;
  /** Fallback / deep-link destination — used below xl, on modified clicks, and
   *  when there is no surrounding InspectorLayout. Omit for a render-only row
   *  that has no standalone destination (e.g. a Sai-on-watch alert): it renders
   *  as a button that only inspects on desktop and is inert below xl. */
  href?: string;
  className?: string;
  children: ReactNode;
} & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'className'>;

export function InspectorTrigger({
  inspectId,
  href,
  className,
  children,
  ...rest
}: InspectorTriggerProps) {
  const ctx = useInspectorContext();
  const isXl = useIsInspectorViewport();
  const selected = Boolean(inspectId && ctx?.selectedId === inspectId);
  const selMark = selected ? 'true' : undefined;

  // ── Render-only row (no href): a button that inspects on desktop, inert below. ──
  if (href === undefined) {
    return (
      <button
        type="button"
        className={className}
        data-inspector-selected={selMark}
        aria-current={selMark}
        onClick={(e) => {
          if (!ctx || !inspectId || !(isXl || ctx.sheet)) return;
          ctx.select(inspectId, e.currentTarget as unknown as HTMLElement);
        }}
      >
        {children}
      </button>
    );
  }

  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    // `ctx.sheet` surfaces present below xl too, so there the row opens the
    // panel at every width rather than leaving the list for a route.
    if (!ctx || !inspectId || !(isXl || ctx.sheet)) return; // navigate normally
    // Preserve open-in-new-tab / download intents and non-primary buttons.
    if (
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0
    ) {
      return;
    }
    e.preventDefault();
    ctx.select(inspectId, e.currentTarget);
  };

  return (
    <Link
      href={href}
      className={className}
      onClick={onClick}
      /* ⚡ NO PREFETCH WHERE A TAP NEVER GOES THERE (owner, live iPhone test
         2026-10-02: a guest's card took ~7–8 s to open). On a `mobileSheet`
         surface a plain tap opens the panel IN PLACE, at every width — the
         href is only the deep link for a new tab. Prefetching it anyway made
         every row on screen ask the server to render its own standalone page:
         prod logs show ~40 `/guests/<id>` renders fired within two seconds of
         one Guest list opening, and the tap's own request queued behind them. */
      prefetch={ctx?.sheet ? false : undefined}
      data-inspector-selected={selMark}
      aria-current={selMark}
      {...rest}
    >
      {children}
    </Link>
  );
}

// ── Panel: the sticky glass inspector column ────────────────────────────────

export function InspectorColumn({
  eyebrow,
  title,
  fullHref,
  fullLabel = 'Open full page',
  /** Changes per selection → remounts the `.sn-lens-swap` body so it re-animates. */
  swapKey,
  ariaLabel,
  badge,
  lead,
  pinSlot = false,
  children,
}: {
  eyebrow: ReactNode;
  /** 👤 Drawn at the LEFT of the eyebrow · name · reply — the guest card's face (owner 2026-10-26: *"Move profile photo
   *  beside the name on the top? Left side"*). Optional; the other inspectors pass none. */
  lead?: ReactNode;
  /**
   * 📌 A slot before ✕ that a control in the body can PORTAL its compact copy into while it is scrolled out of view under
   * this header (`useHeadPin`, owner 2026-10-26: *"Let the invite … button pin to the top when it goes out of screen"*).
   * Off by default — only the guest card has a control that pins.
   */
  pinSlot?: boolean;
  title: ReactNode;
  /** One short status under the title in the sticky header — the guest card's
   *  reply ("✓ Attending"). Optional; the other inspectors pass none. */
  badge?: ReactNode;
  /** Standalone route for this selection. Omit when the item has no distinct
   *  full page (its action button already links to its room). */
  fullHref?: string;
  fullLabel?: string;
  swapKey: string;
  ariaLabel?: string;
  children: ReactNode;
}) {
  const ctx = useInspectorContext();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const headRef = useRef<HTMLElement>(null);
  const [scrolled, setScrolled] = useState(false);

  // The sticky header's hairline shows only once the body has scrolled under it
  // — read off whichever box scrolls this panel (the phone sheet, or the rail).
  useEffect(() => {
    // The sheet FIRST: inside it the panel is plain content and never scrolls.
    const head = headRef.current;
    const scroller =
      head?.closest<HTMLElement>('.sn-inspector-sheet') ?? head?.closest<HTMLElement>('.sn-inspector-panel');
    if (!scroller) return;
    const sync = () => setScrolled(scroller.scrollTop > 4);
    sync();
    scroller.addEventListener('scroll', sync, { passive: true });
    return () => scroller.removeEventListener('scroll', sync);
  }, []);

  // Move focus to the panel heading on a user-initiated open (never on a cold
  // refresh/share load — consumePanelFocus is false there).
  useEffect(() => {
    if (ctx?.consumePanelFocus()) headingRef.current?.focus();
  }, [ctx, swapKey]);

  // Escape closes the inspector. Only one inspector is ever open at a time, so a
  // document-level capture listener is unambiguous. Mirrors the useModalA11y
  // Escape pattern WITHOUT its focus-trap / scroll-lock (this is a complementary
  // region, not a modal — the master list stays live behind it).
  useEffect(() => {
    if (!ctx) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        ctx?.close();
      }
    }
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [ctx]);

  return (
    <aside
      className="sn-inspector-panel sn-tile"
      role="complementary"
      aria-label={ariaLabel ?? 'Details'}
    >
      <header ref={headRef} className="sn-inspector-head" data-scrolled={scrolled ? 'true' : 'false'}>
        {lead ? (
          <span className="sn-inspector-lead" data-inspector-lead="">
            {lead}
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="sn-eye">{eyebrow}</p>
          <h2
            ref={headingRef}
            tabIndex={-1}
            /* ✂ A name wraps, never cut (owner, Guests v15 — "Rosario Bernaldo's +1 · T…" on a seat's card, 2026-10-29). */
            className="sn-inspector-title mt-1 outline-none [overflow-wrap:anywhere]"
          >
            {title}
          </h2>
          {badge ? (
            <p className="sn-inspector-badge" data-inspector-badge="">
              {badge}
            </p>
          ) : null}
        </div>
        {pinSlot ? <span className="sn-inspector-pin-slot" data-inspector-pin-slot="" /> : null}
        <button
          type="button"
          onClick={() => ctx?.close()}
          className="sn-inspector-close"
          aria-label="Close details"
        >
          <X className="h-4 w-4" strokeWidth={2} aria-hidden />
        </button>
      </header>

      {fullHref ? (
        <Link href={fullHref} className="sn-inspector-fulllink">
          {fullLabel}
          <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
        </Link>
      ) : null}

      <div key={swapKey} className="sn-lens-swap sn-inspector-body">
        {children}
      </div>
    </aside>
  );
}
