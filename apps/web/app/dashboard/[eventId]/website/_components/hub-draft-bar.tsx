'use client';

import { HUB_DRAFT_BAR_FIELD, MAKER_DRAFT_BAR_EVENT, MAKER_REFRESH_EVENT, announceUnheldWrite, keepCanvasForRender, makerSave, requestMakerRefresh } from '@/lib/maker-refresh';
import { HUB_DRAFT_EXPECT_FIELD, onFirstUndoStep, undoJournal } from '@/lib/maker-drawn-undo';
import { MAKER_OPEN_RESET_EVENT } from './maker-open-reset';
import { MAKER_PRESS_APPLY_EVENT, type MakerApplyOutcome, type MakerPressApplyDetail } from './maker-press-apply';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import type { RiseRect } from '@/lib/rise-motion';
import { hubDraftAction } from '../hub-draft-actions';
import { MAKER_OPEN_PART_EVENT, useMaker } from '../../launch/_components/maker-context';
import { DraftButton } from './hub-draft-button';
import { actionButtonClass } from '@/components/action-button-class';
import { ApplyProSheet } from './apply-pro-sheet-lazy';
import { MakerGoLive } from './maker-go-live';
import { UNLOCK_AND_APPLY_PARAM, unlockAndApplyOnReturn, type HubProEffectView } from '@/lib/hub-pro-effect-view';
import { hubOwnershipOfView, hubSummaryFor, ownsHubGate, ownsHubPart, type HubOwnershipView, type HubPartId } from '@/lib/hub-parts';
import {
  HUB_RESET_NEVER_TOUCHES,
  hubDraftAnswer,
  hubDraftOutcome,
  isHubDraftIntent,
  HUB_DROP_ALL_PRO,
  type HubDraftActionResult,
  type HubDraftBarLive,
  type HubDraftHistoryRow,
  type HubDraftIntent,
  type HubDraftRefusal,
  type HubDraftSummary,
  type HubResetScope,
} from '@/lib/hub-draft';
import { PaidMark } from '@/app/_components/paid-mark';
import { paidMarkLabel } from '@/lib/paid-mark';
import { makerSaveStatusText, onMakerSave, type MakerSaveStatus } from '@/lib/maker-save-status';
import { canvasSettleWatch } from '@/lib/maker-settle';
import { formatCount } from '@/lib/format-number';
import { placePanelAt, type PanelPlace } from '@/lib/maker-panel-place';
import { MAKER_BAR_PHONE } from '@/lib/maker-phone-room';
import { IconPill } from '../../launch/_components/icon-pill';

/**
 * THE DRAFT CONTROLS — Restore · Undo · Apply, ALWAYS VISIBLE at the upper
 * right of the Maker's toolbar (Event Hub Maker Phase 3). Mounted twice, once
 * for the phone top bar and once for the desktop row — CSS, not a
 * conditional, decides which copy shows — through the server `HubDraftDock`
 * (`launch/page.tsx` → `maker-shell.tsx`).
 *
 *   <MakerShell applySlot={<HubDraftDock eventId={eventId} />} …>
 *   <form …><HubDraftField /> … </form>   // an existing panel's form now saves
 *                                          // to the draft instead of going live
 *
 * 🔑 OWNER, 2026-09-25, ON THE LIVE MAKER: *"i thought there will be an action
 * buttons RESTORE/UNDO/APPLY on the upper right nav?"* → *"upper right of the
 * top nav"*. The Phase 2 dock answered with a "Draft" badge that vanished
 * entirely when there was nothing to do, and every real control sat one tap
 * deep in a `<details>` menu — on production that read as "Draft · No draft
 * — the preview is what guests see." with NOTHING to press. The three
 * buttons below never disappear; a button with nothing to do is DISABLED
 * and says why, on tap or hover, through an adjacent `InfoTip`
 * (`app/_components/info-tip.tsx`) — the same pairing `maker-play-menu.tsx`
 * uses for "Play this scene" with nothing selected.
 *
 * Reset (a confirm flow, never a single tap) and the outcome of the last
 * action stay behind ONE ⋯ — both are read AFTER pressing something, never
 * before, so hiding them costs nothing the owner asked to see.
 *
 * ✂ THE MAKER IN 4 (2026-10-02, approved design
 * `maker_in_four_2026-09-30_fable.html`, "⋯ › Restore"): Undo and Apply stay
 * in the bar, never hidden, exactly as above; Restore became a row of the
 * Maker toolbar's one ⋯ (registered from here, still switched off with its
 * reason), and this bar's own ⋯ button went — the toolbar has ONE ⋯.
 *
 * 🔑 `DraftButton` LIVES IN ITS OWN MODULE (`hub-draft-button.tsx`), same
 * reason `HubDraftField` does (below): this file also imports `hubDraftAction`,
 * which reaches `'server-only'` through `lib/hub-look-gate.ts` — real inside
 * Next's bundler, unresolvable to a bare `tsx --test` run. A test that wants
 * to actually MOUNT a button, not just read this file's source the way
 * `hub-draft-wiring.test.ts` reads a server action's, imports it from there.
 *
 * 💳 NO PRICE IS TYPED. `priceLabel` is the live catalogue row, formatted
 * server-side, or null (and then the figure is simply absent). In the store
 * shell (`storeShell`) there is no price, no link and no pay path — a Pro key
 * is held and reads "◆ N waiting for Pro", with "Remove Pro changes" (owner 2026-10-08, "keep, marked"), and never
 * names the web (anti-steering, 3.1.1 — controller 2026-10-23). Where Apple sells Pro (`appleIap`) the dock hands
 * `storeShell: false` and the Apply sheet asks for Event Pro whole, on Apple's sheet (owner 2026-10-26).
 */

