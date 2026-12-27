'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import {
  Radio,
  Star,
  Video,
  Images,
  Sparkles,
  Tv,
  AlertTriangle,
  Wand2,
  Camera,
  MonitorPlay,
  ExternalLink,
  LayoutGrid,
  Rows3,
  ChevronLeft,
} from 'lucide-react';
import { useToast } from '@/app/_components/toast/toast-provider';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { END_BROADCAST_CONFIRM, GO_LIVE_CONFIRM } from '@/lib/live-studio-go-live-confirm';
import {
  setProgramSource,
  setLive,
  fireMoment,
  setScreenSource,
  type ControlActionResult,
} from './actions';
import type { PanoodMomentRow } from '@/lib/panood-moments';
import type { PanoodControlState } from '@/lib/panood-control';
import { RunHereNotice } from '@/app/panood/control/[eventId]/_components/run-here';
import type { RunnerRole, SendsBy } from '@/lib/panood-one-runner';
import { watchPanoodCameras, type PeerConnectionState } from '@/lib/panood-webrtc';
import { getPanoodIceServers } from '@/app/panood/actions';
import { panoodStreamingEnabled } from '@/lib/panood-camera-seats-pure';
import { SetnayanOverlay } from './_components/setnayan-overlay';
import { consoleFitHeight } from '@/lib/panood-console-fit';
import { BREAKPOINTS } from '@/lib/use-responsive';
import {
  resolveConsoleLayout,
  deviceLayout,
  parseStoredLayout,
  CONSOLE_LAYOUT_STORAGE_KEY,
  type ConsoleLayout,
} from '@/lib/panood-console-layout';
import { WATERMARK_COPY, type WatermarkDecision } from '@/lib/panood-watermark';
import {
  installProgramBridge,
  clampSplitRatio,
  splitRatioFromPointer,
  SPLIT_RATIO_STEP,
  SPLIT_RATIO_MIN,
  SPLIT_RATIO_MAX,
} from '@/lib/panood-program-bridge';
import { PaidMark } from '@/app/_components/paid-mark';
import { paidMarkLabel } from '@/lib/paid-mark';

import { InfoTip } from '@/app/_components/info-tip';
// Client-safe row shapes. The server page (broadcast/page.tsx) STRIPS server-only
// secrets — the camera claim_qr_token (a per-camera seat-hijack credential) and
// the screen pairing_code — before this data crosses into the 'use client'
// boundary, so they never reach the browser / RSC payload. These types
// intentionally omit them; the console only needs index/label/status/source.
type PanoodCameraRow = {
  id: number;
  camera_index: number;
  label: string | null;
  status: string;
};
type PanoodScreenRow = {
  id: number;
  screen_index: number;
  name: string | null;
  current_source: string;
  status: string;
};

/**
 * The REAL Live Studio multicam control room (iteration 0011, PR4) — client console.
 *
 * Layout (from the agreed prototypes + the switcher-UI research):
 *   • PROGRAM monitor — always-on, shows what's broadcasting (the anchor).
 *   • SOURCES rail — tally-bordered thumbnails: every camera + the two walls
 *     (Photo wall / Live background) as sources; tap = it's live (single-stage
 *     default — Preview/Take Director Mode is a later opt-in, NOT this PR).
 *   • MOMENT DIRECTOR — big one-tap moment buttons (the PRIMARY control for a
 *     non-engineer); tapping recomposes program + walls in one move.
 *   • SCREENS manager — per venue screen mode/source.
 *   • Go-live toggle + Mark.
 *
 * Every control calls a server action that PERSISTS to the control plane, then
 * we revalidate (the page is a server component, so the persisted state re-reads
 * on the next render). We use a pending transition + optimistic local echo so
 * the tally border / active chip flips instantly, then settles to server truth.
 *
 * Video feeds are PLACEHOLDERS — clearly labeled "preview — live video arrives
 * with the streaming rollout". No engine is wired yet.
 *
 * Responsive (locked mobile ruleset): desktop = a board; mobile = PROGRAM on
 * top + a swipeable camera strip + a bottom tab (Moments / Cameras / Walls) +
 * a thumb-zone Go-live.
 */

const WALL_SOURCES = [
  { key: 'photos', label: 'Memory lane', Icon: Images },
  { key: 'live_bg', label: 'Live background', Icon: Sparkles },
] as const;

const SCREEN_MODES = [
  { key: 'photos', label: 'Photos' },
  { key: 'mirror', label: 'Mirror' },
  { key: 'live_bg', label: 'Live bg' },
  { key: 'off', label: 'Off' },
] as const;

type MobileTab = 'moments' | 'cameras' | 'walls';

function cameraSourceKey(cam: PanoodCameraRow): string {
  return `cam${cam.camera_index}`;
}

function cameraLabel(cam: PanoodCameraRow): string {
  return cam.label?.trim() || `Camera ${cam.camera_index}`;
}

