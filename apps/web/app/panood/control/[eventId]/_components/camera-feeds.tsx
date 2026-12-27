'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { RunnerRole, SendsBy } from '@/lib/panood-one-runner';
import { useLastKnown } from '@/lib/use-last-known';
import { watchPanoodCameras, type PeerConnectionState } from '@/lib/panood-webrtc';
import { getPanoodIceServers } from '@/app/panood/actions';

/**
 * apps/web/.../live-studio-control/setup/_components/camera-feeds.tsx
 *
 * ⭐ WAVE 4 — the unified controller's VIDEO RECEIVER.
 *
 * ── WHY THIS EXISTS ────────────────────────────────────────────────────────
 * `lib/panood-webrtc.ts` has had a working viewer half (`watchPanoodCameras`)
 * since the Live Studio transport shipped, but its ONLY caller was the LEGACY
 * control room (`/studio/panood/broadcast`). The unified Wave 1–3 controller is a
 * pure server component, so a phone that joined a Live Studio channel published
 * into a room with nobody in it: the host could cut CH 4 onto Channel 1 and see a
 * placeholder, forever.
 *
 * This is the missing listener, and it is the SAME transport — no parallel
 * pipeline, no second protocol, no new signaling topic.
 *
 * ── ONE VIEWER, SHARED ─────────────────────────────────────────────────────
 * The transport is ONE PUBLISHER → ONE VIEWER PER SLOT: whoever answers a phone's
 * offer owns that stream. Two components each calling `watchPanoodCameras` would
 * therefore fight — the second answer replaces the first peer and the first
 * component's picture goes black. So the viewer is opened EXACTLY ONCE here and
 * shared through context; `ChannelVideo` subscribes, it never connects.
 *
 * The same constraint is why the OBS program pop-out reaches through
 * `window.opener` instead of connecting itself (lib/panood-program-bridge.ts).
 *
 * COROLLARY for two open control rooms (or two tabs): one of them runs the show and
 * has the cameras, the others stand by and say so (`lib/panood-one-runner.ts`,
 * `run-here.tsx`).
 *
 * ── NOTHING IS FAKED ───────────────────────────────────────────────────────
 * When `streamingEnabled` is false (the prod default —
 * NEXT_PUBLIC_PANOOD_STREAMING_ENABLED, the couple's-unrepeatable-day gate) no
 * peer connection is opened at all and every slot reports `null`. `ChannelVideo`
 * then renders nothing and the honest server-rendered placeholder underneath shows
 * through. There is no dummy frame, no test pattern, and no state that claims a
 * camera is connected when it isn't.
 *
 * ── NOT A PUBLISH PATH ─────────────────────────────────────────────────────
 * This is the HOST'S monitor. Guests never reach it: the signaling topic is a
 * PRIVATE Realtime channel whose RLS predicate (`panood_rtc_can_access`, migration
 * 20270829134804) admits only a control-room member or a claimed camera operator.
 * Nothing here writes `events.live_studio_roam_manifest`, which is the one column
 * that makes video guest-visible and where the ₱3,000 publication paywall sits
 * (lib/live-studio-publish.ts). Watching your own cameras is rehearsal, and
 * rehearsal is free (§ 4d).
 */

export type CameraFeed = {
  /** The live MediaStream, or null when this camera isn't delivering one. */
  stream: MediaStream | null;
  /** The peer's real connection state, or null when streaming is off entirely. */
  state: PeerConnectionState | null;
  /** This screen had the camera, its connection is gone, and it is being asked back. */
  comingBack?: boolean;
};

const EMPTY_FEED: CameraFeed = { stream: null, state: null };

/** What a tile says while its camera is asked back. */
export const CAMERA_COMING_BACK = 'This camera lost its connection. It is coming back.';
/** The same on a small tile, between its channel number and its name. */
export const CAMERA_COMING_BACK_SMALL = 'Lost connection. Coming back.';

type FeedMap = Record<string, CameraFeed>;

const CameraFeedsContext = createContext<FeedMap>({});

/** Which of several open control rooms has the cameras (lib/panood-one-runner.ts). Without cameras at all: this one. */
type Runner = {
  role: RunnerRole;
  runHere: () => void;
  /** Standing by: how the screen that runs the show sends it to the viewers. */
  otherSends: SendsBy;
  /** How this one does, or would if it ran the show. */
  mySends: SendsBy;
  /** The desktop app's encoder and the program window say when they start and stop. */
  saySends: (by: 'app' | 'window', yes: boolean) => void;
};
const RunnerContext = createContext<Runner>({ role: 'runs', runHere: () => {}, otherSends: null, mySends: null, saySends: () => {} });