export type HubDraftBarProps = {
  eventId: string;
  summary: HubDraftSummary;
  storeShell: boolean;
  priceLabel: string | null;
  proHref: string | null;
  readError?: boolean;
  /** A form's draft save that did not land, in words (`?draft_error=`, via `HubDraftDock`). */
  saveError?: string | null;
  /**
   * 💎 The draft's Pro effects by name and place (`HubDraftBarData.proEffects`)
   * — non-empty means Apply opens the Apply sheet first. Empty in the shell.
   */
  proEffects?: readonly HubProEffectView[];
  /** The Apply sheet's first-visit tour (`customer_apply_pro_v1`) — an element, drawn inside the open sheet. */
  applyTour?: ReactNode;
  /** 👁 Shown the event's REAL ownership (not "as a free couple", outside the store shell) — picks the half of a save's bar that is theirs. */
  ownsPro?: boolean;
  /** 💎 What the event holds, part by part, as shown (`HubDraftBarData.ownership`) — a part owner's half of a save's bar. */
  ownership?: HubOwnershipView;
  /** 💎 Each part's catalogue price and Full Pro's (`HubDraftBarData`) — the Apply sheet's groups and buttons. */
  partPricePhp?: Partial<Record<HubPartId, number>>;
  fullPricePhp?: number | null;
  /** 🍎 Apple sells here (`HubDraftBarData.appleIap`) — the sheet asks for Event Pro whole, with no web figure. */
  appleIap?: boolean;
  /**
   * 🧪 The door ↺ · ✓ · Restore · Reset go through. A real Maker hands none: it is `hubDraftAction`. The dev lab
   * (`app/dev/maker-lab`) hands its own — its event is made up, and the real action sent its ↺ to the sign-in page.
   */
  draftAction?: HubDraftDoor;
};

/** The draft's one action, as the bar calls it (`hubDraftAction`'s own shape). */
export type HubDraftDoor = (eventId: string, formData: FormData) => Promise<HubDraftActionResult>;

/* The hidden field lives in `hub-draft-field.tsx` — a module with no server
   imports, so panels that render tests load can carry it. Re-exported here for
   the callers that name this file. */
export { HubDraftField } from './hub-draft-field';

/* `DraftButton` lives in `hub-draft-button.tsx` for the same reason. Re-exported
   here so this file stays the one thing other modules import by name. */
export { DraftButton } from './hub-draft-button';

const HELD_REASON: Record<HubDraftRefusal, string> = {
  needs_pro: 'needs the full Event Hub — it stays in your draft',
  waits_for_pro: 'is waiting for Plus — it stays in your draft',
  not_your_photo: 'uses a photo that is not in your Event Hub',
  song_off_the_list: 'is no longer on our music list — pick another song',
  empty_section: 'has nothing in it yet, so it cannot be shown',
  missing_section: 'no longer exists',
  needs_a_day: 'needs your day first — pick it in Details › Date; it stays in your draft',
  march_stopped: 'stopped partway — the moves before it are live; open it to see where everyone walks now',
  address_taken: 'is no longer free to take — pick another in Details › Address; it stays in your draft',
};

/** One held key, in words. (The date is never held — it is not drafted, owner 2026-11-05.) */
function heldLine(h: { label: string; reason: HubDraftRefusal }): string {
  return `${h.label} ${HELD_REASON[h.reason]}.`;
}

/** The intents the canvas RELOADS for (never drawn by the bridge): the page shows them seconds after the press. */
const DRAFT_INTENT_RELOADS: readonly HubDraftIntent[] = ['undo', 'restore', 'reset', 'history'];

/* ↺ THE HISTORY LIST (owner 2026-11-09, Build 6 Lane F ruling 5) is LAZY — loaded at the first ↺, never in the Maker's
   first load (`hub-history-sheet.tsx`). */