export function PanoodControlRoom({
  eventId,
  eventName,
  owned,
  cameras,
  screens,
  moments,
  controlState,
  watermark,
}: {
  eventId: string;
  /** Couple's display name — 12px in the status strip, not a 36px h1 above the console. */
  eventName: string;
  /** Paid? Drives the one-word PREVIEW chip. The real paywall is the overlay on every surface. */
  owned: boolean;
  cameras: PanoodCameraRow[];
  screens: PanoodScreenRow[];
  moments: PanoodMomentRow[];
  controlState: PanoodControlState | null;
  /**
   * SERVER-decided overlay state (lib/panood-watermark). Never re-derived here — a client-side
   * paywall decision would be one devtools edit from free. The client only RENDERS it.
   */
  watermark: WatermarkDecision;
}) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [isPending, startTransition] = useTransition();

  // Optimistic local echo of the control plane — flips instantly on tap, then
  // the revalidated server render becomes the source of truth on next paint.
  const [program, setProgram] = useState<string | null>(
    controlState?.program_source ?? null,
  );
  const [live, setLiveLocal] = useState<boolean>(controlState?.is_live ?? false);
  const [activeMoment, setActiveMoment] = useState<number | null>(
    controlState?.active_moment_id ?? null,
  );
  const [screenSources, setScreenSources] = useState<Record<number, string>>(() =>
    Object.fromEntries(screens.map((s) => [s.id, s.current_source])),
  );
  const [mobileTab, setMobileTab] = useState<MobileTab>('moments');

  // ── Console layout (board vs compact) ───────────────────────────────────────
  // Keyed off the DEVICE, not the viewport. The console used a `lg:` breakpoint, which meant
  // snapping OBS beside it on a laptop collapsed the director board into the phone layout —
  // during setup for a broadcast. `screen.width` and pointer type don't move when a window does.
  //
  // `layout === null` until mount: the server cannot know the device, so the first paint keeps
  // the original CSS breakpoints (both branches rendered, one display:none). Resolving in an
  // effect avoids a hydration mismatch, and the visible result is identical on any machine where
  // window ≈ screen — which is most of them.
  const [layout, setLayout] = useState<ConsoleLayout | null>(null);
  const [layoutOverride, setLayoutOverride] = useState<ConsoleLayout | null>(null);
  // Captured when the show goes on air. While set, device signals stop moving the layout.
  const frozenLayoutRef = useRef<ConsoleLayout | null>(null);

  useEffect(() => {
    const stored = parseStoredLayout(window.localStorage.getItem(CONSOLE_LAYOUT_STORAGE_KEY));
    setLayoutOverride(stored);
  }, []);

  useEffect(() => {
    function recompute() {
      const pointerFine = window.matchMedia('(pointer: fine)').matches;
      setLayout(
        resolveConsoleLayout({
          override: layoutOverride,
          pointerFine,
          screenWidth: window.screen?.width ?? window.innerWidth,
          frozen: frozenLayoutRef.current,
        }),
      );
    }
    recompute();
    // Only real device changes are worth listening to — an external monitor being plugged in,
    // or a tablet gaining a trackpad. Deliberately NOT a resize listener.
    const mq = window.matchMedia('(pointer: fine)');
    mq.addEventListener('change', recompute);
    return () => mq.removeEventListener('change', recompute);
  }, [layoutOverride]);

  // Freeze on the way ON AIR, release when the show stops.
  useEffect(() => {
    if (live) {
      frozenLayoutRef.current =
        frozenLayoutRef.current ??
        layout ??
        deviceLayout(
          window.matchMedia('(pointer: fine)').matches,
          window.screen?.width ?? window.innerWidth,
        );
    } else {
      frozenLayoutRef.current = null;
    }
  }, [live, layout]);

  // ── Scroll-free fit ────────────────────────────────────────────────────────
  // The console must fit one screen: during a ceremony, a control below the fold is a control
  // you cannot reach. Height is MEASURED from the console's own top rather than summed from the
  // shell's chrome (sticky bar + padding + mobile nav), so changing any of those can't rot this.
  const consoleRef = useRef<HTMLDivElement>(null);
  const [fitHeight, setFitHeight] = useState<number | null>(null);
  useEffect(() => {
    function measure() {
      const el = consoleRef.current;
      if (!el) return;
      const safeRaw = getComputedStyle(document.documentElement).getPropertyValue('--sn-safe-bottom');
      setFitHeight(
        consoleFitHeight({
          consoleTop: el.getBoundingClientRect().top,
          viewportHeight: window.innerHeight,
          // The bottom nav is `tab:hidden` in the event tree (701, owner 2026-10-19 —
          // `BottomDock boundary="tab"`) — VIEWPORT-driven, not layout-driven. The two can
          // disagree (a laptop in Compact still has no bottom nav).
          bottomNavVisible: !window.matchMedia(`(min-width: ${BREAKPOINTS.tab}px)`).matches,
          safeAreaBottom: Number.parseFloat(safeRaw) || 0,
        }),
      );
    }
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
    };
    // Re-measure when the layout flips: the two modes put the console at different offsets.
  }, [layout]);

  function chooseLayout(next: ConsoleLayout): void {
    setLayoutOverride(next);
    try {
      window.localStorage.setItem(CONSOLE_LAYOUT_STORAGE_KEY, next);
    } catch {
      // Private-mode / storage-disabled: the choice still applies for this session.
    }
  }

  // Real streaming (owner-gated NEXT_PUBLIC_PANOOD_STREAMING_ENABLED). When ON,
  // watch every publishing camera over WebRTC (P2P, STUN-only, nothing stored) and
  // keep each camera's live stream — the PROGRAM monitor shows the on-air one and
  // every SOURCE tile shows its own feed (multiview). When OFF, this is inert and
  // both the monitor and the tiles show placeholders.
  const streamingOn = panoodStreamingEnabled();
  const [camStreams, setCamStreams] = useState<Record<string, MediaStream>>({});
  // Per-slot transport state. Until now this was thrown away (`onSlotState: () => {}`), which is
  // why a dropped camera was undetectable: nothing removed the stream, so every surface kept
  // showing a still frame and the tile chip reported the STALE database status.
  const [slotStates, setSlotStates] = useState<Record<string, PeerConnectionState>>({});

  /**
   * Forget a camera's picture. Called when its peer fails OR when its track ends/mutes — two
   * independent signals, because a phone can release the camera while the peer still reports
   * 'connected'. Removing the stream is what turns a frozen frame into an honest "signal lost".
   */
  const dropSlot = useCallback((slot: string) => {
    setCamStreams((prev) => {
      if (!(slot in prev)) return prev;
      const next = { ...prev };
      delete next[slot];
      return next;
    });
    setSlotStates((prev) => ({ ...prev, [slot]: 'failed' }));
  }, []);
  const viewerRef = useRef<ReturnType<typeof watchPanoodCameras> | null>(null);
  const [role, setRole] = useState<RunnerRole>('runs');
  const [otherSends, setOtherSends] = useState<SendsBy>(null);
  // An open program window during the show is what the host's encoder sends to the viewers.
  const [windowOpen, setWindowOpen] = useState(false);
  const mySends: SendsBy = windowOpen && live ? 'window' : null;
  const mySendsRef = useRef(mySends);
  mySendsRef.current = mySends;
  useEffect(() => viewerRef.current?.sendsChanged(), [mySends]);
  useEffect(() => {
    if (!streamingOn) return;
    let viewer: ReturnType<typeof watchPanoodCameras> | null = null;
    let cancelled = false;
    // Fetch ICE servers (STUN + a minted TURN relay when configured) before
    // opening any peer connection, so the control room and the operator phones
    // meet on the SAME relay — the phones a mobile-data operator can't otherwise
    // reach. Falls back to STUN-only if the action fails.
    void getPanoodIceServers(eventId)
      .catch(() => ({ iceServers: undefined as RTCIceServer[] | undefined }))
      .then(({ iceServers }) => {
        if (cancelled) return;
        viewer = watchPanoodCameras({
          eventId,
          iceServers,
          onTrack: (slot, stream) => {
            setCamStreams((prev) => (prev[slot] === stream ? prev : { ...prev, [slot]: stream }));
            setSlotStates((prev) => ({ ...prev, [slot]: 'connected' }));
            // Second signal, independent of the peer connection: the phone can end a track
            // (app backgrounded, camera released, user navigates away) while the RTCPeerConnection
            // still reports 'connected'. Without this the tile keeps its last decoded frame.
            for (const track of stream.getTracks()) {
              track.onended = () => dropSlot(slot);
              track.onmute = () => dropSlot(slot);
            }
          },
          sends: () => mySendsRef.current,
          onOther: setOtherSends,
          onRole: (next) => {
            setRole(next);
            if (next !== 'stands-by') return;
            setCamStreams({}); // the pictures are on the other screen now
            setSlotStates({});
          },
          onSlotState: (slot, state) => {
            setSlotStates((prev) => (prev[slot] === state ? prev : { ...prev, [slot]: state }));
            // A failed peer must LOSE its picture. Leaving the stream in place is what made a
            // dropped camera invisible: the monitor, the thumbnail and the OBS capture all held a
            // frozen frame while every indicator still said "fine".
            if (state === 'failed') dropSlot(slot);
          },
        });
        viewerRef.current = viewer;
      });
    return () => {
      cancelled = true;
      viewerRef.current = null;
      viewer?.close();
    };
  }, [eventId, streamingOn]);
  const programStream = program ? camStreams[program] ?? null : null;
  // The on-air source lost its feed — the single most important thing this console can tell an
  // operator, and until now it told them nothing at all.
  const programLost = Boolean(program && slotStates[program] === 'failed' && !programStream);

  // ── Split cam (PR #5) ───────────────────────────────────────────────────────
  // A second source composited beside PROGRAM at an operator-set ratio. Purely
  // CLIENT state: the composite is drawn in the browser (and mirrored into the
  // OBS pop-out over the bridge), so there is no control-plane row and no server
  // action — nothing to persist, nothing to break if the console reloads mid-event.
  // Picking a new PROGRAM clears the split so a cut is never ambiguous.
  const [splitSource, setSplitSource] = useState<string | null>(null);
  const [splitRatio, setSplitRatio] = useState(0.5);
  const splitStream = splitSource ? camStreams[splitSource] ?? null : null;

  function handleToggleSplit(source: string): void {
    setSplitSource((prev) => (prev === source ? null : source));
    setSplitRatio(0.5); // a fresh pairing always starts even
  }

  // ── OBS program-output pop-out (PR #4) ──────────────────────────────────────
  // Publish the composited PROGRAM frame onto a same-origin window bridge the
  // chrome-less pop-out reads. The pop-out shares THESE MediaStream objects by
  // reference — it must never open its own WebRTC viewer, which would steal the
  // phones' streams from this console (one publisher → one viewer per slot).
  const programLabelForBridge = labelForSource(program, cameras);
  const bridgeRef = useRef<ReturnType<typeof installProgramBridge> | null>(null);
  const popoutRef = useRef<Window | null>(null);
  useEffect(() => {
    bridgeRef.current = installProgramBridge(undefined, undefined, setWindowOpen);
    return () => {
      bridgeRef.current?.dispose();
      bridgeRef.current = null;
      // ⚠️ We deliberately do NOT close the pop-out here.
      //
      // This cleanup runs on ANY unmount — including an ordinary client-side navigation. Two
      // links inside the console (the status-strip camera icon and "Connect a camera" in the
      // sources rail) therefore used to CLOSE THE OBS CAPTURE WINDOW mid-broadcast. That is
      // exactly what an operator taps when a camera drops, so the recovery action killed the
      // stream. Closing someone's live output as a side effect of navigation is never right.
      //
      // The pop-out looks after itself instead: it re-resolves the bridge on a timer, so it
      // reattaches when the console remounts and shows an explicit card if the tab really closed.
    };
  }, []);
  useEffect(() => {
    bridgeRef.current?.publish({
      source: program,
      label: programLabelForBridge,
      live,
      stream: programStream,
      secondaryStream: splitStream,
      splitRatio,
      overlay: watermark.overlay,
      overlayReason: watermark.reason,
    });
  }, [
    program,
    programLabelForBridge,
    live,
    programStream,
    splitStream,
    splitRatio,
    watermark.overlay,
    watermark.reason,
  ]);

  function openProgramPopout(): void {
    const existing = popoutRef.current;
    if (existing && !existing.closed) {
      existing.focus();
      return;
    }
    const win = window.open(
      `/panood/program/${eventId}`,
      // A NAMED target so repeat clicks reuse the same OBS-captured window
      // instead of spawning a second one the operator has to re-add as a source.
      `setnayan-program-${eventId}`,
      'width=1280,height=720,menubar=no,toolbar=no,location=no,status=no',
    );
    if (!win) {
      toast.error('Your browser blocked the pop-out. Allow pop-ups for Setnayan, then try again.');
      return;
    }
    popoutRef.current = win;
  }

  function run(
    action: () => Promise<ControlActionResult>,
    onError?: () => void,
  ): void {
    startTransition(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`) — mid-broadcast the control room stays, and the press is put back (`onError`).
      const res = await action().catch((): ControlActionResult => ({ error: 'That did not reach Setnayan. Check your connection and press again.' }));
      if ('error' in res) {
        toast.error(res.error);
        onError?.();
      }
    });
  }

  function handleSetProgram(source: string): void {
    const prev = program;
    setProgram(source); // optimistic
    setActiveMoment(null); // a manual cut clears the active-moment highlight
    // Cutting to a source that IS the split partner would put the same camera on
    // both sides; clear instead of showing a mirrored frame.
    if (splitSource === source) setSplitSource(null);
    run(
      () => setProgramSource(eventId, source),
      () => setProgram(prev),
    );
  }

  function handleFireMoment(moment: PanoodMomentRow): void {
    const prevProgram = program;
    const prevMoment = activeMoment;
    setActiveMoment(moment.id); // optimistic
    if (moment.config?.program_source) setProgram(moment.config.program_source);
    if (moment.config?.walls_source) {
      // optimistic walls echo
      setScreenSources((cur: Record<number, string>) => {
        const next = { ...cur };
        for (const s of screens) next[s.id] = moment.config!.walls_source!;
        return next;
      });
    }
    run(
      () => fireMoment(eventId, moment.id),
      () => {
        setActiveMoment(prevMoment);
        setProgram(prevProgram);
      },
    );
  }

  function handleSetScreen(screen: PanoodScreenRow, source: string): void {
    const prev = screenSources[screen.id] ?? screen.current_source;
    setScreenSources((cur: Record<number, string>) => ({ ...cur, [screen.id]: source }));
    run(
      () => setScreenSource(eventId, screen.id, source),
      () =>
        setScreenSources((cur: Record<number, string>) => ({
          ...cur,
          [screen.id]: prev,
        })),
    );
  }

  // Owner 2026-11-05 (item 11): going on air asks once first. Owner 8 Dec 2026 (Phase 8 question 41): ending asks once
  // too (lib/live-studio-go-live-confirm.ts END_BROADCAST_CONFIRM) — it closes that video for good.
  async function handleToggleLive(): Promise<void> {
    const next = !live;
    if (next ? !(await confirm(GO_LIVE_CONFIRM)) : !(await confirm(END_BROADCAST_CONFIRM))) return;
    setLiveLocal(next); // optimistic
    run(
      () => setLive(eventId, next),
      () => setLiveLocal(!next),
    );
  }

  const programLabel = labelForSource(program, cameras);

  return (
    <div
      ref={consoleRef}
      // Fixed-height flex column so nothing below the fold. `min-h-0` on the children is what
      // lets the monitor actually shrink — without it a flex child refuses to go below its
      // content size and the page scrolls anyway.
      className="flex flex-col gap-3 overflow-hidden"
      style={fitHeight ? { height: `${fitHeight}px` } : undefined}
    >
      {dialog}
      <RunHereNotice role={role} runHere={() => viewerRef.current?.runHere()} otherSends={otherSends} mySends={mySends} />
      {/* ── STATUS STRIP · 44px ────────────────────────────────────────────────────────────
          Everything the page header used to spend ~150px saying, in one row that is also useful
          during a show. 44px and not 32 because `globals.css` puts `min-height:44px` on every
          <button> and this row holds several — fighting that with overrides would be a lie about
          the tap targets. */}
      <div className="flex h-11 shrink-0 items-center gap-2 rounded-lg border border-ink/10 bg-ink/[0.03] px-2">
        {!live && (
          <Link
            href={`/dashboard/${eventId}/studio/panood/setup`}
            aria-label="Back to Live Watch setup"
            title="Back to Live Watch setup"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink/70 hover:bg-ink/5 hover:text-ink"
          >
            <ChevronLeft aria-hidden className="h-4 w-4" strokeWidth={2} />
          </Link>
        )}

        <span className="min-w-0 truncate text-xs font-medium text-ink/70">{eventName}</span>

        {!owned && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[12px] uppercase tracking-[0.16em] text-terracotta">
            <PaidMark state="locked" label={paidMarkLabel('locked', 'Live Watch')} size="xs" tone="current" />
            Preview
          </span>
        )}
        {!streamingOn && (
          <span className="shrink-0 text-[12px] uppercase tracking-[0.16em] text-ink/70">
            No video yet
          </span>
        )}

        <span
          className={`ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold uppercase tracking-[0.15em] ${
            live ? 'bg-danger-600 text-cream' : 'bg-ink/10 text-ink/70'
          }`}
        >
          <span
            aria-hidden
            className={`h-1.5 w-1.5 rounded-full ${live ? 'animate-pulse bg-cream' : 'bg-ink/40'}`}
          />
          {live ? 'On air' : 'Off air'}
        </span>

        <Link
          href={`/dashboard/${eventId}/studio/panood/cameras`}
          aria-label="Connect cameras"
          title="Connect cameras — send a link to each phone"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink/70 hover:bg-ink/5 hover:text-ink"
        >
          <Camera aria-hidden className="h-4 w-4" strokeWidth={2} />
        </Link>

        {streamingOn && (
          <button
            type="button"
            onClick={openProgramPopout}
            aria-label="Pop out for OBS"
            title="Opens a clean window with no controls — add it to OBS as a Window Capture."
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink/70 hover:bg-ink/5 hover:text-ink"
          >
            <ExternalLink aria-hidden className="h-4 w-4" strokeWidth={2} />
          </button>
        )}

        {/* Board/Compact is a set-once-per-device control (it persists), so it does not deserve
            a permanent row of its own. Icon-only, at the end. */}
        {layout !== null && (
          <button
            type="button"
            onClick={() => chooseLayout(layout === 'board' ? 'compact' : 'board')}
            aria-label={layout === 'board' ? 'Switch to compact console' : 'Switch to director board'}
            title={layout === 'board' ? 'Switch to compact console' : 'Switch to director board'}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink/70 hover:bg-ink/5 hover:text-ink"
          >
            {layout === 'board' ? (
              <Rows3 aria-hidden className="h-4 w-4" strokeWidth={2} />
            ) : (
              <LayoutGrid aria-hidden className="h-4 w-4" strokeWidth={2} />
            )}
          </button>
        )}
      </div>

      {/* ===== DIRECTOR BOARD ===== */}
      {/* Before mount (layout === null) the original CSS breakpoints apply, so the server render
          and first paint are unchanged. After mount the device decision takes over. */}
      <div
        className={
          layout === null
            ? 'hidden min-h-0 flex-1 gap-5 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]'
            : layout === 'board'
              ? 'grid min-h-0 flex-1 gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]'
              : 'hidden'
        }
      >
        {/* Left column: program takes the slack; the rails below scroll internally. */}
        <div className="flex min-h-0 flex-col gap-4 overflow-hidden">
          <ProgramMonitor
            label={programLabel}
            live={live}
            stream={programStream}
            onPopout={streamingOn ? openProgramPopout : undefined}
            overlay={watermark.overlay}
            overlayReason={watermark.reason}
            signalLost={programLost}
            splitStream={splitStream}
            splitRatio={splitRatio}
            onSplitRatioChange={setSplitRatio}
          />
          {/* Rails under the monitor scroll as a group so PROGRAM above stays pinned. Capped at
              half the column: the monitor is the anchor and must never be squeezed out by a
              long moment list. */}
          <div className="flex max-h-[50%] shrink-0 flex-col gap-4 overflow-y-auto overscroll-contain">
            <SourcesRail
            eventId={eventId}
            cameras={cameras}
            program={program}
            onPick={handleSetProgram}
            disabled={isPending}
            camStreams={camStreams}
            splitSource={splitSource}
            onToggleSplit={streamingOn ? handleToggleSplit : undefined}
            overlay={watermark.overlay}
          />
            <MomentDirector
              moments={moments}
              activeMoment={activeMoment}
              onFire={handleFireMoment}
              disabled={isPending}
            />
          </div>
        </div>

        {/* Right column: scrolls internally so a long screens list never grows the console. */}
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain">
          <GoLivePanel
            live={live}
            onToggle={() => void handleToggleLive()}
            disabled={isPending}
          />
          <ScreensManager
            screens={screens}
            sources={screenSources}
            onRoute={handleSetScreen}
            disabled={isPending}
          />
        </div>
      </div>

      {/* ===== MOBILE STACK ===== */}
      <div
        className={
          layout === null
            ? 'flex min-h-0 flex-1 flex-col gap-3 lg:hidden'
            : layout === 'compact'
              ? 'flex min-h-0 flex-1 flex-col gap-3'
              : 'hidden'
        }
      >
        <ProgramMonitor
          label={programLabel}
          live={live}
          stream={programStream}
          onPopout={streamingOn ? openProgramPopout : undefined}
          overlay={watermark.overlay}
          overlayReason={watermark.reason}
          signalLost={programLost}
          splitStream={splitStream}
          splitRatio={splitRatio}
          onSplitRatioChange={setSplitRatio}
        />

        {/* Swipeable camera strip — always visible above the tabs */}
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {cameras.length === 0 ? (
            <p className="px-2 py-3 text-xs text-ink/70">
              No cameras provisioned yet — add them in Live Watch setup.
            </p>
          ) : (
            cameras.map((cam) => (
              <button
                key={cam.id}
                type="button"
                disabled={isPending}
                onClick={() => handleSetProgram(cameraSourceKey(cam))}
                className={`w-32 shrink-0 ${sourceTileClass(
                  program === cameraSourceKey(cam),
                )}`}
              >
                <SourceTileBody
                  Icon={Camera}
                  label={cameraLabel(cam)}
                  onAir={program === cameraSourceKey(cam)}
                  status={cam.status}
                  stream={camStreams[cameraSourceKey(cam)] ?? null}
                  lost={slotStates[cameraSourceKey(cam)] === 'failed'}
                  overlay={watermark.overlay}
                />
              </button>
            ))
          )}
        </div>

        {/* Tab body — the ONE scrollable region. Everything else in the console is pinned, so an
            operator can always see PROGRAM and the tab bar no matter how long a panel gets. */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {mobileTab === 'moments' && (
            <MomentDirector
              moments={moments}
              activeMoment={activeMoment}
              onFire={handleFireMoment}
              disabled={isPending}
            />
          )}
          {mobileTab === 'cameras' && (
            <SourcesRail
              eventId={eventId}
              cameras={cameras}
              program={program}
              onPick={handleSetProgram}
              disabled={isPending}
              camStreams={camStreams}
              splitSource={splitSource}
              onToggleSplit={streamingOn ? handleToggleSplit : undefined}
              overlay={watermark.overlay}
            />
          )}
          {mobileTab === 'walls' && (
            <ScreensManager
              screens={screens}
              sources={screenSources}
              onRoute={handleSetScreen}
              disabled={isPending}
            />
          )}
        </div>

        {/* Bottom tabs */}
        <nav
          aria-label="Control sections"
          data-glass-row="control-room-tabs"
          className="sn-glass-row sticky bottom-[5.5rem] z-10 grid grid-cols-3 gap-1 rounded-full p-1"
        >
          {(
            [
              { key: 'moments', label: 'Moments', Icon: Wand2 },
              { key: 'cameras', label: 'Cameras', Icon: Camera },
              { key: 'walls', label: 'Walls', Icon: MonitorPlay },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setMobileTab(t.key)}
              className={`flex items-center justify-center gap-1.5 rounded-full px-2 py-2 text-xs font-medium ${
                mobileTab === t.key
                  ? 'bg-ink text-cream'
                  : 'text-ink/70 hover:bg-ink/5'
              }`}
            >
              <t.Icon aria-hidden className="h-4 w-4" strokeWidth={2} />
              {t.label}
            </button>
          ))}
        </nav>

        {/* Thumb-zone Go-live */}
        <div className="sticky bottom-3 z-10">
          <button
            type="button"
            onClick={handleToggleLive}
            disabled={isPending}
            className={`flex w-full items-center justify-center gap-2 rounded-full px-4 py-3.5 text-sm font-semibold shadow-md disabled:opacity-60 ${
              live
                ? 'bg-danger-600 text-cream'
                : 'bg-terracotta text-cream'
            }`}
          >
            <Radio aria-hidden className="h-4 w-4" strokeWidth={2.25} />
            {live ? 'End broadcast' : 'Go live'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Pieces                                                                     */
/* -------------------------------------------------------------------------- */

function labelForSource(source: string | null, cameras: PanoodCameraRow[]): string {
  if (!source) return 'Nothing on program yet';
  const cam = cameras.find((c) => cameraSourceKey(c) === source);
  if (cam) return cameraLabel(cam);
  const wall = WALL_SOURCES.find((w) => w.key === source);
  if (wall) return wall.label;
  return source;
}

function ProgramMonitor({
  label,
  live,
  stream,
  onPopout,
  overlay,
  overlayReason,
  signalLost,
  splitStream,
  splitRatio,
  onSplitRatioChange,
}: {
  label: string;
  live: boolean;
  stream?: MediaStream | null;
  /** Opens the chrome-less program window OBS captures. Omitted when streaming is off. */
  onPopout?: () => void;
  /** Draw the full-screen SETNAYAN paywall overlay over this monitor. */
  overlay?: boolean;
  /** The on-air camera dropped. Unmistakable, because the alternative is a frozen frame. */
  signalLost?: boolean;
  overlayReason?: import('@/lib/panood-watermark').WatermarkReason;
  /** Second source composited beside program. Null = single-source program. */
  splitStream?: MediaStream | null;
  splitRatio?: number;
  onSplitRatioChange?: (ratio: number) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (stream) {
      el.srcObject = stream;
      void el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [stream]);
  return (
    <section aria-label="Program monitor" className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-ink/70">
          Program
        </h2>
        <div className="flex items-center gap-2">
        {onPopout && (
          <button
            type="button"
            onClick={onPopout}
            title="Opens a clean window with no controls — add it to OBS as a Window Capture, then stream to your own YouTube or Facebook."
            className="inline-flex items-center gap-1.5 rounded-md bg-ink/5 px-2.5 py-1 text-[12px] font-medium text-ink/70 hover:bg-ink/10 hover:text-ink"
          >
            <ExternalLink aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
            Pop out for OBS
          </button>
        )}
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold uppercase tracking-[0.15em] ${
            live ? 'bg-danger-600 text-cream' : 'bg-ink/10 text-ink/70'
          }`}
        >
          <span
            aria-hidden
            className={`h-1.5 w-1.5 rounded-full ${
              live ? 'animate-pulse bg-cream' : 'bg-ink/40'
            }`}
          />
          {live ? 'On air' : 'Off air'}
        </span>
        </div>
      </div>
      <div
        // NOT `aspect-video`: that derives height from WIDTH, which on a wide column produced a
        // ~1000px monitor and pushed the whole console below the fold. Here the box takes the
        // height the flex column has left, and the video letterboxes inside it (object-contain).
        className={`relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl border-2 bg-ink/90 text-cream/80 ${
          live ? 'border-danger-500' : 'border-ink/15'
        }`}
      >
        {stream && splitStream ? (
          <SplitProgram
            primary={stream}
            secondary={splitStream}
            ratio={splitRatio ?? 0.5}
            onRatioChange={onSplitRatioChange}
          />
        ) : stream ? (
          <video
            ref={videoRef}
            playsInline
            autoPlay
            muted
            // contain, not cover — the box is no longer 16:9, and cropping the couple's frame
            // would make the operator misjudge their own shot.
            className="absolute inset-0 h-full w-full object-contain"
          />
        ) : (
          <>
            <div
              aria-hidden
              className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.12),transparent_70%)]"
            />
            <div className="relative text-center">
              <Tv aria-hidden className="mx-auto h-8 w-8 text-cream/60" strokeWidth={1.5} />
              <p className="mt-2 text-sm font-medium text-cream">{label}</p>
              <p className="mt-1 text-[12px] uppercase tracking-[0.2em] text-cream/55">
                preview — live video arrives with the streaming rollout
              </p>
            </div>
          </>
        )}
        {signalLost && (
          <div className="absolute inset-x-0 top-0 z-30 flex items-center justify-center gap-2 bg-danger-600 px-3 py-1.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-cream">
            <AlertTriangle aria-hidden className="h-3.5 w-3.5" strokeWidth={2.5} />
            Signal lost — pick another camera
          </div>
        )}
        {/* The paywall, over whichever branch rendered above — split, single or placeholder. */}
        {overlay && <SetnayanOverlay size="monitor" reason={overlayReason} />}
      </div>
      {overlay && overlayReason && (
        <p className="text-[12px] leading-relaxed text-ink/70">
          <span className="font-semibold uppercase tracking-[0.14em] text-ink/70">
            {WATERMARK_COPY[overlayReason].badge}
          </span>{' '}
          — {WATERMARK_COPY[overlayReason].detail}
        </p>
      )}
    </section>
  );
}