export function useRunner() {
  return useContext(RunnerContext);
}

/**
 * Subscribe to one camera slot (`cam{index}` — see `cameraSlotForIndex`).
 *
 * Returns the empty feed outside a provider rather than throwing: the controller
 * renders every tile through the same component, and a missing provider must
 * degrade to "no picture", never to a crashed operating surface mid-show.
 */
export function useCameraFeed(slot: string | null): CameraFeed {
  const feeds = useContext(CameraFeedsContext);
  if (!slot) return EMPTY_FEED;
  return feeds[slot] ?? EMPTY_FEED;
}

/** Every camera this screen has, for the one place that needs them all: the show's sound. */
export function useCameraFeeds(): Readonly<Record<string, CameraFeed>> {
  return useContext(CameraFeedsContext);
}

export function CameraFeedsProvider({
  eventId,
  streamingEnabled,
  slots: slotsNow,
  slotsUnread,
  children,
}: {
  eventId: string;
  /** The cameras the event has now. One that was taken off the list is not asked back. */
  slots: readonly string[];
  /** The list could not be read this time: the last one stands. */
  slotsUnread: boolean;
  /**
   * NEXT_PUBLIC_PANOOD_STREAMING_ENABLED, resolved server-side and handed down —
   * the same flag the joining phone reads, so the two halves of the transport can
   * never disagree about whether media is flowing.
   */
  streamingEnabled: boolean;
  children: React.ReactNode;
}) {
  const slots = useLastKnown(slotsNow, slotsUnread);
  const [feeds, setFeeds] = useState<FeedMap>({});
  const [role, setRole] = useState<RunnerRole>(streamingEnabled ? 'asking' : 'runs');

  const [otherSends, setOtherSends] = useState<SendsBy>(null);
  const [mySends, setMySends] = useState<SendsBy>(null);
  const sending = useRef({ app: false, window: false });
  const sendsNow = (): SendsBy => (sending.current.app ? 'app' : sending.current.window ? 'window' : null);
  const saySends = useCallback((by: 'app' | 'window', yes: boolean) => {
    if (sending.current[by] === yes) return;
    sending.current[by] = yes;
    setMySends(sendsNow());
    viewerRef.current?.sendsChanged();
  }, []);

  /**
   * Forget a camera's picture.
   *
   * Two independent signals demand this, and the legacy control room learned both
   * the hard way: a peer can fail, AND a phone can end/mute its track while the
   * RTCPeerConnection still reports 'connected' (app backgrounded, camera released,
   * operator navigated away). Without dropping the stream the tile keeps its last
   * decoded frame — a still photograph presented as a live camera.
   */
  const dropSlot = useCallback((slot: string, quiet = false) => {
    setFeeds((prev) => {
      const current = prev[slot];
      if (quiet && current?.stream) return { ...prev, [slot]: { stream: null, state: 'failed', comingBack: true } };
      if (current && current.stream === null && current.state === 'failed') return prev;
      return { ...prev, [slot]: { ...current, stream: null, state: 'failed' } };
    });
  }, []);

  const dropRef = useRef(dropSlot);
  dropRef.current = dropSlot;

  const viewerRef = useRef<ReturnType<typeof watchPanoodCameras> | null>(null);
  const slotsKey = slots.join(',');
  const slotsRef = useRef(slots);
  slotsRef.current = slots;
  useEffect(() => {
    viewerRef.current?.listCameras(slotsRef.current);
  }, [slotsKey]);

  useEffect(() => {
    setRole(streamingEnabled ? 'asking' : 'runs');
    if (!streamingEnabled) return;
    let viewer: ReturnType<typeof watchPanoodCameras> | null = null;
    let cancelled = false;
    const latest = new Map<string, MediaStream>(); // each camera's newest stream

    // ICE first, so this viewer and the operator phones meet on the SAME relay.
    // A phone on mobile data behind CGNAT cannot be reached by STUN alone, and
    // that is the normal case at a venue — falls back to STUN-only on error, which
    // still connects on most networks.
    void getPanoodIceServers(eventId)
      .catch(() => ({ iceServers: undefined as RTCIceServer[] | undefined }))
      .then(({ iceServers }) => {
        if (cancelled) return;
        viewer = watchPanoodCameras({
          eventId,
          iceServers,
          onTrack: (slot, stream) => {
            setFeeds((prev) =>
              prev[slot]?.stream === stream
                ? prev
                : { ...prev, [slot]: { ...prev[slot], stream, state: 'connected' } },
            );
            latest.set(slot, stream);
            for (const track of stream.getTracks()) {
              track.onended = () => dropRef.current(slot);
              track.onmute = () => dropRef.current(slot, true);
              // Quiet, then sending again on the same connection: the picture goes back where it was.
              track.onunmute = () =>
                setFeeds((prev) =>
                  prev[slot]?.stream || latest.get(slot) !== stream
                    ? prev
                    : { ...prev, [slot]: { stream, state: 'connected', comingBack: false } },
                );
            }
          },
          onComingBack: (slot, comingBack) =>
            setFeeds((prev) =>
              Boolean(prev[slot]?.comingBack) === comingBack
                ? prev
                : { ...prev, [slot]: { ...(prev[slot] ?? EMPTY_FEED), comingBack } },
            ),
          sends: sendsNow,
          onOther: setOtherSends,
          onRole: (next) => {
            setRole(next);
            if (next !== 'stands-by') return;
            latest.clear();
            setFeeds({}); // the pictures are on the other screen now
          },
          onSignalRefused: (status) => {
            // The control room can reach no camera at all. Logged rather than
            // rendered here: each tile already shows its honest placeholder, and a
            // second banner over a rehearsal screen would be noise.
            console.error(`[panood/control] signalling channel refused (${status})`);
          },
          onSlotState: (slot, state) => {
            if (state === 'failed') {
              dropRef.current(slot);
              return;
            }
            setFeeds((prev) =>
              prev[slot]?.state === state
                ? prev
                : { ...prev, [slot]: { ...prev[slot], stream: prev[slot]?.stream ?? null, state } },
            );
          },
        });
        viewer.listCameras(slotsRef.current);
        viewerRef.current = viewer;
      });

    return () => {
      cancelled = true;
      viewerRef.current = null;
      viewer?.close();
    };
  }, [eventId, streamingEnabled]);

  const value = useMemo(() => feeds, [feeds]);

  const runner = useMemo(
    () => ({ role, runHere: () => viewerRef.current?.runHere(), otherSends, mySends, saySends }),
    [role, otherSends, mySends, saySends],
  );

  return (
    <RunnerContext.Provider value={runner}>
      <CameraFeedsContext.Provider value={value}>{children}</CameraFeedsContext.Provider>
    </RunnerContext.Provider>
  );
}

