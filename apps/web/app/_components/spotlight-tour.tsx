'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { SpotlightStep, SpotlightFinale, TourKey } from '@/lib/tours';
import { formatCount } from '@/lib/format-number';
import { missingGroups, nextKept, spotlightCount } from '@/lib/spotlight-drops';
import { Wordmark } from './brand-marks';
import { Celebrate } from './celebrate';
import { freeBandFrom, ringFor, ringWhileUnlit, settleStep, skipEnds, tipFor, type Bar, type Box, type Rect, type Settling } from '@/lib/spotlight-geometry';
import { markSpotlightLaterThisVisit } from '@/lib/spotlight-later';
import { FIRST_RUN_TOUR_KEY } from '@/lib/first-run-steps';
import { sendFirstRunStep } from './first-run-beacon';
import { useBackCloses } from '@/lib/use-back-closes';

/**
 * 🔦 THE SPOTLIGHT TOUR — the approved look, copied from the corpus sample
 * `prototypes/spotlight_tour_sample_2026-10-02.html` (owner, 2026-10-02: "Yes. That is good.";
 * DECISION_LOG "THE SPOTLIGHT TOUR LOOK IS APPROVED").
 *
 * The screen dims, a white pulsing ring GLIDES (Move on Settle, by `translate` — MOTION_STANDARD § 4 #27 Coach
 * marks; its size changes at once, nothing is laid out again to move it) from button to button — across
 * pages too, because the mount sits in the role layout, which survives a client navigation — a
 * hand shows where to tap, and a tip card pops in with "Step N of M", a progress bar, Skip and
 * Next. The person may tap the lit button themselves: it is the REAL button (the four blockers
 * around the hole leave it uncovered), so the real thing happens and the tour moves on. At the
 * end: the one Celebrate burst (`celebrate.tsx`, once per visit) and "You're set". Reduced motion: the ring jumps,
 * the card simply appears, a still gold ring instead of the burst.
 *
 * NEVER the old centred step card (`GuidedTourCard`) — those stay off (`lib/tip-popups.ts`).
 *
 * 📦 This file is the LAZY half. `spotlight-mount.tsx` loads it with `React.lazy` only when a
 * tour is due or the ⓘ asks for it, so a page whose tour is done never downloads it — and the
 * Maker's first load never carries it (`scripts/check-maker-js-budget.mjs`).
 *
 * ANCHORS. A step names a stable `data-tour="…"` on the real element. The first VISIBLE,
 * UNCOVERED match is lit. When the current step's element is not on this screen (another page,
 * a sheet over it), the dim lifts and the tour waits — it comes back the moment the element is
 * there. If it stays away while a LATER step's element is on screen, the tour skips ahead to
 * that one (a host who already made their event never meets "Create your event").
 *
 * 🚪 A MISSING DOORWAY TAKES ITS PAGE WITH IT (owner 2026-10-22, `lib/spotlight-drops.ts`). While the page a step
 * belongs to IS on screen, a step of it that is not drawn after DROP_GRACE_MS is dropped — a doorway with the page
 * behind it — and "Step N of M" is counted from what is left; nothing left goes to the finale. A Simple event's
 * hidden Guests and Suppliers tabs used to leave the journey sitting silent on Home, on every visit.
 */

const PROGRESS = 'setnayan.spotlight.';
/** How long the current step's element may be missing before a later visible step is taken. */
const GRACE_MS = 1400;
const TICK_MS = 350;
/** After a tap on a lit LINK, how long the tour waits for the next page before it gives up waiting. */
const NAV_WAIT_MS = 15000;
/** How long a step of the page on screen may be missing before it is dropped — longer than GRACE_MS, so a part
    that streams in (a lazy piece, a Suspense boundary) arrives first. */
const DROP_GRACE_MS = 3000;

/** The address a tap on this element walks to, when it is (inside) a link to another page — or a row door that pushes
    its page itself (`data-opens-to`, the Clients row on a phone), which is a link in all but its tag. */
function linkTarget(el: Element): string | null {
  const a = el.closest('a[href]') as HTMLAnchorElement | null;
  const raw = a?.href ?? el.closest('[data-opens-to]')?.getAttribute('data-opens-to') ?? null;
  if (!raw) return null;
  try {
    const to = new URL(raw, location.href);
    return to.pathname + to.search !== location.pathname + location.search ? to.href : null;
  } catch {
    return null;
  }
}