/**
 * Side-by-side program composite with a draggable divider (PR #5).
 *
 * Drawn with plain CSS widths over two <video> elements rather than a canvas:
 * a canvas composite would cost a per-frame draw loop on the operator's device
 * for a visual the browser already does for free, and the OBS pop-out mirrors
 * the same markup — so what the operator drags is literally what goes to air.
 *
 * The divider is keyboard-operable (arrows / Home / End) as well as draggable:
 * on the desktop board this is a real production control, not decoration.
 */
function SplitProgram({
  primary,
  secondary,
  ratio,
  onRatioChange,
}: {
  primary: MediaStream;
  secondary: MediaStream;
  ratio: number;
  onRatioChange?: (ratio: number) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const pct = clampSplitRatio(ratio) * 100;

  // Pointer events (not mouse) so a trackpad, a mouse and a touchscreen operator
  // all get the same drag. Capture keeps the drag alive outside the element.
  const moveTo = (clientX: number) => {
    const box = wrapRef.current?.getBoundingClientRect();
    if (!box || !onRatioChange) return;
    const next = splitRatioFromPointer(clientX, box);
    if (next !== null) onRatioChange(next);
  };

  const nudge = (delta: number) => onRatioChange?.(clampSplitRatio(ratio + delta));

  return (
    <div ref={wrapRef} className="absolute inset-0 flex">
      <div className="relative h-full overflow-hidden" style={{ width: `${pct}%` }}>
        <SplitPane stream={primary} />
      </div>
      <div
        role="separator"
        aria-label="Split position"
        aria-orientation="vertical"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={Math.round(SPLIT_RATIO_MIN * 100)}
        aria-valuemax={Math.round(SPLIT_RATIO_MAX * 100)}
        tabIndex={0}
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current) moveTo(e.clientX);
        }}
        onPointerUp={(e) => {
          draggingRef.current = false;
          e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') { e.preventDefault(); nudge(-SPLIT_RATIO_STEP); }
          else if (e.key === 'ArrowRight') { e.preventDefault(); nudge(SPLIT_RATIO_STEP); }
          else if (e.key === 'Home') { e.preventDefault(); onRatioChange?.(SPLIT_RATIO_MIN); }
          else if (e.key === 'End') { e.preventDefault(); onRatioChange?.(SPLIT_RATIO_MAX); }
        }}
        className="group relative z-10 h-full w-1.5 shrink-0 cursor-col-resize bg-cream/70 outline-none transition-colors hover:bg-cream focus-visible:bg-cream"
      >
        {/* Widened invisible hit area — 6px is precise but not grabbable under pressure. */}
        <span aria-hidden className="absolute inset-y-0 -left-2 -right-2" />
      </div>
      <div className="relative h-full flex-1 overflow-hidden">
        <SplitPane stream={secondary} />
      </div>
    </div>
  );
}