/**
 * A channel's live picture — nothing more.
 *
 * Renders ONLY when there is a real MediaStream, or when a camera this screen had is being asked back (then it says
 * so). Neither → renders nothing, so
 * the server-rendered honest placeholder underneath ("Waiting for a camera" and
 * friends) is what the host sees. That ordering is the whole design: the truthful
 * state is the default and the video is what covers it, never the reverse.
 *
 * `muted` is mandatory, not a preference. A monitor grid with eight cameras would
 * otherwise mix eight copies of the room's audio into howling feedback with the PA
 * — and autoplay is blocked for unmuted media anyway. Audio rides the transport
 * for the broadcast's benefit; this surface is a picture monitor.
 */
export function ChannelVideo({ slot, className, small = false }: { slot: string | null; className?: string; small?: boolean }) {
  const { stream, comingBack } = useCameraFeed(slot);
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== stream) el.srcObject = stream;
    if (stream) void el.play().catch(() => {});
  }, [stream]);

  return (
    <>
      {stream ? (
        <video
          ref={ref}
          playsInline
          muted
          autoPlay
          className={className ?? 'absolute inset-0 h-full w-full object-cover'}
        />
      ) : null}
      {/* Its last picture would look live: covered, and said, until the camera is back. */}
      {comingBack ? (
        <span
          role="status"
          data-camera-coming-back
          className={`absolute inset-0 flex items-center justify-center bg-ink text-center font-medium text-cream ${
            small ? 'px-6 pb-8 pt-6 text-sn-xs leading-tight' : 'px-3 text-xs leading-snug'
          }`}
        >
          {small ? CAMERA_COMING_BACK_SMALL : CAMERA_COMING_BACK}
        </span>
      ) : null}
    </>
  );
}

/** What the list last knew of a camera ("Camera connected"), silent while this screen says it is gone. */
export function ChannelReady({ slot, children }: { slot: string | null; children: React.ReactNode }) {
  return useCameraFeed(slot).comingBack ? null : <>{children}</>;
}