function readProgress(key: string): number {
  try {
    const v = window.localStorage.getItem(PROGRESS + key);
    const n = v == null ? 0 : Number.parseInt(v, 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}
function writeProgress(key: string, i: number | null): void {
  try {
    if (i == null) window.localStorage.removeItem(PROGRESS + key);
    else window.localStorage.setItem(PROGRESS + key, String(i));
  } catch {
    /* private mode — the tour simply starts over next time */
  }
}

/** Our own layers — and Next's dev-only overlay badge, which never ships but would "cover" a tab in a lab. */
function isOurs(el: Element | null): boolean {
  return !!el?.closest('[data-sn-spot], nextjs-portal');
}

/** The safe-area insets, read once from a probe (env() is not readable from script directly). */
function safeInsets(): { top: number; bottom: number } {
  const p = document.createElement('div');
  p.style.cssText =
    'position:fixed;visibility:hidden;pointer-events:none;top:0;left:0;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)';
  document.body.appendChild(p);
  const cs = getComputedStyle(p);
  const out = { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
  p.remove();
  return out;
}

/**
 * The band of the screen no fixed or sticky bar covers — so a ring is never drawn under the top
 * bar, the bottom bar or the home indicator. The rule is `freeBandFrom` (`lib/spotlight-geometry.ts`);
 * this reads, for each bar, whether it holds the target, whether it is PAINTED (the Maker is a
 * full-screen sheet over the app's own sticky top bar — a bar nobody can see is no obstacle; the
 * 2026-10-23 thin ring under Apply), and whether the target is drawn over it.
 */
function freeBand(target: Element, insets: { top: number; bottom: number }): { top: number; bottom: number } {
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const vh = window.innerHeight;
  const t = target.getBoundingClientRect();
  const targetOnTop = target instanceof HTMLElement && onTop(target);
  const bars: Bar[] = [];
  document.querySelectorAll('header, nav, [data-bottom-dock], .shell-topbar').forEach((b) => {
    if (isOurs(b)) return;
    const pos = getComputedStyle(b).position;
    if (pos !== 'fixed' && pos !== 'sticky') return;
    const r = b.getBoundingClientRect();
    const overlaps = r.left < t.right && t.left < r.right && r.top < t.bottom && t.top < r.bottom;
    bars.push({
      rect: { left: r.left, top: r.top, width: r.width, height: r.height },
      holds: b.contains(target),
      painted: painted(b, r, vw, vh),
      under: overlaps && targetOnTop,
    });
  });
  return freeBandFrom(bars, vw, vh, insets);
}

/** Is any of the bar the top-most thing where it sits? A bar that takes no taps cannot be asked — it counts. */
function painted(b: Element, r: DOMRect, vw: number, vh: number): boolean {
  if (getComputedStyle(b).pointerEvents === 'none') return true;
  const y = Math.min(Math.max(r.top + r.height / 2, 0), vh - 1);
  const x0 = Math.max(r.left, 0);
  const x1 = Math.min(r.right, vw);
  if (x1 <= x0 || y < r.top || y > r.bottom) return false;
  return [0.25, 0.5, 0.75].some((f) => {
    const hit = document.elementsFromPoint(x0 + (x1 - x0) * f, y).find((n) => !isOurs(n));
    return !!hit && (hit === b || b.contains(hit));
  });
}

/** The element is the thing on top at its own centre (or holds it). */
function onTop(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  const hit = document.elementsFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 22)).find((n) => !isOurs(n));
  return !!hit && (el === hit || el.contains(hit) || hit.contains(el));
}

function rectOf(el: Element): Rect {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}

/** 🔲 The one box around EVERY drawn element carrying the anchor (a `span` stop: the setup rows). */
function spanOf(anchor: string, first: HTMLElement): Rect {
  const all = candidates(anchor).filter(isDrawn);
  if (all.length === 0) return rectOf(first);
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const el of all) {
    const r = el.getBoundingClientRect();
    left = Math.min(left, r.left);
    top = Math.min(top, r.top);
    right = Math.max(right, r.right);
    bottom = Math.max(bottom, r.bottom);
  }
  return { left, top, width: right - left, height: bottom - top };
}

function candidates(anchor: string): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(`[data-tour~="${CSS.escape(anchor)}"]`));
}

/**
 * The first match that is drawn (has a size and is not hidden by CSS) — the INNERMOST one when a match
 * holds another: the Next card carries its step's token and so does its main button, so the button is lit
 * when there is one and the whole card when the card's button is a different kind (Reload, Buy more).
 */
function drawn(anchor: string): HTMLElement | null {
  const all = candidates(anchor);
  for (const el of all.filter((c) => !all.some((o) => o !== c && c.contains(o) && isDrawn(o)))) {
    if (isDrawn(el)) return el;
  }
  return null;
}

function isDrawn(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return false;
  const cs = getComputedStyle(el);
  return !(cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0);
}

/** Is the element's centre actually it on screen — not under a sheet, a bar or off the edge? */
function uncovered(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + Math.min(r.height / 2, 22);
  if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return false;
  /* A line that is not a tap target (`pointer-events: none`, the Maker's "Tap anything to change it") is never the
     answer to a hit test, so it would read as covered for ever; on screen is all it can be. */
  if (getComputedStyle(el).pointerEvents === 'none') return true;
  const hit = document.elementsFromPoint(x, y).find((n) => !isOurs(n));
  return !!hit && (el === hit || el.contains(hit) || hit.contains(el));
}

function inBand(el: HTMLElement, band: { top: number; bottom: number }): boolean {
  const r = el.getBoundingClientRect();
  return r.top >= band.top + 4 && r.bottom <= band.bottom - 4;
}