/** One pane of the split. object-cover — the panes are narrower than 16:9. */
function SplitPane({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    void el.play().catch(() => {});
    return () => {
      el.srcObject = null;
    };
  }, [stream]);
  return (
    <video
      ref={ref}
      playsInline
      autoPlay
      muted
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}

function sourceTileClass(onAir: boolean): string {
  return `overflow-hidden rounded-xl border-2 text-left transition-colors disabled:opacity-60 ${
    onAir
      ? 'border-danger-500 ring-2 ring-danger-500/30'
      : 'border-ink/10 hover:border-terracotta/50'
  }`;
}

function SourceTileBody({
  Icon,
  label,
  onAir,
  status,
  stream,
  overlay,
  lost,
}: {
  Icon: typeof Camera;
  label: string;
  onAir: boolean;
  status?: string;
  stream?: MediaStream | null;
  /** Thumbnails are a video surface too — an uncovered one is a hole in the paywall. */
  overlay?: boolean;
  /**
   * This camera's peer failed or its track ended. Distinct from "never connected": the operator
   * needs to tell a camera that DROPPED from one that was never claimed, because only the first
   * is something they can fix by nudging the person holding the phone.
   */
  lost?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (stream) {
      el.srcObject = stream;
      void el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [stream]);
  return (
    <>
      <div className="relative flex aspect-video items-center justify-center overflow-hidden bg-ink/85 text-cream/70">
        {stream ? (
          <video
            ref={videoRef}
            playsInline
            autoPlay
            muted
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <Icon aria-hidden className="h-5 w-5" strokeWidth={1.5} />
        )}
        {lost && (
          <span className="absolute inset-x-0 bottom-0 z-20 bg-danger-600/90 px-1.5 py-0.5 text-center text-[12px] font-bold uppercase tracking-[0.1em] text-cream">
            Dropped
          </span>
        )}
        {/* Thumbnails carry the paywall too — one uncovered video surface is the whole bypass. */}
        {overlay && stream && <SetnayanOverlay size="thumb" />}
        {onAir && (
          <span className="absolute left-1.5 top-1.5 rounded-full bg-danger-600 px-1.5 py-0.5 text-[12px] font-bold uppercase tracking-[0.1em] text-cream">
            On air
          </span>
        )}
        {status && (
          <span className="absolute right-1.5 top-1.5 rounded-full bg-ink/60 px-1.5 py-0.5 text-[12px] uppercase tracking-[0.1em] text-cream/80">
            {status}
          </span>
        )}
      </div>
      <p className="truncate px-2 py-1.5 text-xs font-medium text-ink">{label}</p>
    </>
  );
}

function SourcesRail({
  eventId,
  cameras,
  program,
  onPick,
  disabled,
  camStreams,
  splitSource,
  onToggleSplit,
  overlay,
}: {
  eventId: string;
  cameras: PanoodCameraRow[];
  program: string | null;
  onPick: (source: string) => void;
  disabled: boolean;
  camStreams: Record<string, MediaStream>;
  /** Camera currently composited beside program, if any. */
  splitSource?: string | null;
  /** Omitted when streaming is off — a split of two placeholders means nothing. */
  onToggleSplit?: (source: string) => void;
  /** Draw the SETNAYAN overlay on every camera thumbnail. */
  overlay?: boolean;
}) {
  return (
    <section
      aria-label="Sources"
      className="border-t border-ink/10 space-y-3 py-4"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-ink/70">
          Sources
        </h2>
        <div className="flex items-center gap-3">
          <span className="text-[12px] text-ink/70">
            {onToggleSplit ? 'Tap to put on air · “Split” to pair beside it' : 'Tap to put on air'}
          </span>
          {/* The moment an operator sees a camera they expected is missing, this is where they
              look — so the doorway belongs here, not only in the page header. */}
          <Link
            href={`/dashboard/${eventId}/studio/panood/cameras`}
            className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-terracotta hover:underline"
          >
            <Camera aria-hidden className="h-3 w-3" strokeWidth={2.5} />
            Connect a camera
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {cameras.map((cam) => {
          const key = cameraSourceKey(cam);
          const onAir = program === key;
          const isSplit = splitSource === key;
          // A camera already on air can't also be its own split partner.
          const canSplit = Boolean(onToggleSplit) && !onAir;
          return (
            <div key={cam.id} className="relative">
              <button
                type="button"
                disabled={disabled}
                onClick={() => onPick(key)}
                className={`w-full ${sourceTileClass(onAir)} ${
                  isSplit ? 'ring-2 ring-terracotta/60' : ''
                }`}
              >
                <SourceTileBody
                  Icon={Camera}
                  label={cameraLabel(cam)}
                  onAir={onAir}
                  status={cam.status}
                  stream={camStreams[key] ?? null}
                  overlay={overlay}
                />
              </button>
              {canSplit && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onToggleSplit?.(key)}
                  aria-pressed={isSplit}
                  title={
                    isSplit
                      ? 'Remove this camera from the split'
                      : 'Show this camera beside the program source'
                  }
                  className={`absolute right-1.5 top-1.5 rounded-md px-1.5 py-0.5 text-[12px] font-semibold uppercase tracking-[0.1em] transition-colors ${
                    isSplit
                      ? 'bg-terracotta text-cream'
                      : 'bg-ink/70 text-cream/90 hover:bg-ink'
                  }`}
                >
                  {isSplit ? 'Split ✓' : 'Split'}
                </button>
              )}
            </div>
          );
        })}

        {/* Walls as sources */}
        {WALL_SOURCES.map((wall) => {
          const onAir = program === wall.key;
          return (
            <button
              key={wall.key}
              type="button"
              disabled={disabled}
              onClick={() => onPick(wall.key)}
              className={sourceTileClass(onAir)}
            >
              <SourceTileBody Icon={wall.Icon} label={wall.label} onAir={onAir} />
            </button>
          );
        })}
      </div>

      {cameras.length === 0 && (
        <p className="text-xs text-ink/70">
          No cameras provisioned yet. Add camera operators in Live Watch setup — they’ll
          appear here as live sources.
        </p>
      )}

    </section>
  );
}