type HistorySheetModule = typeof import('./hub-history-sheet');
let historySheet: HistorySheetModule | null = null;
let historySheetLoad: Promise<HistorySheetModule> | null = null;
function loadHistorySheet(): Promise<HistorySheetModule> {
  historySheetLoad ??= import('./hub-history-sheet').then((m) => (historySheet = m));
  return historySheetLoad;
}
/* …warmed at idle once the Maker is up, as the drawn undo is (`onFirstUndoStep`): the first ↺ never waits for it. */
if (typeof window !== 'undefined') {
  const warm = () => void loadHistorySheet().catch(() => (historySheetLoad = null));
  const idle = (window as { requestIdleCallback?: (fn: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  if (idle) idle(warm, { timeout: 4000 });
  else window.setTimeout(warm, 1500);
}

/* ↺ THE PRESS THAT DRAWS ITS OWN UNDO (`lib/maker-undo-run.ts`) is LAZY — warmed once the journal holds a step it
   could draw (`onFirstUndoStep`), so the first ↺ never waits for it. Never in the Maker's first load. */
type UndoRunner = typeof import('@/lib/maker-undo-run');
let undoRunner: UndoRunner | null = null;
let undoRunnerLoad: Promise<UndoRunner> | null = null;
function loadUndoRunner(): Promise<UndoRunner> {
  undoRunnerLoad ??= import('@/lib/maker-undo-run').then((m) => (undoRunner = m));
  return undoRunnerLoad;
}
if (typeof window !== 'undefined') {
  onFirstUndoStep(() => {
    const idle = (window as { requestIdleCallback?: (fn: () => void) => void }).requestIdleCallback;
    if (idle) idle(() => void loadUndoRunner());
    else window.setTimeout(() => void loadUndoRunner(), 200);
  });
}

function useDraftIntent(eventId: string, action: HubDraftDoor) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<HubDraftActionResult | null>(null);
  /* ⏳ ONE PRESS, ONE STEP (owner 2026-10-11: "pressed undo twice before it reversed that edit"). The action answers
     in a moment; the page shows it seconds later, after the Maker's render and the canvas's reload. In that gap ↺ was
     live again with nothing changed on screen, and the second press was a SECOND undo. The bar now stays busy from
     the press until the page shows it (`lib/maker-settle.ts`) — watched OUTSIDE the transition below, which must end
     for the Maker's own render to commit. */
  const [settling, setSettling] = useState<HubDraftIntent | null>(null);
  /* ↺ AN UNDO THE MAKER DRAWS ITSELF (`lib/maker-drawn-undo.ts` · `lib/maker-undo-run.ts`): the journal's newest step
     is drawn backwards in this click, and its undo is a HELD save sent OUTSIDE the transition (whose `pending` would
     grey ↺ for the whole round trip) — no whole-Maker render, no new canvas page, and the next ↺ is live at once.
     The bar is busy only while the page itself still moves (a scene's redraw in place, ≈ 2 s). */
  const drawnIo = () => ({
    send: (expect: string | null) => {
      const fd = new FormData();
      fd.set('intent', 'undo');
      fd.set(HUB_DRAFT_BAR_FIELD, '1');
      if (expect) fd.set(HUB_DRAFT_EXPECT_FIELD, expect);
      // one-render: keep (batched) — a Maker draft save goes through `lib/maker-refresh.ts`, which refreshes ONCE after the last save in flight; draft intents revalidate nothing.
      return hubDraftAnswer('undo', () => makerSave(() => action(eventId, fd), () => router.refresh(), { held: true, undo: 'noted' }));
    },
    /* The server stepped back from a state the Maker did not draw: the first render after it is the truth (#6485). */
    truth: () => {
      announceUnheldWrite();
      requestMakerRefresh();
    },
    answered: setResult,
  });
  const drawnUndo = (runner: UndoRunner): boolean => {
    const drawn = runner.runDrawnUndo(drawnIo());
    if (!drawn) return false;
    /* A step drawn in full at once (a bridge message) keeps the bar as it is — no render in the press itself, so the
       page's own frame paints first; a scene's redraw in place keeps ↺ busy until it is on screen. */
    if (drawn.now) return true;
    setSettling('undo');
    void drawn.settle.then(() => setSettling(null));
    return true;
  };
  const run = (fields: Record<string, string>) => {
    const intent = isHubDraftIntent(fields.intent) ? fields.intent : null;
    if (intent === 'undo') {
      const top = undoJournal.top();
      if (top !== null && top !== 'barrier') {
        if (undoRunner) {
          if (drawnUndo(undoRunner)) return;
        } else {
          /* Pressed before the runner came (it is warmed at the first step): "Undoing…" now, drawn when it lands. */
          setSettling('undo');
          void loadUndoRunner().then(
            (runner) => {
              setSettling(null);
              if (!drawnUndo(runner)) slow(fields, intent);
            },
            () => {
              setSettling(null);
              slow(fields, intent);
            },
          );
          return;
        }
      }
    }
    if (intent === 'apply') {
      applyHeld(fields);
      return;
    }
    slow(fields, intent);
  };
  /**
   * ✓ APPLY, ANSWERED AT ITS OWN WRITE (2026-10-15, `controller-2026-10-12/maker-speed/MEASURE.md`: Apply was an unheld
   * save — a whole-Maker render and a NEW canvas page, ~9.8 s at production latency before the Maker was itself again,
   * and every save after it queued behind that render). Apply changes nothing the canvas draws (the canvas IS the
   * draft, which is now live), so it is HELD: "N changes are now live" and the count come back with the write, the
   * canvas keeps its page (`keepCanvasForRender`), and the Maker's own render runs behind, outside any transition.
   */
  const applyHeld = (fields: Record<string, string>) => {
    setSettling('apply');
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    fd.set(HUB_DRAFT_BAR_FIELD, '1');
    // one-render: keep (batched) — a Maker draft save goes through `lib/maker-refresh.ts`, which refreshes ONCE after the last save in flight; draft intents revalidate nothing.
    void hubDraftAnswer('apply', () => makerSave(() => action(eventId, fd), () => router.refresh(), { held: true, undo: 'noted' })).then((r) => {
      setSettling(null);
      if (r.ok) {
        undoJournal.clear();
        keepCanvasForRender();
        requestMakerRefresh();
      }
      setResult(r);
    });
  };
  /** Undo · Restore · Reset · Apply the Maker did NOT draw: the page shows them after the render they bring. */
  const slow = (fields: Record<string, string>, intent: HubDraftIntent | null) => {
    const watch = intent && DRAFT_INTENT_RELOADS.includes(intent) ? canvasSettleWatch() : null;
    if (watch) {
      setSettling(intent);
      void watch.done.then(() => setSettling(null));
    }
    start(async () => {
      const fd = new FormData();
      for (const [k, v] of Object.entries(fields)) fd.set(k, v);
      /* ↺ The count comes back with the answer (`HUB_DRAFT_BAR_FIELD`), so ✓ shows this step before the render lands. */
      if (watch) fd.set(HUB_DRAFT_BAR_FIELD, '1');
      /* Undo · Restore · Reset · Apply are never drawn by the bridge: the
         canvas reloads (double-buffered) for the render they bring — ONE render,
         after the write, since the action no longer re-renders the Maker in its
         own response for a draft-only intent. */
      /* 📵 …and a request that never left (no signal) is ANSWERED, never thrown into this transition — a throw here
         replaced the whole Maker with the app's error screen (`hubDraftAnswer`, measured 2026-10-11). */
      /* (its own write leaves a barrier in the ↺ journal, like any unheld write — the trim below takes it off again) */
      // one-render: keep (batched) — a Maker draft save goes through `lib/maker-refresh.ts`, which refreshes ONCE after the last save in flight; draft intents revalidate nothing.
      const r = await hubDraftAnswer(intent, () => makerSave(() => action(eventId, fd), () => router.refresh(), { held: false }));
      /* Refused: no render is coming — the bar is given back now, with the reason said beside ✓. */
      if (!r.ok) watch?.cancel();
      /* ↺ The journal follows the server: after a slow ↺, off its top (its own barrier first) until its newest step IS the server's state;
         Restore and Apply leave no step of it standing. */
      if (r.ok && intent === 'undo') undoJournal.trimTo(r.stamp ?? null);
      /* ↺ A History row moves the draft along its timeline — no step the Maker drew stands where it was. */
      if (r.ok && (intent === 'restore' || intent === 'apply' || intent === 'history')) undoJournal.clear();
      setResult(r);
    });
  };
  return { pending: pending || settling !== null, working: settling, result, run };
}

function ResultLine({ result }: { result: HubDraftActionResult | null }) {
  if (!result) return null;
  if (!result.ok) {
    return (
      <p role="alert" className="text-sm text-terracotta-700">
        {result.error}
      </p>
    );
  }
  if (result.intent !== 'apply') return null;
  return (
    <div role="status" className="text-sm text-ink/70">
      <p>
        {result.applied === 0
          ? 'Nothing new went live.'
          : `${result.applied} ${result.applied === 1 ? 'change is' : 'changes are'} now live.`}
      </p>
      {result.held.length > 0 && (
        <ul className="mt-1 list-disc pl-5">
          {result.held.map((h, i) => (
            <li key={`${h.label}-${i}`}>
              {heldLine(h)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const RESET_LABEL: Record<HubResetScope, string> = {
  save_the_date: 'Save the Date',
  rsvp: 'Invitation',
  event: 'The Day',
  editorial: 'Post Event',
  all: 'the whole Event Hub',
};

const quietButton =
  'inline-flex items-center rounded-full px-3 py-1.5 text-sm font-medium text-ink/70 hover:bg-ink/5';

/**
 * THE MAKER TOOLBAR'S DRAFT CONTROLS — ↶ Undo and ✓ Apply always sit in the
 * bar as 44 px icons, Apply the filled wine circle wearing the count of changes
 * waiting, with the shell's 👁 Preview menu between them (`useMaker().previewMenu`;
 * owner 2026-10-04: ‹ Exit · stage · ↶ · 👁 · ✓N). Apply's first tap opens the
 * Apply sheet (`ApplyProSheet`) — only its labelled Apply publishes.
 * Restore is a row of Page ▾ ("Your Event Hub"): this bar registers it there
 * (`MakerState.draft`), so Page ▾ runs THIS act.
 *
 * The draft panel — Reset's confirm — has no button of its own: Page ▾ ›
 * "Reset this stage…" opens it. Reset uses the stage the couple is looking at
 * (`useMaker().stage`).
 *
 * 📱 Its root is `display: contents`: each control is an item of the Maker's
 * one toolbar row (`maker-shell.tsx`).
 */
export function HubDraftToolbar({
  eventId,
  summary: renderedSummary,
  storeShell,
  priceLabel: renderedPriceLabel,
  proHref,
  readError: renderedReadError,
  saveError,
  proEffects: renderedProEffects = [],
  applyTour = null,
  ownsPro = false,
  ownership,
  partPricePhp,
  fullPricePhp = null,
  appleIap = false,
  draftAction = hubDraftAction,
}: HubDraftBarProps) {
  /* ⚡ THE COUNT FROM THE SAVE ITSELF (owner 2026-09-30, SPEED FIRST). A pick
     the bridge drew is followed by no render of the Maker (`lib/maker-refresh.ts`),
     so its save answers with the bar and `makerSave` hands it here. The render's
     own props win again the moment a new render arrives (a new `summary`). */
  const [fromSave, setFromSave] = useState<HubDraftBarLive | null>(null);
  useEffect(() => {
    const onBar = (e: Event) => {
      const bar = (e as CustomEvent<HubDraftBarLive>).detail;
      if (bar && typeof bar === 'object' && bar.free && bar.owned) setFromSave(bar);
    };
    window.addEventListener(MAKER_DRAFT_BAR_EVENT, onBar);
    return () => window.removeEventListener(MAKER_DRAFT_BAR_EVENT, onBar);
  }, []);
  useEffect(() => setFromSave(null), [renderedSummary]);
  /* The save answers for both; this viewer's half is the one the render drew
     with (`ownsPro`, as viewed). In the store shell there is no Apply sheet. */
  /* 💎 Part by part (2026-10-22): an event that owns some parts gets its half DERIVED from the free one — the save asked
     nobody who owns what (`hubSummaryFor`). */
  const owned = hubOwnershipOfView(ownership ?? { full: ownsPro, parts: [], paidPhp: 0, fullPricePhp: null });
  const summary = fromSave ? (ownsPro ? hubSummaryFor(fromSave.free, fromSave.owned, owned) : fromSave.free) : renderedSummary;
  const proEffects = !fromSave || storeShell ? (storeShell ? [] : renderedProEffects) : ownsPro ? fromSave.proEffects.filter((e) => !(e.gate ? ownsHubGate(owned, e.gate) : ownsHubPart(owned, e.part))) : fromSave.proEffects;
  const priceLabel = fromSave && !storeShell ? (fromSave.priceLabel ?? renderedPriceLabel) : renderedPriceLabel;
  const readError = fromSave ? false : renderedReadError;
  const maker = useMaker();
  /* 💎 THE APPLY SHEET (owner 2026-09-28: *"need to upgrade to pro when clicked
     on apply and point out the effect chosen"*). Apply opens it — never the
     write — while the draft holds a Pro effect this event has not unlocked. */
  const [sheetOpen, setSheetOpen] = useState(false);
  /* ↺ THE HISTORY LIST — open, and the ↺'s rect it rose from (✕ falls back into it). */
  const [historyFrom, setHistoryFrom] = useState<RiseRect | null | false>(false);
  const [, setHistoryLoaded] = useState(0);
  const openHistory = (button: HTMLElement | null) => {
    const r = button?.getBoundingClientRect();
    const from = r ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
    if (historySheet) setHistoryFrom(from);
    else void loadHistorySheet().then(() => {
      setHistoryLoaded((n) => n + 1);
      setHistoryFrom(from);
    });
  };
  const asksForPro = !storeShell && proHref !== null && proEffects.length > 0;
  const stage: HubResetScope = maker?.stage ?? 'rsvp';
  const { pending, working, result, run } = useDraftIntent(eventId, draftAction);
  /* ↺ A row tapped: one step back across your own newest edit is the shipped ↺ (`undo` — drawn at once when the Maker
     drew that step, `lib/maker-drawn-undo.ts`); any other row names its state (`history`, `jumpHubDraft`). */
  const tapHistory = (row: HubDraftHistoryRow, rows: readonly HubDraftHistoryRow[]) => {
    const here = rows.find((r) => r.where === 'here');
    if (row.tap === 'go' && here && row.i === here.i - 1 && !here.theirs) return run({ intent: 'undo' });
    run({ intent: 'history', to: String(row.i), stamp: row.stamp });
  };
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<PanelPlace | null>(null);
  const [asking, setAsking] = useState(false);
  /* A page that autosaves into the draft (the Logo page) reports here, beside
     Apply — `lib/maker-save-status.ts`. An error stays until a save succeeds. */
  const [saveStatus, setSaveStatus] = useState<MakerSaveStatus | null>(null);
  useEffect(() => onMakerSave(setSaveStatus), []);
  /* 🔁 A Maker control with no router of its own (the RSVP settings) asks for
     the one refresh after its save (`requestMakerRefresh`); this bar is mounted
     once in every Maker with a work area, so it answers. */
  const router = useRouter();
  useEffect(() => {
    // one-render: keep (no-revalidate) — a Maker control with no router of its own (the RSVP settings) saved to the draft — which revalidates nothing — and asks for its one render here.
    const refresh = () => router.refresh();
    window.addEventListener(MAKER_REFRESH_EVENT, refresh);
    return () => window.removeEventListener(MAKER_REFRESH_EVENT, refresh);
  }, [router]);
  /* More ▾ → "Reset this stage…" in the Maker toolbar opens THIS confirm —
     the ONLY way the panel opens (owner 2026-10-02: it opened by itself after
     Apply and would not close). Placed against the SCREEN at open, never off
     its left edge on a phone (`at`). */
  useEffect(() => {
    const open = () => {
      setAt(placePanel(panelRef.current));
      setOpen(true);
      setAsking(true);
    };
    window.addEventListener(MAKER_OPEN_RESET_EVENT, open);
    return () => window.removeEventListener(MAKER_OPEN_RESET_EVENT, open);
  }, []);
  const act = (fields: Record<string, string>) => {
    run(fields);
    setAsking(false);
  };
  /* ↺ RESTORE IS ⋯'S ROW NOW (the Maker in 4) — registered with the shell so
     the toolbar's ⋯ › Restore runs this bar's own act, switched off on the
     same field the button was (nothing to restore once the draft matches live). */
  const actRef = useRef(act);
  actRef.current = act;
  const setDraftDoor = maker?.setDraft;
  const canRestore = !pending && summary.hasChanges;
  /** The ✓ count — also told to the shell (`MakerDraftDoor.count`). */
  const applyCount = summary.hasChanges ? summary.changeCount : 0;
  /* ↺ …and HISTORY, for the ⚙ (owner 20 Nov: ↺ leaves the bar and is ⚙'s first group, with "Undo last change"). The
     list rises from the ⚙'s row; the step back is the same act the hidden step-back button below runs. */
  const canUndo = !pending && summary.canUndo;
  const historyRecent = useMemo(
    () => (summary.history ? summary.history.filter((r) => r.where !== 'ahead' && !r.base).slice(-4).reverse().map((r) => r.what) : null),
    [summary.history],
  );
  const historyBusy = working === 'undo' || working === 'history';
  const openHistoryRef = useRef(openHistory);
  openHistoryRef.current = openHistory;
  useEffect(() => {
    if (!setDraftDoor) return;
    setDraftDoor({
      canRestore,
      restore: () => actRef.current({ intent: 'restore' }),
      count: applyCount,
      proMarks: !ownsPro,
      history: {
        recent: historyRecent,
        open: () => openHistoryRef.current(null),
        canUndo,
        undo: () => actRef.current({ intent: 'undo' }),
        busy: historyBusy,
      },
    });
    return () => setDraftDoor(null);
  }, [setDraftDoor, canRestore, applyCount, ownsPro, historyRecent, canUndo, historyBusy]);
  /* ✓ APPLY IS AN ICON NOW (owner 2026-10-04, *"apply icon · undo icon · exit
     icon"*): its name says the count — "Apply 3 changes" — and its FIRST tap
     opens the Apply sheet; only the sheet's labelled Apply publishes, so a
     mis-tap on a 44 px circle never puts anything live. */
  const applyName = `Apply ${formatCount(applyCount)} ${applyCount === 1 ? 'change' : 'changes'}`;
  /* The panel always closes: its × , Cancel, a tap outside it, Esc — and a tap
     on the canvas, which is a frame of its own (a tap there never reaches this
     window as a pointerdown; it blurs it). Owner 2026-10-02: "won't close". */
  const panelRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const shut = () => setOpen(false);
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) shut();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && shut();
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', shut);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', shut);
    };
  }, [open]);
  /* The guided flow's Ready screen presses THIS Apply (`maker-press-apply.ts`):
     the same three answers the button gives, and the first of the two mounted
     bars answers — one press is one Apply. */
  const pressRef = useRef<() => MakerApplyOutcome>(() => 'nothing');
  pressRef.current = () => {
    if (pending) return 'busy';
    if (!summary.hasChanges) return 'nothing';
    if (asksForPro) {
      setSheetOpen(true);
      return 'pro-sheet';
    }
    act({ intent: 'apply' });
    return 'applying';
  };
  useEffect(() => {
    const press = (e: Event) => {
      const detail = (e as CustomEvent<MakerPressApplyDetail>).detail;
      if (!detail || detail.handled) return;
      detail.handled = true;
      detail.outcome = pressRef.current();
    };
    window.addEventListener(MAKER_PRESS_APPLY_EVENT, press);
    return () => window.removeEventListener(MAKER_PRESS_APPLY_EVENT, press);
  }, []);
  /** "Go to" — the stage it is on, the scene (or row / tool), then its part. */
  const goTo = (effect: HubProEffectView) => {
    const j = effect.jump;
    setSheetOpen(false);
    if (!j || !maker) return;
    if (j.kind === 'scene') {
      if (j.stages.length > 0 && !j.stages.includes(maker.stage)) maker.setStage(j.stages[0]!);
      // A fixed scene (the hero) selects its own panel; the rest are scenes.
      maker.select(j.fixed ? { kind: 'row', key: `f:${j.fixed}` } : { kind: 'scene', id: j.widgetId, tab: j.tab });
      if (j.element) {
        const detail = { key: j.fixed ? `f:${j.fixed}` : `w:${j.widgetType}`, widgetType: j.widgetType, el: j.element };
        window.setTimeout(() => window.dispatchEvent(new CustomEvent(MAKER_OPEN_PART_EVENT, { detail })), 0);
      }
      return;
    }
    if (j.kind === 'look') {
      /* 🎨 Look — theme, background, font and colours (`lib/maker-look-sections.ts`). */
      (maker.openDetailsItem ?? maker.setDetailsItem)?.('theme');
      maker.select({ kind: 'tool', key: 'details' });
    } else if (j.kind === 'row') maker.select({ kind: 'row', key: j.key });
    else maker.select({ kind: 'tool', key: j.key });
  };
  /* 💎 BACK FROM "UNLOCK PRO AND APPLY" (owner 2026-09-28). The purchase page
     returns with `?apply=1`. Pro active → Apply now, no second tap; still no
     Pro (cancelled, or under review) → the sheet again, the draft untouched.
     The toolbar is mounted twice (phone + desktop): the first mount to run
     takes the param off the address before it acts, so only one ever does. */
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get(UNLOCK_AND_APPLY_PARAM) !== '1') return;
    url.searchParams.delete(UNLOCK_AND_APPLY_PARAM);
    window.history.replaceState(window.history.state, '', url.toString());
    const next = unlockAndApplyOnReturn({
      asked: true,
      proEffects: proEffects.length,
      hasChanges: summary.hasChanges,
      storeShell,
    });
    if (next === 'apply') act({ intent: 'apply' });
    else if (next === 'sheet') setSheetOpen(true);
    // Once, on the render the purchase page lands on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* 📣 AN ANSWER NEVER OPENS THE PANEL (owner, live phone test 2026-10-02: it
     came back by itself after every Apply). What there is to read — an error,
     a key Apply held back, Reset's note — is SAID beside Apply
     (`hubDraftOutcome`); a finished action closes the panel. */
  useEffect(() => {
    if (result) setOpen(false);
  }, [result]);
  const outcome = hubDraftOutcome(result);
  /* Each answer is said afresh (its phone toast fades again). */
  const [outcomeN, setOutcomeN] = useState(0);
  useEffect(() => {
    if (result) setOutcomeN((n) => n + 1);
  }, [result]);
  /* The newest word wins: a status this page announced, else a form save that
     came back refused (`saveError`). An error is never truncated away. */
  const status: MakerSaveStatus | null = saveStatus ?? (saveError ? { state: 'error', text: saveError } : null);


  return (
    <div className="contents" data-maker-draft-actions="">
      {status ? (
        <span
          key={`s:${makerSaveStatusText(status)}`}
          role={status.state === 'error' ? 'alert' : 'status'}
          data-maker-save-status={status.state}
          className={`max-w-[9rem] text-[12px] font-semibold ${PHONE_TOAST} ${
            status.state === 'error' ? 'line-clamp-3 leading-tight text-terracotta-700' : 'truncate text-ink/75 max-md:sn-toast-fades'
          }`}
          title={makerSaveStatusText(status)}
        >
          {makerSaveStatusText(status)}
        </span>
      ) : outcome ? (
        <>
          <OutcomeLine key={outcomeN} outcome={outcome} />
          {/* 🕯 Go live (motion standard § 9 ③) — beside the words, once per answer. */}
          {outcome.kind === 'live' ? <MakerGoLive key={`live:${outcomeN}`} eventId={eventId} /> : null}
        </>
      ) : null}
      {readError ? (
        <span role="alert" className={`text-[12px] font-semibold text-terracotta-700 ${PHONE_TOAST}`}>
          Draft could not load
        </span>
      ) : null}
      {/* 👁 Preview — its own icon on the bar (owner 20 Nov 2026: ‹ · Stage ▾ · 👁 · ✓ Apply · ⚙). ↺ HISTORY LEFT THE BAR
          (DECISION_LOG "EVENT HUB MAKER — ONE TOOLBAR, FULL SCREEN" (5)): it is ⚙'s first group, with "Undo last change"
          — registered with the shell above (`MakerDraftDoor.history`); the list still rises from `hub-history-sheet.tsx`. */}
      <IconPill label="Preview">
        {/* ↺ ONE STEP BACK, NOT DRAWN — the button a scene's own "Undo" line presses (`SCENE_UNDO_BUTTON`,
            `scene-drag.tsx`): the step back the History list's row below "here" takes, through the same act (drawn at
            once when the Maker drew that step). ↺ itself opens the list now (owner 2026-11-09). */}
        <button
          type="button"
          hidden
          aria-hidden="true"
          tabIndex={-1}
          data-bar-item="Undo"
          data-maker-step-back=""
          disabled={pending || !summary.canUndo}
          onClick={() => act({ intent: 'undo' })}
        />
        {/* 👁 The shell's Preview menu, beside Undo (owner 2026-10-04: ⋯ → Preview). */}
        {maker?.previewMenu ?? null}
      </IconPill>
      <IconPill tone="apply">
      <span className="relative inline-flex" data-maker-apply="" data-tour="maker-apply">
        <DraftButton
          label="Apply"
          name={applyName}
          icon={<Check aria-hidden className="h-5 w-5" strokeWidth={2.4} />}
          primary
          bar="apply"
          phone={{ width: MAKER_BAR_PHONE.applyTop }}
          disabled={pending || !summary.hasChanges}
          disabledReason="No changes to apply"
          onClick={() => setSheetOpen(true)}
        />
        {/* Apply (N) — the changes guests do not see yet (design: "Apply 3"). */}
        {summary.hasChanges ? (
          <span
            aria-label={`${formatCount(summary.changeCount)} ${summary.changeCount === 1 ? 'change' : 'changes'} waiting`}
            data-maker-apply-count=""
            className="pointer-events-none absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-terracotta-700 px-1 text-[12px] font-bold leading-none text-cream"
          >
            {formatCount(summary.changeCount)}
          </span>
        ) : null}
      </span>
      </IconPill>
      {/* ↺ The History list — portalled full screen by the sheet itself (`hub-history-sheet.tsx`). */}
      {historyFrom !== false && historySheet && summary.history ? (
        <historySheet.default
          rows={summary.history}
          applyCount={applyCount}
          pending={pending}
          from={historyFrom}
          onTap={(row) => tapHistory(row, summary.history ?? [])}
          onApply={() => {
            setHistoryFrom(false);
            setSheetOpen(true);
          }}
          onClose={() => setHistoryFrom(false)}
        />
      ) : null}
      {/* Portalled to <body>: the toolbar sits in a glass bar, and a `backdrop-filter`
          ancestor would make `position: fixed` hug the bar instead of the screen. */}
      {sheetOpen && typeof document !== 'undefined' ? createPortal(
        <ApplyProSheet
          effects={asksForPro ? proEffects : []}
          changeCount={summary.changeCount}
          changes={summary.changes}
          heldForPro={storeShell ? summary.proCount : 0}
          onRemoveHeld={storeShell ? () => run({ intent: 'drop', effect: HUB_DROP_ALL_PRO }) : undefined}
          priceLabel={priceLabel}
          proHref={proHref}
          pending={pending}
          onGo={goTo}
          onRemove={(e) => run({ intent: 'drop', effect: e.id })}
          onApplyFree={() => {
            setSheetOpen(false);
            act({ intent: 'apply' });
          }}
          onClose={() => setSheetOpen(false)}
          tour={applyTour}
          pricing={
            /* 🍎 The app sells Event Pro whole — never part by part (owner 2026-10-26: "just have the upgrade" — the
               one plan, Event Pro); its sheet is the one-unlock sheet. On the web the parts follow the catalogue: none on sale →
               no part price was read → the same one-unlock sheet. */
            !storeShell && !appleIap && partPricePhp && Object.keys(partPricePhp).length > 0
              ? { partPricePhp, fullPricePhp, ownership: ownership ?? { full: false, parts: [], paidPhp: 0, fullPricePhp: null } }
              : null
          }
        />,
        document.body,
      ) : null}
      <div ref={panelRef} className="relative" data-maker-draft-panel="">
        {/* Portalled and FIXED to the screen (like the Apply sheet): inside the
            glass bar an absolute box hung off its anchor's right edge and, on a
            phone's second row, ran off the screen's left (owner 2026-10-02). */}
        {open && typeof document !== 'undefined' ? createPortal(
        <div
          ref={boxRef}
          role="dialog"
          aria-label="Your draft"
          data-maker-draft-box=""
          style={at ? { position: 'fixed', top: at.top, left: at.left, width: at.width } : { position: 'fixed', top: 64, left: 8, right: 8 }}
          className="z-[90] flex flex-col gap-2 rounded-xl bg-cream p-3 pr-11 shadow-lg"
        >
          <button
            type="button"
            aria-label="Close"
            data-maker-draft-close=""
            onClick={() => setOpen(false)}
            className="sn-press absolute right-1.5 top-1.5 inline-flex h-10 w-10 items-center justify-center rounded-full text-ink/75 hover:bg-ink/5"
          >
            <X aria-hidden className="h-4 w-4" strokeWidth={2} />
          </button>
          {summary.hasChanges ? (
            <p className="text-sm text-ink/80">
              {formatCount(summary.changeCount)} {summary.changeCount === 1 ? 'change' : 'changes'} guests do not see yet.
            </p>
          ) : readError ? (
            <p role="alert" className="text-sm text-terracotta-700">
              Draft could not be loaded — reload
            </p>
          ) : (
            <p className="text-sm text-ink/70">No draft — the preview is what guests see.</p>
          )}
          {summary.proCount > 0 &&
            (storeShell ? (
              <p className="inline-flex items-center gap-1 text-sm text-ink/70" data-maker-held-for-pro="">
                <PaidMark state="try" bare label="the full Event Hub" size="xs" />
                {formatCount(summary.proCount)} waiting for Plus
              </p>
            ) : (
              <p className="text-sm text-ink/70">
                <PaidMark state="try" bare word="PLUS" label={paidMarkLabel('try', 'the full Event Hub')} className="mr-1 align-middle" />
                Apply needs the full Event Hub{priceLabel ? ` · ${priceLabel}` : ''} · one-time · all four stages
                {proHref && (
                  <>
                    {' '}
                    <Link href={proHref} className="font-semibold text-terracotta-700 underline underline-offset-2">
                      Get the full Event Hub
                    </Link>
                  </>
                )}
              </p>
            ))}
          {!asking ? (
            <div className="flex flex-wrap gap-1">
              <button type="button" className={quietButton} onClick={() => setAsking(true)}>
                Reset {RESET_LABEL[stage]}…
              </button>
            </div>
          ) : (
            <div role="group" aria-label="Reset to our design" className="flex flex-col gap-2">
              <p className="text-sm text-ink">
                Reset {RESET_LABEL[stage]} to the page we designed? It goes into your draft — guests see nothing
                until you Apply, and Undo or Restore takes it back. It never touches:
              </p>
              <ul className="list-disc pl-5 text-sm text-ink/70">
                {HUB_RESET_NEVER_TOUCHES.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  className={actionButtonClass('brand', { main: true })}
                  disabled={pending}
                  onClick={() => act({ intent: 'reset', stage })}
                >
                  Reset in my draft
                </button>
                <button type="button" className={quietButton} onClick={() => setAsking(false)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
          {result?.ok && result.intent === 'reset' ? (
            <p role="status" className="text-sm text-ink/70">
              Reset in your draft. Guests still see the old page until you Apply.
            </p>
          ) : null}
          <ResultLine result={result} />
        </div>,
        document.body,
        ) : null}
      </div>
    </div>
  );
}

function placePanel(anchor: HTMLElement | null): PanelPlace | null {
  const r = anchor?.getBoundingClientRect();
  return r ? placePanelAt(r, window.innerWidth) : null;
}

/**
 * 📱 ON A PHONE A STATUS IS SAID OVER THE CANVAS, just under the bar — never as a
 * third toolbar row (owner 2026-10-02: *"the screen is too clumped"*; the bar is
 * two rows, `MAKER_PHONE_BAR_PX`). A quiet one ("Live now") fades after a few
 * seconds; an error stays until the next action.
 */
const PHONE_TOAST =
  'max-md:pointer-events-none max-md:absolute max-md:left-2 max-md:right-2 max-md:top-full max-md:z-30 max-md:mt-1 max-md:max-w-none max-md:rounded-full max-md:bg-cream/95 max-md:px-3 max-md:py-1 max-md:shadow-sm';

/** 📣 The outcome, said beside Apply (`hubDraftOutcome`) — never a box that opens. */
function OutcomeLine({ outcome }: { outcome: NonNullable<ReturnType<typeof hubDraftOutcome>> }) {
  const quiet = `max-w-[9rem] truncate text-[12px] font-semibold text-ink/75 ${PHONE_TOAST} max-md:sn-toast-fades`;
  const loud = `max-w-[11rem] line-clamp-3 text-[12px] font-semibold leading-tight text-terracotta-700 ${PHONE_TOAST}`;
  if (outcome.kind === 'live') return <span role="status" data-maker-save-status="applied" className={quiet}>Live now</span>;
  if (outcome.kind === 'reset') return <span role="status" data-maker-save-status="reset" className={quiet}>Reset in your draft</span>;
  if (outcome.kind === 'error') return <span role="alert" data-maker-save-status="error" className={loud}>{outcome.text}</span>;
  const all = outcome.held.map(heldLine).join(' ');
  const one = outcome.held.length === 1 ? outcome.held[0]! : null;
  return (
    <span role="alert" data-maker-save-status="held" title={all} className={loud}>
      {one ? heldLine(one) : `${formatCount(outcome.held.length)} changes stay in your draft — ${HELD_REASON[outcome.held[0]!.reason].split(' — ')[0]}.`}
    </span>
  );
}