function prefersReduced(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

const HAND =
  'M9 11V5.5a1.5 1.5 0 0 1 3 0V10l.5-.1a1.5 1.5 0 0 1 2 1.2l.1.4a1.5 1.5 0 0 1 2.4.9V13a1.4 1.4 0 0 1 2.5.9v2.6c0 3-2.4 5.5-5.4 5.5h-1.4a5.5 5.5 0 0 1-4.6-2.5L5.4 15a1.4 1.4 0 0 1 2.2-1.8L9 14.6';

/* The sample's own CSS, scoped to `.sn-spot-*`. Colours come from the --m-* family so the tip
   card turns dark with the page (`html.dark`); the dim and the white ring are the same in both.
   🧱 THE CARD IS SOLID (walker W1-B14, 16 Nov 2026: "the tour card is see-through over text"): its fill is ONE
   token, `--sn-spot-card` = the opaque paper (#FFFFFF light · #232019 dark), never a glass or scrim token, and it
   takes no backdrop blur — the words under it never show through. 🔒 lib/the-supplier-tour-plays-once.test.ts
   📐 THE CARD IS PLACED BY `transform`, NEVER BY `top`/`left` (26 Dec 2026, /pricing measured a layout shift of 0.55):
   the card follows a moving target, and a new `top` each frame is a layout shift each frame. The pop starts from the
   same place (`--sn-spot-x/-y`), so it still pops where it stands. 🔒 lib/the-tour-card-never-shifts-the-page.test.ts */
const CSS_TEXT = `
[data-sn-spot]{--sn-spot-card:var(--m-paper,#fff)}
.sn-spot-ring{position:fixed;z-index:2147483001;border-radius:var(--m-r-full,999px);box-shadow:0 0 0 9999px var(--sn-scrim);outline:3px solid #fff;outline-offset:4px;left:0;top:0;transition:translate var(--sn-m-move) var(--sn-m-settle);pointer-events:none}
.sn-spot-ring::after{content:"";position:absolute;inset:-10px;border-radius:inherit;border:2px solid rgba(255,255,255,.6);animation:sn-spot-pulse calc(var(--sn-m-rise) * 2) var(--sn-m-settle) infinite}
@keyframes sn-spot-pulse{0%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1.2)}}
.sn-spot-block{position:fixed;z-index:2147483000;touch-action:none}
.sn-spot-tip{position:fixed;z-index:2147483003;box-sizing:border-box;left:16px;width:min(420px,calc(100% - 32px));background:var(--sn-spot-card);-webkit-backdrop-filter:none;backdrop-filter:none;isolation:isolate;color:var(--m-ink);border-radius:var(--m-r-lg,22px);padding:14px 16px;box-shadow:0 14px 36px rgba(0,0,0,.28);transition:opacity var(--sn-m-quick) var(--sn-m-settle),translate var(--sn-m-move) var(--sn-m-settle)}
.sn-spot-tip[data-off]{translate:0 6px}
.sn-spot-tip.pop{animation:sn-spot-pop var(--sn-m-move) var(--sn-m-settle) backwards}
@keyframes sn-spot-pop{from{opacity:0;transform:translate(var(--sn-spot-x,0px),var(--sn-spot-y,0px)) translateY(10px) scale(.94)}}
.sn-spot-brand{margin-bottom:8px}
.sn-spot-step{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--m-orange);margin-bottom:2px}
.sn-spot-tip h4{margin:0 0 4px;font-size:17px;font-weight:600;line-height:1.3}
.sn-spot-tip p{margin:0 0 12px;font-size:14px;line-height:1.4;color:var(--m-slate)}
.sn-spot-hint{font-size:13px;color:var(--m-mulberry);font-weight:600;margin:-6px 0 10px}
.sn-spot-row{display:flex;justify-content:space-between;align-items:center}
.sn-spot-prog{height:4px;border-radius:var(--m-r-xs,4px);background:var(--m-line);flex:1;margin:0 12px;overflow:hidden}
.sn-spot-prog i{display:block;width:100%;height:100%;background:var(--m-mulberry);transform-origin:0 50%;transition:transform var(--sn-m-move) var(--sn-m-settle)}
.sn-spot-skip{background:none;border:0;color:var(--m-slate-2);font:inherit;font-size:14px;min-height:44px;padding:0 4px;cursor:pointer}
.sn-spot-go{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 18px;border-radius:var(--m-r-full,999px);font:inherit;font-weight:600;font-size:14px;border:0;background:var(--m-ink);color:var(--m-paper,#fff);cursor:pointer}
.sn-spot-finger{position:fixed;z-index:2147483002;width:34px;height:34px;pointer-events:none;opacity:0;left:0;top:0;transition:translate var(--sn-m-rise) var(--sn-m-settle),opacity var(--sn-m-quick) var(--sn-m-settle)}
.sn-spot-finger.tap{animation:sn-spot-tap var(--sn-m-rise) var(--sn-m-settle) infinite}
@keyframes sn-spot-tap{50%{transform:scale(.8)}}
.sn-spot-done{position:fixed;inset:0;z-index:2147483004;display:flex;align-items:center;justify-content:center;background:var(--sn-scrim);-webkit-backdrop-filter:blur(var(--sn-scrim-blur));backdrop-filter:blur(var(--sn-scrim-blur));padding:16px}
.sn-spot-done .sn-spot-tip{position:static;text-align:center;width:100%;max-width:420px}
.sn-spot-tick{display:flex;align-items:center;justify-content:center;gap:10px;min-height:44px;margin:4px 0 12px;font-size:14px;line-height:1.35;text-align:left;cursor:pointer}
.sn-spot-tick input{width:20px;height:20px;flex:none;accent-color:currentColor}
.sn-spot-cele{display:flex;justify-content:center;margin:6px 0 10px}
@media (prefers-reduced-motion:reduce){.sn-spot-ring,.sn-spot-ring::after,.sn-spot-tip,.sn-spot-finger,.sn-spot-prog i{animation:none!important;transition:none!important}}
`;

export function SpotlightTour({
  tourKey,
  steps,
  finale,
  record,
  restart,
  name = null,
  completeAction,
  onClose,
  inMaker = false,
  lead = 0,
}: {
  /**
   * 🧭 The steps already walked before this tour starts (the guided first login's You · type · three questions = 5):
   * "Step N of M" counts on from them, so Home's first stop reads "Step 6 of 9". 0 everywhere else.
   */
  lead?: number;
  tourKey: TourKey;
  steps: ReadonlyArray<SpotlightStep>;
  /** Mounted INSIDE the Maker (its own tour, or a page drawn in it): the Maker pause is not for this one. */
  inMaker?: boolean;
  /** The person's display name — a welcome step's "Welcome, {name}". */
  name?: string | null;
  finale: SpotlightFinale;
  /** First visit: finishing or skipping writes `users.tour_seen_keys` (the shipped `completeTour`). The ⓘ replays with false. */
  record: boolean;
  /** Start from step 1 instead of where the person stopped (the ⓘ). */
  restart: boolean;
  completeAction: (tourKey: TourKey) => Promise<void>;
  onClose: () => void;
}) {
  const [i, setI] = useState<number>(() => (restart ? 0 : Math.min(readProgress(tourKey), steps.length - 1)));
  const [box, setBox] = useState<Box | null>(null);
  const [tipAt, setTipAt] = useState<{ left: number; top: number; width: number }>({ left: 16, top: 0, width: 0 });
  const [finger, setFinger] = useState<{ x: number; y: number; on: boolean; tap: boolean }>({ x: 0, y: 0, on: false, tap: false });
  const [done, setDone] = useState(false);
  /** 🧭 The run ended on an `until` stop whose marker carried an address ("See your Event Hub"). */
  const [finaleHref, setFinaleHref] = useState<string | null>(null);
  /** The page on screen says a part of it did not load (`[data-spot-failed]`) and the step's element is not there. */
  const [failed, setFailed] = useState(false);
  /* ☑ SHOWS UNTIL TICKED (owner 12 Nov 2026): a first run whose last card has a tick box is recorded only by a ticked
     Done — Skip leads to that card too, and closing it unticked waits for the next visit (`lib/spotlight-later.ts`). */
  const untilTicked = record && Boolean(finale.tick);
  const [ticked, setTicked] = useState(false);
  const [busy, setBusy] = useState(false);
  /** The step whose element is lit right now (−1: none) — the tip and the hand belong to it. */
  const [litFor, setLitFor] = useState(-1);
  const tipRef = useRef<HTMLDivElement>(null);
  const goRef = useRef<HTMLButtonElement>(null);
  const targetRef = useRef<HTMLElement | null>(null);
  const missingSince = useRef<number | null>(null);
  /** A lit link was pressed: the page it opens has not arrived yet (never skip ahead meanwhile). */
  const navPending = useRef<{ from: string; at: number } | null>(null);
  const lastHref = useRef<string>('');
  const scrolledFor = useRef<number>(-1);
  /** The tour's own smooth scroll is still carrying the target: the ring follows it, the card waits (`settleStep`). */
  const settling = useRef<Settling | null>(null);
  const insets = useRef<{ top: number; bottom: number }>({ top: 0, bottom: 0 });
  const keyboardRef = useRef(false);
  /** The person has entered a field of an `until` stop's form: its card and dim stay out of their way. */
  const answering = useRef(false);
  const iRef = useRef(i);
  iRef.current = i;
  /** Steps dropped because their page is on screen without them (`lib/spotlight-drops.ts`). */
  const [dropped, setDropped] = useState<ReadonlySet<number>>(() => new Set());
  const droppedRef = useRef(dropped);
  droppedRef.current = dropped;
  /** When each missing group's first step was first seen missing on this page. */
  const dropSince = useRef(new Map<number, number>());

  useEffect(() => {
    insets.current = safeInsets();
  }, []);

  // 🔔 One notice system (owner approved 14 Nov 2026): while a tour step is lit, the page's top notices wait, so a tour
  // and a notice never show together (`html[data-tour-running] [data-notice-slot='top']` in globals.css).
  const lit = !!box && !done;
  useEffect(() => {
    if (!lit) return;
    document.documentElement.setAttribute('data-tour-running', '');
    return () => document.documentElement.removeAttribute('data-tour-running');
  }, [lit]);

  /* 👣 First-run step record (lib/first-run-steps.ts): the host tour's first run only — each step lit, then Done or
     Skip. Fire-and-forget beacons; the tour never waits for one. */
  const recordsFirstRun = record && tourKey === FIRST_RUN_TOUR_KEY;
  const skippedRef = useRef(false);
  const finish = useCallback(() => {
    setBox(null);
    setDone(true);
    writeProgress(tourKey, null);
    if (recordsFirstRun && !skippedRef.current) sendFirstRunStep({ step: 'spotlight_done' });
    if (record && !untilTicked) {
      /* 📵 The tour is already ending: a record that could not be written (no signal, a 5xx) must not take
         the page with it. It is simply offered once more on the next visit. */
      completeAction(tourKey).catch(() => {});
    }
  }, [completeAction, record, untilTicked, tourKey]);

  /* ✕ SKIP CLOSES (walkthrough 4, 1 Dec 2026): skipping the Memories tour showed "You’re set 🎉 · Done" — a
     congratulation for a tour the person just declined. Skip is recorded exactly as finishing is, and the tour simply
     closes. The one exception is the tick-box card (owner 12 Nov, "shows until ticked"): it is the only place the tour
     can be ticked away, so Skip still leads there (`skipEnds`, lib/spotlight-geometry.ts). */
  const skip = useCallback(() => {
    if (recordsFirstRun) {
      skippedRef.current = true;
      sendFirstRunStep({ step: 'spotlight_skipped' });
    }
    if (skipEnds(untilTicked) === 'card') {
      finish();
      return;
    }
    setBox(null);
    writeProgress(tourKey, null);
    if (record) completeAction(tourKey).catch(() => {});
    onClose();
  }, [completeAction, finish, onClose, record, tourKey, untilTicked, recordsFirstRun]);

  /** The last card's button (and Escape on it): a ticked box records the tour; an unticked one waits for next visit. */
  const closeDone = useCallback(() => {
    if (untilTicked) {
      if (ticked) completeAction(tourKey).catch(() => {});
      else markSpotlightLaterThisVisit(tourKey);
    }
    onClose();
  }, [completeAction, onClose, tourKey, ticked, untilTicked]);

  const advance = useCallback(
    (wait: number) => {
      setBusy(true);
      setFinger((f) => ({ ...f, on: false, tap: false }));
      window.setTimeout(() => {
        setBusy(false);
        const next = nextKept(steps, iRef.current, droppedRef.current);
        if (next === null) {
          finish();
          return;
        }
        writeProgress(tourKey, next);
        missingSince.current = null;
        setI(next);
      }, wait);
    },
    [finish, steps, tourKey],
  );

  /* Find, scroll and light the current step's element — every tick, so the ring follows a page that
     moves under it and comes back when a sheet closes or the person returns to that page. */
  const place = useCallback(() => {
    if (done || busy) return;
    /* The Maker is a full-screen editor with its own first-visit welcome: the journey waits
       under it and comes back the moment the host exits. */
    if (!inMaker && document.querySelector('[data-maker-shell]')) {
      targetRef.current = null;
      setBox(null);
      setLitFor(-1);
      missingSince.current = null;
      return;
    }
    const step = steps[iRef.current];
    if (!step) return;
    // A new page: its elements get the full grace to arrive before anything is skipped.
    if (location.href !== lastHref.current) {
      lastHref.current = location.href;
      missingSince.current = null;
      navPending.current = null;
      dropSince.current.clear();
    }
    // A lit link was pressed and its page is still on its way (a slow phone): hold the ring, skip nothing.
    if (navPending.current && Date.now() - navPending.current.at < NAV_WAIT_MS) {
      targetRef.current = null;
      setLitFor(-1);
      return;
    }
    navPending.current = null;

    /* ⏳ AN `until` STOP (the guided first login's "In your words"): the run ends the moment its marker is on screen —
       the kept moment WITH WORDS coming back, never the press. Its element gone without the marker (the sheet was
       closed) steps the run back one stop, once the page has settled. Never dropped, never skipped ahead of. */
    if (step.until) {
      const marker = drawn(step.until);
      if (marker) {
        const href = marker.getAttribute('data-spot-href');
        setFinaleHref(href && href.startsWith('/') ? href : null);
        finish();
        return;
      }
      if (!drawn(step.anchor)) {
        answering.current = false;
        targetRef.current = null;
        setLitFor(-1);
        setBox(null);
        const now = Date.now();
        if (missingSince.current == null) missingSince.current = now;
        if (now - missingSince.current > DROP_GRACE_MS) {
          let back = iRef.current - 1;
          while (back > 0 && (droppedRef.current.has(back) || steps[back]!.welcome)) back--;
          missingSince.current = null;
          writeProgress(tourKey, Math.max(0, back));
          setI(Math.max(0, back));
        }
        return;
      }
      if (answering.current) {
        targetRef.current = null;
        setLitFor(-1);
        setBox(null);
        return;
      }
    } else {
      answering.current = false;
    }

    /* 🚪 The page on screen is missing a step — or a doorway, and so the page behind it: drop them, once each has
       stayed away DROP_GRACE_MS, and count from what is left. */
    {
      const now = Date.now();
      const groups = missingGroups(steps, iRef.current, droppedRef.current, (j) => drawn(steps[j]!.anchor) !== null);
      const firsts = new Set(groups.map((g) => g[0]!));
      for (const k of [...dropSince.current.keys()]) if (!firsts.has(k)) dropSince.current.delete(k);
      const ripe: number[] = [];
      for (const g of groups) {
        const since = dropSince.current.get(g[0]!);
        if (since === undefined) dropSince.current.set(g[0]!, now);
        else if (now - since > DROP_GRACE_MS) ripe.push(...g);
      }
      if (ripe.length > 0) {
        const next = new Set(droppedRef.current);
        for (const j of ripe) next.add(j);
        droppedRef.current = next;
        setDropped(next);
        if (next.has(iRef.current)) {
          const to = nextKept(steps, iRef.current, next);
          if (to === null) {
            finish();
            return;
          }
          missingSince.current = null;
          writeProgress(tourKey, to);
          setI(to);
          return;
        }
      }
    }

    let el = drawn(step.anchor);
    if (el && !isFixedInside(el) && scrolledFor.current !== iRef.current) {
      const band = freeBand(el, insets.current);
      if (!inBand(el, band)) {
        scrolledFor.current = iRef.current;
        /* Taller than the room between the bars: its TOP comes into view (centred, both ends were off screen and it
           read as covered for ever). */
        const tall = el.getBoundingClientRect().height > band.bottom - band.top - 16;
        /* …and that top lands BELOW the top bar, not under it: scrolled flush to the screen's top it sat under the
           app's sticky bar, read as covered, and the step was skipped although its card was right there. */
        const margin = el.style.scrollMarginTop;
        if (tall) el.style.scrollMarginTop = `${Math.round(band.top) + 16}px`;
        el.scrollIntoView({ block: tall ? 'start' : 'center', behavior: prefersReduced() ? 'auto' : 'smooth' });
        if (tall) el.style.scrollMarginTop = margin;
        const now = Date.now();
        settling.current = prefersReduced() ? null : { top: el.getBoundingClientRect().top, since: now, start: now };
        return; // measure on the next tick, once the scroll has settled
      }
      scrolledFor.current = iRef.current;
    }
    if (el && !uncovered(el)) el = null;
    /* One padding on every side, the outline on screen and out of the bars (`ringFor`, lib/spotlight-geometry.ts).
       Nothing left to light (a line under a bar) is a MISSING step — it waits or is skipped, never an empty ring. */
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const band = el ? freeBand(el, insets.current) : null;
    const ring = el && band ? ringFor(step.span ? spanOf(step.anchor, el) : rectOf(el), vw, band) : null;
    if (!ring) el = null;

    if (!el || !ring || !band) {
      targetRef.current = null;
      setLitFor(-1);
      /* ⚠ A page that says a part of it failed (`data-spot-failed`, e.g. the Love Story's "We could not load…") never
         gets an empty ring: the card says the step did not load, with Skip (drawing § Failed). */
      if (document.querySelector('[data-spot-failed]')) {
        setBox(null);
        setFailed(true);
        return;
      }
      const now = Date.now();
      if (missingSince.current == null) missingSince.current = now;
      /* Within the grace the ring HOLDS where it was (the next page is still arriving), so it glides on
         from there when the element appears — across pages, as the sample's did. After it, the dim lifts.
         🔦 A target that IS on this page but cannot be lit (it moved, is mid-glide, sits under a sheet) never keeps
         the old ring: that ring marks a spot the target has left (`ringWhileUnlit`, walkthrough 3 · 30 Nov). */
      if (ringWhileUnlit(drawn(step.anchor) !== null, now - missingSince.current, GRACE_MS) === 'clear') setBox(null);
      if (now - missingSince.current > GRACE_MS) {
        // Skip ahead to a later step whose element IS on this screen.
        for (let j = iRef.current + 1; j < steps.length; j++) {
          if (droppedRef.current.has(j)) continue;
          const later = drawn(steps[j]!.anchor);
          if (later && uncovered(later)) {
            missingSince.current = null;
            writeProgress(tourKey, j);
            setI(j);
            break;
          }
        }
      }
      return;
    }
    missingSince.current = null;
    setFailed(false);
    targetRef.current = el;
    /* 🃏 The card (and the hand) come once the tour's own scroll has STOPPED. The scroll listener below calls this
       every frame of it, so the card used to pop over its target, ride the page and jump to the other side of the
       ring at the end — 516 px on /pricing at phone size. */
    settling.current = settling.current && settleStep(settling.current, rectOf(el).top, Date.now());
    if (!settling.current) setLitFor(iRef.current);
    setBox((b) => (b && b.x === ring.x && b.y === ring.y && b.w === ring.w && b.h === ring.h ? b : ring));

    // The card beside its ring — under, over or next to it, never parked at the top of a wide screen.
    const tip = tipFor(ring, { h: tipRef.current?.offsetHeight ?? 190 }, vw, window.innerHeight, band, insets.current);
    setTipAt((p) => (p.left === tip.left && p.top === tip.top && p.width === tip.width ? p : tip));
  }, [busy, done, finish, inMaker, steps, tourKey]);

  useEffect(() => {
    place();
    const t = window.setInterval(place, TICK_MS);
    /* 🔦 The ring follows a page that MOVES, not only a tick later (walkthrough 3, 30 Nov: the Guests row jumped into its
       pinned bar and the ring stayed a beat on the spot it left). A scroll, a finished glide or a changed page asks
       again — at most once a frame. */
    let frame = 0;
    const soon = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        place();
      });
    };
    window.addEventListener('resize', soon);
    document.addEventListener('scroll', soon, { capture: true, passive: true });
    document.addEventListener('transitionend', soon, true);
    const moved = typeof MutationObserver === 'undefined' ? null : new MutationObserver(soon);
    moved?.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-pinned'] });
    return () => {
      window.clearInterval(t);
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', soon);
      document.removeEventListener('scroll', soon, { capture: true });
      document.removeEventListener('transitionend', soon, true);
      moved?.disconnect();
    };
  }, [place]);

  // A newly lit step: the tip pops in, focus moves to Next, the hand glides in and taps.
  /* ✍ …AND THE CARD STEPS ASIDE ONCE THEY START ANSWERING (guest walk, 24 Dec 2026, 360 px). An `until` stop waits for
     the person to fill in the lit form, and its card sat on that form's own Year box: a year was typed blind, and
     "Please fill out this field" pointed at a box under the card. The first field they enter lifts it; the run still
     ends on the marker, and closing the form brings the stop back (`place`). */
  useEffect(() => {
    const onField = (e: FocusEvent) => {
      const step = steps[iRef.current];
      if (!step?.until || !(e.target instanceof HTMLElement) || !e.target.matches('input, textarea, select')) return;
      const el = drawn(step.anchor);
      if (!el || !(el.closest('form') ?? el).contains(e.target)) return;
      answering.current = true;
      place();
    };
    document.addEventListener('focusin', onField);
    return () => document.removeEventListener('focusin', onField);
  }, [place, steps]);

  const boxRef = useRef(box);
  boxRef.current = box;
  useEffect(() => {
    if (recordsFirstRun && litFor >= 0) sendFirstRunStep({ step: 'spotlight_step', detail: litFor + 1 });
  }, [recordsFirstRun, litFor]);
  useEffect(() => {
    const box = boxRef.current;
    if (litFor < 0 || !box) return;
    const tip = tipRef.current;
    if (tip) {
      tip.classList.remove('pop');
      void tip.offsetWidth;
      tip.classList.add('pop');
    }
    /* Focus follows only a KEYBOARD walk (Next pressed with Enter / Space): on a phone a moved focus
       draws the focus ring on Next for no reason. */
    if (keyboardRef.current) goRef.current?.focus({ preventScroll: true });
    setFinger({ x: box.x + box.w + 30, y: box.y + box.h + 40, on: false, tap: false });
    const a = window.setTimeout(() => setFinger({ x: box.x + box.w / 2 - 6, y: box.y + box.h / 2 - 4, on: true, tap: false }), 700);
    const b = window.setTimeout(() => setFinger((f) => ({ ...f, tap: true })), 1500);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [litFor]);

  /* The person taps the lit button themselves: the real thing happens, then the tour moves on. Listened
     for on the document (capture), so a button the page re-draws mid-step is still heard. */
  const busyRef = useRef(busy);
  busyRef.current = busy;
  useEffect(() => {
    if (litFor < 0) return;
    const onTap = (e: MouseEvent) => {
      const el = targetRef.current;
      if (busyRef.current || !el || !(e.target instanceof Node) || !el.contains(e.target)) return;
      // ⏳ An `until` stop moves on only when its marker arrives (the `place` loop), never on a tap.
      if (steps[iRef.current]?.until) return;
      if (linkTarget(el)) navPending.current = { from: location.href, at: Date.now() };
      // Record where they are first — a tap that navigates must still resume on the next step.
      writeProgress(tourKey, nextKept(steps, iRef.current, droppedRef.current) ?? iRef.current);
      advance(450);
    };
    document.addEventListener('click', onTap, true);
    return () => document.removeEventListener('click', onTap, true);
  }, [advance, litFor, steps, tourKey]);

  // 🔙 The phone's Back does what Escape does (skip, or close the last card) — it never leaves the page from under the
  // tour (`useBackCloses`; mount = open, so the tour ending any other way steps back through the entry).
  useBackCloses(true, () => (done ? closeDone : skip)());

  // Escape skips, as the old card did.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') (done ? closeDone : skip)();
    };
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ') keyboardRef.current = true;
    };
    const onPointer = () => {
      keyboardRef.current = false;
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keydown', onDown, true);
    window.addEventListener('pointerdown', onPointer, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keydown', onDown, true);
      window.removeEventListener('pointerdown', onPointer, true);
    };
  }, [done, skip, closeDone]);

  const onNext = () => {
    if (busy) return;
    const step = steps[i];
    const el = targetRef.current;
    if (step?.go && el) {
      // A doorway (a tab, a link): Next walks there, as the sample's Next did.
      el.click();
      return; // the click listener above advances
    }
    advance(0);
  };

  const step = steps[i];
  const style = <style>{CSS_TEXT}</style>;
  /* 👋 A welcome step is not one of the steps, nor is a dropped one: "Step N of M" counts what is left. */
  const { n: rawN, of: rawOf } = spotlightCount(steps, i, dropped);
  // 🧭 Counted on from the steps walked before the tour (`lead`) — only while there is a counted stop left.
  const shownN = rawOf > 0 ? rawN + lead : rawN;
  const counted = rawOf > 0 ? rawOf + lead : rawOf;
  const last = nextKept(steps, i, dropped) === null;
  // The last stop's button reads "Finish", so its line does too (it said "press Next" over a Finish button).
  const hintLine = (step?.hint ?? 'Tap it yourself — or press Next').replace(/\b(p)ress Next$/i, (_, c) => `${c}ress ${last ? 'Finish' : 'Next'}`);
  const title = step?.welcome
    ? name?.trim()
      ? step.title.replace('{name}', name.trim())
      : step.title.replace(/,?\s*\{name\}/, '')
    : step?.title;

  if (done) {
    return toBody(
      <div data-sn-spot="">
        {style}
        <div className="sn-spot-done" role="dialog" aria-labelledby="sn-spot-done-title">
          <div className="sn-spot-tip pop">
            {/* Celebrate (#23): the one gold burst, once per visit — it replaced this tour's own 70-piece fall. */}
            <div className="sn-spot-cele">
              <Celebrate moment="tour" onceKey={tourKey} />
            </div>
            <div className="sn-spot-step">Done</div>
            <h4 id="sn-spot-done-title">{finale.title}</h4>
            <p>{finale.body}</p>
            {untilTicked ? (
              <label className="sn-spot-tick" data-spot-tick="">
                <input type="checkbox" checked={ticked} onChange={(e) => setTicked(e.target.checked)} />
                <span>{finale.tick}</span>
              </label>
            ) : null}
            {finale.link && finaleHref ? (
              /* 🧭 The guided first login's end: ONE main button, "See your Event Hub"; Done is quiet (drawing § Kept). */
              <div className="sn-spot-row" style={{ justifyContent: 'center', gap: 8 }}>
                <button type="button" className="sn-spot-skip" onClick={closeDone}>
                  {finale.button}
                </button>
                <a href={finaleHref} className="sn-spot-go" onClick={closeDone} autoFocus data-spot-finale-link="">
                  {finale.link}
                </a>
              </div>
            ) : (
              <button type="button" className="sn-spot-go" onClick={closeDone} autoFocus>
                {finale.button}
              </button>
            )}
          </div>
        </div>
      </div>,
    );
  }

  /* ⚠ THE STEP DID NOT LOAD (drawing § Failed): what broke, said on the card; the page's own Try again is the one
     main button, so this card carries no Next — Skip only. The step line stays, so they still know where they are.
     It is the SAME tip below (one hand-built pop-up per state, `lint:one-pop-up`), drawn with no ring and no blockers. */
  const failedCard = failed && Boolean(step);
  if (!step || (!box && !failedCard)) return null;

  const blocks: CSSProperties[] =
    box && !failedCard && !step.until
      ? [
          { left: 0, top: 0, right: 0, height: box.y },
          { left: 0, top: box.y + box.h, right: 0, bottom: 0 },
          { left: 0, top: box.y, width: box.x, height: box.h },
          { left: box.x + box.w, top: box.y, right: 0, height: box.h },
        ]
      : [];
  const stepLine = step.welcome ? 'Welcome' : `Step ${formatCount(shownN)} of ${formatCount(counted)}`;

  return toBody(
    <div data-sn-spot="">
      {style}
      {blocks.map((b, n) => (
        <div key={n} className="sn-spot-block" style={b} aria-hidden onClick={(e) => e.stopPropagation()} />
      ))}
      {box && !failedCard ? (
        <>
          <div
            className="sn-spot-ring"
            aria-hidden
            data-coach-ring=""
            style={{ translate: `${box.x}px ${box.y}px`, width: box.w, height: box.h, borderRadius: box.r }}
          />
          <svg
            className={`sn-spot-finger${finger.tap ? ' tap' : ''}`}
            viewBox="0 0 24 24"
            aria-hidden
            style={{ translate: `${finger.x}px ${finger.y}px`, opacity: finger.on && !busy && litFor === i ? 1 : 0 }}
          >
            <path fill="#fff" stroke="#1e2229" strokeWidth="1.2" d={HAND} />
          </svg>
        </>
      ) : null}
      <div
        ref={failedCard ? undefined : tipRef}
        className={failedCard ? 'sn-spot-tip pop' : 'sn-spot-tip'}
        role="dialog"
        aria-live={failedCard ? undefined : 'polite'}
        aria-labelledby={failedCard ? 'sn-spot-failed-title' : 'sn-spot-title'}
        data-spot-failed-card={failedCard ? '' : undefined}
        data-off={!failedCard && (busy || litFor !== i) ? '' : undefined}
        style={
          failedCard
            ? { bottom: 16, top: 'auto' }
            : ({
                top: 0,
                left: 0,
                '--sn-spot-x': `${Math.round(tipAt.left)}px`,
                '--sn-spot-y': `${Math.round(tipAt.top)}px`,
                transform: 'translate(var(--sn-spot-x), var(--sn-spot-y))',
                width: tipAt.width || undefined,
                opacity: busy || litFor !== i ? 0 : 1,
              } as CSSProperties)
        }
      >
        {failedCard ? (
          <>
            <div className="sn-spot-step">{stepLine}</div>
            <h4 id="sn-spot-failed-title">This step didn’t load</h4>
            <div className="sn-spot-row">
              <button type="button" className="sn-spot-skip" onClick={skip}>
                Skip
              </button>
            </div>
          </>
        ) : (
          <>
            {step.welcome ? (
              /* The mark, larger — this once (prototype P4). */
              <div className="sn-spot-brand" data-spot-welcome="">
                <Wordmark size={18} color="var(--m-ink)" />
              </div>
            ) : null}
            <div className="sn-spot-step">{stepLine}</div>
            <h4 id="sn-spot-title">{title}</h4>
            {step.body ? <p>{step.body}</p> : null}
            {step.welcome || step.until || step.hint === '' ? null : <div className="sn-spot-hint">{hintLine}</div>}
            <div className="sn-spot-row">
              <button type="button" className="sn-spot-skip" onClick={skip}>
                Skip
              </button>
              <div className="sn-spot-prog" aria-hidden>
                <i style={{ transform: `scaleX(${Math.max(1, shownN) / Math.max(1, counted)})` }} />
              </div>
              {/* ⏳ An `until` stop has no Next: the page's own button is the one way on. */}
              {step.until ? null : (
                <button ref={goRef} type="button" className="sn-spot-go" onClick={onNext} disabled={busy}>
                  {last ? 'Finish' : 'Next'}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>,
  );
}

/**
 * 🧭 The layers are drawn on <body>, never where the mount sits: `position: fixed` is measured from the nearest
 * ancestor with a transform, a filter, `contain` or `will-change` — a page slide, a frosted panel, the Maker's own
 * frame — and the ring lands off its button by however far that ancestor sits from the screen's corner. On <body> the
 * screen is the one box the ring, the blockers, the card and `getBoundingClientRect()` all agree on.
 */
function toBody(node: ReactNode): ReactNode {
  return typeof document === 'undefined' ? null : createPortal(node, document.body);
}

/** A bottom tab or a top-bar button: it does not scroll into view, it is already there. An element in a box that
    scrolls INSIDE a fixed one (a Studio tool's editor in the Maker) does scroll — its own box moves it. */
function isFixedInside(el: HTMLElement): boolean {
  for (let n: HTMLElement | null = el; n && n !== document.body; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (n !== el && /auto|scroll/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1) return false;
    if (cs.position === 'fixed' || cs.position === 'sticky') return true;
  }
  return false;
}