function MomentDirector({
  moments,
  activeMoment,
  onFire,
  disabled,
}: {
  moments: PanoodMomentRow[];
  activeMoment: number | null;
  onFire: (moment: PanoodMomentRow) => void;
  disabled: boolean;
}) {
  return (
    <section
      aria-label="Moment director"
      className="space-y-3 rounded-2xl border border-terracotta/25 bg-terracotta/5 p-4"
    >
      <div className="flex items-center gap-2">
        <Wand2 aria-hidden className="h-4 w-4 text-terracotta" strokeWidth={1.75} />
        <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-terracotta-700">
          Moment director
        </h2>
      </div>
      <p className="text-xs text-ink/70">
        One tap recomposes the whole shot — the easiest way to run the show.
      </p>

      {moments.length === 0 ? (
        <p className="text-xs text-ink/70">
          Your moment rail is being set up — refresh in a moment.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {moments.map((m) => {
            const active = activeMoment === m.id;
            return (
              <button
                key={m.id}
                type="button"
                disabled={disabled}
                onClick={() => onFire(m)}
                className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 px-2 py-4 text-center transition-colors disabled:opacity-60 ${
                  active
                    ? 'border-terracotta bg-terracotta text-cream'
                    : 'border-ink/10 bg-cream text-ink hover:border-terracotta/50'
                }`}
              >
                <Star
                  aria-hidden
                  className={`h-5 w-5 ${active ? 'text-cream' : 'text-terracotta'}`}
                  strokeWidth={1.75}
                />
                <span className="text-xs font-semibold leading-tight">{m.label}</span>
                {active && (
                  <span className="text-[12px] uppercase tracking-[0.12em] text-cream/80">
                    Live
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

function GoLivePanel({
  live,
  onToggle,
  disabled,
}: {
  live: boolean;
  onToggle: () => void;
  disabled: boolean;
}) {
  return (
    <section
      aria-label="Broadcast controls"
      className="border-t border-ink/10 space-y-3 py-4"
    >
      <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-ink/70">
        Broadcast
      </h2>
      <button
        type="button"
        onClick={onToggle}
        disabled={disabled}
        className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-semibold disabled:opacity-60 ${
          live ? 'bg-danger-600 text-cream' : 'bg-terracotta text-cream'
        }`}
      >
        <Radio aria-hidden className="h-4 w-4" strokeWidth={2.25} />
        {live ? 'End broadcast' : 'Go live'}
      </button>
    </section>
  );
}

function ScreensManager({
  screens,
  sources,
  onRoute,
  disabled,
}: {
  screens: PanoodScreenRow[];
  sources: Record<number, string>;
  onRoute: (screen: PanoodScreenRow, source: string) => void;
  disabled: boolean;
}) {
  return (
    <section
      aria-label="Venue screens"
      className="border-t border-ink/10 space-y-3 py-4"
    >
      <div className="flex items-center gap-2">
        <MonitorPlay aria-hidden className="h-4 w-4 text-terracotta" strokeWidth={1.75} />
        <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-ink/70">
          Venue screens
        </h2>
      </div>

      {screens.length === 0 ? (
        <InfoTip labelAs="p" label="No venue screens registered yet." labelClassName="text-xs text-ink/70" align="start">
          Register displays in Live Watch setup to route
          photos, a mirror of the broadcast, or your live background to each one.
        </InfoTip>
      ) : (
        <ul className="space-y-3">
          {screens.map((screen) => {
            const current = sources[screen.id] ?? screen.current_source;
            return (
              <li
                key={screen.id}
                className="border-t border-ink/10 py-3"
              >
                <div className="mb-2 flex items-center gap-2">
                  <Video aria-hidden className="h-3.5 w-3.5 text-ink/70" strokeWidth={2} />
                  <span className="text-sm font-medium text-ink">
                    {screen.name?.trim() || `Screen ${screen.screen_index}`}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SCREEN_MODES.map((mode) => {
                    const on = current === mode.key;
                    return (
                      <button
                        key={mode.key}
                        type="button"
                        disabled={disabled}
                        onClick={() => onRoute(screen, mode.key)}
                        className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
                          on
                            ? 'bg-ink text-cream'
                            : 'bg-ink/5 text-ink/70 hover:bg-ink/10'
                        }`}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
