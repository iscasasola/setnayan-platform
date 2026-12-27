'use client';

import { useEffect, useRef, useState } from 'react';
import { isTauri, tauri } from '@/lib/desktop-oauth';
import { useLastKnown } from '@/lib/use-last-known';
import { createProgramCanvas, type ProgramCanvas } from '@/lib/encoder/program-canvas';
import { PROGRAM_FPS } from '@/lib/encoder/audio-clock';
import { createAudioMixer, type AudioMixer } from '@/lib/encoder/audio-mixer';
import { createEncoderSession, otherShowRuns, sessionStillRuns, type EncoderSession } from '@/lib/encoder/encoder-session';
import { forgetShow, rememberShow, resumeShowAt, showGoesOn } from '@/lib/encoder/show-memory';
import { guardGoLive } from '@/lib/encoder/go-live-guard';
import { programSourceAllowed, type ProgramAirDecision } from '@/lib/live-studio-publish-pure';
import type { ResolvedOverlays } from '@/lib/live-studio-overlays';
import type { RunnerRole, SendsBy } from '@/lib/panood-one-runner';
import type { EncoderHealthInput, EncoderRtmpState } from '@/lib/live-studio-ingest-health';

/** Must match `HEALTH_EVENT` in `src-tauri/src/encoder_ipc.rs`. */
const HEALTH_EVENT = 'encoder://health';
import { publishEncoderHealth } from '@/lib/encoder/encoder-health-bus';
import { readStreamKeyHandoffs, subscribeStreamKeyHeld } from '@/lib/encoder/encoder-key-bus';
import { retryDelayMs, shouldAttemptStart } from '@/lib/encoder/encoder-start-attempt';
import { useCameraFeeds, useRunner } from './camera-feeds';

/**
 * S18 · THE CALL SITE. This is the component whose absence was the finding.
 *
 * ── WHAT IT CLOSES ──────────────────────────────────────────────────────────
 * `createProgramCanvas`, `createAudioMixer`, the WebCodecs encoders, the IPC
 * contract and the Rust RTMP sender were all built, tested and merged across
 * fourteen sessions — and every one of `lib/encoder/*` had ZERO non-test
 * importers. The plan of record said "the pipeline is complete end to end."
 * Every stage was; the pipeline was not, because nothing constructed any of
 * them. This mounts the canvas, opens the session, and joins the two.
 *
 * ── WHY IT LIVES ON THE CONTROLLER AND NOT THE POP-OUT ──────────────────────
 * `program-canvas.ts`'s own docblock: "the canvas runs beside the controller,
 * not in a pop-out". The controller is the window that installs the program
 * bridge (`ProgramBridgeHost`, mounted directly above this) and therefore the
 * window that holds the live `MediaStream`s. A canvas in the pop-out would be
 * reading a bridge across `window.opener` for no reason.
 *
 * ── WHY IT RENDERS NOTHING ──────────────────────────────────────────────────
 * Same shape as `ProgramBridgeHost` and `ChannelFreshness` beside it: this is a
 * behaviour, not a surface. The health it produces goes to the strip that
 * already exists (`IngestHealthStrip`) rather than growing a second status
 * display that could disagree with the first — rule 24.
 *
 * ── THE GATES, AND WHY EACH ONE ─────────────────────────────────────────────
 * · `isTauri()` — the same JS ships to plain browsers, where none of these
 *   commands exist. S5.md § "Gate everything web-side on `window.__TAURI__`".
 * · `isLive` — encoding into a broadcast that does not exist burns the
 *   couple's laptop battery to send bytes nowhere.
 * · `streamingEnabled` — the existing flag the rest of the controller obeys.
 * · this screen runs the show — a control room that stands by has no camera, and
 *   would send an empty picture beside the one that has them.
 * · `air` — passed straight through to the canvas, never re-derived here. The
 *   paywall decision is the server's, exactly as `ProgramBridgeHost` documents
 *   at length; this component must not become a second place that decides it.
 */
/**
 * May this screen's encoder run? It starts only where the show is run. Once it runs, it goes on while another screen has
 * the pictures and can't send: the line to YouTube stays open on the "no picture" card, in silence, and picture and
 * sound come back with the cameras, without a restart and without a press. Only another screen that sends stops it, and
 * not within the first second: two screens may need a moment to settle. A page loaded again while it was sending goes on
 * the same way: the app still holds its line open.
 */
function useKeepsSending(eventId: string, role: RunnerRole, otherSends: SendsBy): boolean {
  const [may, setMay] = useState(() => role === 'runs' || resumeShowAt(eventId) !== null);
  useEffect(() => {
    if (role === 'runs') setMay(true);
    if (role !== 'stands-by' || !otherSends) return;
    const stop = setTimeout(() => setMay(false), 1_000);
    return () => clearTimeout(stop);
  }, [role, otherSends]);
  return may;
}

export function DesktopEncoderHost({
  eventId,
  air: airNow,
  airUnread,
  overlaysUnread,
  isLive,
  airUnknown,
  streamingEnabled,
  overlays: overlaysNow,
}: {
  eventId: string;
  air: ProgramAirDecision;
  /** One of its reads did not answer this time: the last known one stands. */
  airUnread: boolean;
  overlaysUnread: boolean;
  isLive: boolean;
  /** The page could not find out whether the event is on air: that is no reason to stop, and none to start. */
  airUnknown: boolean;
  streamingEnabled: boolean;
  overlays: {
    resolved: ResolvedOverlays | null;
    qrSrc: string | null;
    lowerThirdFallback: string;
  } | null;
}) {
  const air = useLastKnown(airNow, airUnread);
  const overlays = useLastKnown(overlaysNow, overlaysUnread);
  const canvasRef = useRef<ProgramCanvas | null>(null);
  const sessionRef = useRef<EncoderSession | null>(null);
  const [, setTick] = useState(0);

  // The show's sound: every camera the screen has, and only the one on air is heard. The same question the picture
  // answers (`ProgramBridgeHost`), so a camera that may not be shown is not heard either.
  const feeds = useCameraFeeds();
  const heard = programSourceAllowed(air, air.airSlot) ? air.airSlot : null;
  const soundNow = useRef({ feeds, heard });
  soundNow.current = { feeds, heard };
  const mixerRef = useRef<AudioMixer | null>(null);
  const soundIn = useRef(new Set<string>());
  const bringSound = () => {
    const mixer = mixerRef.current;
    if (!mixer) return;
    const now = soundNow.current;
    for (const slot of new Set([...soundIn.current, ...Object.keys(now.feeds)])) {
      const stream = now.feeds[slot]?.stream ?? null;
      mixer.setCamera(slot, stream);
      if (stream) soundIn.current.add(slot);
      else soundIn.current.delete(slot);
    }
    if (mixer.stats().onAir !== now.heard) mixer.cut(now.heard);
  };
  const bringSoundRef = useRef(bringSound);
  bringSoundRef.current = bringSound;
  useEffect(() => bringSoundRef.current(), [feeds, heard]);

  // The canvas is not built again for a change (that would restart the encoder in the middle of the show): it is told.
  // Every render, because these come fresh from the server each time; the same values send nothing.
  useEffect(() => canvasRef.current?.update({ air, overlays }));

  const wasLive = useRef<boolean | null>(null);
  if (!airUnknown) wasLive.current = isLive;
  const live = airUnknown ? showGoesOn(wasLive.current, resumeShowAt(eventId) !== null) : isLive;

  const { role, otherSends, saySends } = useRunner();
  const mayEncode = useKeepsSending(eventId, role, otherSends);
  const roleNow = useRef(role);
  roleNow.current = role;
  const canEncode = live && streamingEnabled && isTauri();
  const shouldRun = canEncode && mayEncode;

  // Before this page has asked who runs the show: a reload of a page that was sending is one that sends.
  useEffect(() => {
    if (!canEncode || resumeShowAt(eventId) === null) return;
    saySends('app', true);
  }, [canEncode, eventId, saySends]);

  // Taken off air while this page was being loaded: nothing here ever started, so nothing would stop what the app still
  // holds open. The line to YouTube would stay open, and the app would count as in the middle of a show.
  useEffect(() => {
    if (live || resumeShowAt(eventId) === null) return;
    forgetShow();
    const shell = isTauri() ? tauri() : null;
    for (const command of ['encoder_stop', 'stop_keep_awake']) void shell?.core.invoke(command, {}).catch(() => {});
  }, [live, eventId]);

  useEffect(() => {
    if (!shouldRun) return;
    let cancelled = false;

    // The worker's own drop counters, folded into the health reading the strip
    // renders. Rust reports the socket; the page reports what never reached it.
    let droppedFrames = 0;
    let rtmp: EncoderRtmpState = 'idle';
    let reconnectingForMs = 0;
    let recording = false;
    // Set once by the go-live probe, then carried for the life of the session.
    let transportEnvelope: string | null = null;
    let guardSentence = '';
    const askedAt = Date.now();
    let cannot: EncoderHealthInput['cannot'] = null;
    let soundAskedAt: number | null = null;
    let noKey = false;
    /** Left out, late and refused so far, second by second, for the last ten. */
    const slowness: { leftOut: number; late: number; refused: number }[] = [];
    const inTenSeconds = (key: 'leftOut' | 'late' | 'refused') =>
      Math.min(300, (slowness.at(-1)?.[key] ?? 0) - (slowness[0]?.[key] ?? 0));

    const mixer = createAudioMixer();
    mixerRef.current = mixer;
    soundIn.current = new Set();
    function soundSaid(): EncoderHealthInput['sound'] {
      const sound = mixer.stats();
      if (sound.contextState !== 'running') {
        // A moment to start by itself before anybody is asked to press.
        return soundAskedAt !== null && Date.now() - soundAskedAt > 3_000 ? 'blocked' : undefined;
      }
      return sound.onAir !== null && !sound.onAirHasSound ? 'none' : 'on';
    }
    const wakeSound = () => void mixer.resume();

    function emitHealth(): void {
      const acceptedAt = sessionRef.current?.pictureAcceptedAt() ?? null;
      const input: EncoderHealthInput = {
        rtmp,
        reconnectingForMs,
        droppedFrames,
        // 0 until S9's ladder is driven from real occupancy readings — stated
        // rather than guessed. A fabricated rung would make the strip claim a
        // quality decision nothing actually made.
        bitrateRung: 0,
        recording,
        accepted: acceptedAt !== null,
        silentForMs: Date.now() - (acceptedAt ?? askedAt),
        cannot,
        sound: soundSaid(),
        leftOut: inTenSeconds('leftOut'),
        late: inTenSeconds('late'),
        refused: inTenSeconds('refused'),
        noKey,
        standsBy: roleNow.current === 'stands-by',
      };
      publishEncoderHealth(eventId, input, { transportEnvelope, guardSentence });
      if (!cancelled) setTick((n) => n + 1);
    }

    const shell = tauri();
    if (!shell) return;

    const invoke = (command: string, args: Record<string, unknown>) => shell.core.invoke(command, args);
    const session = createEncoderSession({
      invoke,
      onLost: () => {
        // The app ended the session by itself: the line was given up, or a session before this one ended late and took
        // this one with it. The show goes on, so it is started again.
        started = false;
        rtmp = 'connecting';
        tryAgain();
      },
      mintToken: async (id) => {
        const res = await fetch('/api/live-studio/encoder/token', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ eventId: id }),
        });
        if (!res.ok) throw new Error(`token_${res.status}`);
        const body = (await res.json()) as { token?: string };
        if (!body.token) throw new Error('token_missing');
        return body.token;
      },
    });
    sessionRef.current = session;

    const canvas = createProgramCanvas({ air, overlays });
    canvasRef.current = canvas;

    const offConfig = canvas.onConfig((config) => session.acceptConfig(config));
    const offMedia = canvas.onMedia((media) => session.acceptMedia(media));
    const offStats = canvas.onFrameCount((stats) => {
      droppedFrames = stats.videoRingDrops + stats.audioRingDrops + stats.videoSkipped;
      slowness.push({
        // Time the sound lost is time without a new picture, too.
        leftOut: stats.videoSkipped + Math.round((stats.lostMs * PROGRAM_FPS) / 1_000),
        late: stats.videoLate,
        refused: session.picturesRefused(),
      });
      if (slowness.length > 11) slowness.shift();
      emitHealth();
    });
    const offSupport = canvas.onSupport((support) => {
      cannot = support.picture === null ? 'picture' : support.sound ? null : 'sound';
      emitHealth();
    });

    // Every reading above comes from something that happened. A second is counted here as well, because an encoder that
    // sends nothing makes nothing happen, and that is the state the strip has to say (`NOTHING_SENT_AFTER_MS`).
    const everySecond = setInterval(() => {
      emitHealth();
      const sentTo = session.sentTo();
      if (session.isSending() && sentTo !== null) rememberShow(eventId, sentTo);
      if (session.isSending() && Date.now() - (session.pictureAcceptedAt() ?? 0) < 2_000) attempts = 0;
    }, 1_000);

    // Rust emits here for the life of the broadcast. An event rather than an
    // `ipc::Channel` because the web app has no `@tauri-apps/api` dependency —
    // it reaches Rust through the same `window.__TAURI__` accessor the OAuth
    // flow uses. `core:event:default` is already granted.
    let unlisten: (() => void) | null = null;
    void shell.event
      .listen(HEALTH_EVENT, (e) => {
        const update = e.payload as {
          rtmp: EncoderRtmpState;
          reconnectingForMs: number;
          recording: boolean;
        } | null;
        if (!update) return;
        rtmp = update.rtmp;
        reconnectingForMs = update.reconnectingForMs;
        recording = update.recording;
        emitHealth();
      })
      .then((off) => {
        if (cancelled) off();
        else unlisten = off;
      });

    // START ORDER MATTERS: probe, then start, then encode.
    //
    // THE PROBE COMES FIRST because it is the one check that can still be acted
    // on. `encoder_probe` ships in every build for exactly this call (its Rust
    // docblock says so, and distinguishes itself from the debug-only S0 spike
    // harness on that basis). If the transport cannot carry a chunk at all,
    // saying so here costs a second; discovering it after the couple has been
    // told they are live costs the ceremony.
    //
    // The canvas is started only after `encoder_start` resolves. Encoding
    // before Rust holds the socket would fill the pre-config buffer with frames
    // nobody asked for yet, and — worse — would report a "no_stream_key"
    // refusal AFTER the couple was told they were live.
    //
    // ── DSK-1: WHY START IS A FUNCTION AND NOT A ONE-SHOT ───────────────────
    // On the own-channel route this effect runs BEFORE the couple has anywhere
    // to paste a key: `isLive` is true the moment the event goes on air, and the
    // key box only appears then. So the first `session.start` throws
    // `no_stream_key`, and because this effect is keyed on `[shouldRun, eventId]`
    // — neither of which changes when a key arrives — nothing ever tried again.
    // The couple pasted a key, was told "Saved to your desktop encoder", and the
    // encoder stayed dead until a page reload.
    //
    // So: the probe still happens ONCE (it measures the transport, which a key
    // does not change, and it is a network round trip), and the publish attempt
    // is re-runnable. `announceStreamKeyHeld` — fired by the paste panel only
    // after Rust confirms it holds the key — is what re-runs it.
    let started = false;
    let starting = false;
    let probeVerdictAllowed: boolean | null = null;
    let encoding = false;
    let attempts = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    function tryAgain(): void {
      if (cancelled || retryTimer !== null) return;
      retryTimer = setTimeout(() => {
        retryTimer = null;
        void attemptStart();
      }, retryDelayMs(attempts));
      attempts += 1;
    }
    // The laptop must not go to sleep during the show. Let go on every way out, or it would stay awake all night.
    const letSleep = () => void invoke('stop_keep_awake', {}).catch(() => {});

    // An arrow const, not a `function` declaration: a declaration is hoisted
    // above the `if (!shell) return` guard, so TypeScript will not carry that
    // narrowing into it and `shell` reads as possibly-null inside. The IIFE this
    // replaced was an arrow expression for the same reason.
    const attemptStart = async (): Promise<void> => {
      // The three-way guard lives in a pure module so it is actually tested —
      // see encoder-start-attempt.ts for what each field prevents. `starting` is
      // the one a boolean-per-attempt cannot express: two concurrent starts
      // while `started` is still false.
      if (!shouldAttemptStart({ cancelled, started, starting })) return;
      starting = true;
      try {
        if (probeVerdictAllowed === null) {
          const verdict = await guardGoLive((command, args) =>
            shell.core.invoke(command, args) as Promise<string>,
          );
          if (cancelled) return;

          // Provenance for the strip, whatever the verdict: which envelope
          // carried the probe is an annotation, never a state (rule 24, and
          // `decideIngestHealth` refuses to let it change one).
          transportEnvelope = verdict.envelope;
          guardSentence = verdict.sentence;
          probeVerdictAllowed = verdict.allowed;
        }

        if (!probeVerdictAllowed) {
          // REFUSED — and the ONLY reason that can happen is
          // `transport_unusable`. Never because the envelope was not `raw`:
          // Raw never arrives on WebKit at all, so that rule would refuse every
          // macOS user. See go-live-guard.ts's docblock.
          //
          // A key cannot fix a broken transport, so this verdict is kept and a
          // later paste does not re-probe into the same refusal.
          rtmp = 'idle';
          emitHealth();
          return;
        }

        // The app has one line. While it holds another event's show, this one waits: `OtherShowNotice` says it.
        if (!encoding && (await otherShowRuns(eventId, invoke)) !== null) {
          rtmp = 'idle';
          tryAgain();
          emitHealth();
          return;
        }

        // After a reload of this page the app may still be sending this very show: go on in it. Starting another over it
        // would cut the line, and the old one's end would take the new one with it.
        const goesOn = encoding ? null : resumeShowAt(eventId);
        if (goesOn !== null) session.continueAt(goesOn);
        if (goesOn !== null && (await sessionStillRuns(invoke))) {
          session.adopt();
          rtmp = 'publishing';
        } else {
          await session.start(eventId);
        }
        if (cancelled) return;
        started = true;
        noKey = false;
        saySends('app', true);
        void invoke('start_keep_awake', {}).catch(() => {});
        window.addEventListener('pagehide', letSleep);
        if (encoding) {
          emitHealth();
          return;
        }
        encoding = true;
        canvas.start();
        // The sound goes from the audio thread straight into the canvas's worker; it is also the clock while it runs.
        const link = new MessageChannel();
        canvas.linkAudio(link.port2);
        mixer.linkToWorker(link.port1);
        soundAskedAt = Date.now();
        bringSoundRef.current();
        window.addEventListener('pointerdown', wakeSound);
        window.addEventListener('keydown', wakeSound);
        // The picture goes on in silence if this fails.
        mixer.start().catch((error: unknown) => console.error('[encoder] the show has no sound', error));
        emitHealth();
      } catch (error) {
        // No key: the paste below wakes this. Anything else (the network, the token) is tried again.
        noKey = String(error instanceof Error ? error.message : error).includes('no_stream_key');
        if (noKey) saySends('app', false); // another screen may run the show, this one sends nothing
        else tryAgain();
        // The refusal is the honest outcome and the strip stays at
        // `waiting_for_encoder`, which is what "we are not sending" looks like.
        // `started` stays false, so a key pasted after this wakes it and tries
        // again — which is the whole of DSK-1's second half.
        rtmp = 'idle';
        emitHealth();
      } finally {
        starting = false;
      }
    };

    void attemptStart();

    // A key reaching Rust is an EVENT this component has to hear. Without this
    // the paste above changes a fact nothing re-reads — the same shape as the
    // controller that resolved camera status correctly and still showed a stale
    // screen because nothing re-rendered it.
    // SCOPED TO THIS EVENT. The subscription is notified for every event's
    // paste, exactly like `encoder-health-bus`, so the reader is what narrows it
    // — a module-level singleton outlives a route change, and without this a
    // paste on one wedding's controller would fire a start attempt for the
    // wedding whose page happened to be open before it.
    const offKeyHeld = subscribeStreamKeyHeld(() => {
      if (readStreamKeyHandoffs(eventId) === 0) return;
      // Another key while the line is not up: the one before it was wrong, and the app would go on trying it.
      if (started && rtmp !== 'publishing') started = false;
      void attemptStart();
    });

    return () => {
      cancelled = true;
      clearInterval(everySecond);
      if (retryTimer !== null) clearTimeout(retryTimer);
      window.removeEventListener('pagehide', letSleep);
      letSleep();
      forgetShow();
      saySends('app', false);
      offKeyHeld();
      unlisten?.();
      offConfig();
      offMedia();
      offStats();
      offSupport();
      window.removeEventListener('pointerdown', wakeSound);
      window.removeEventListener('keydown', wakeSound);
      mixerRef.current = null;
      void mixer.stop();
      canvas.stop();
      void session.stop();
      canvasRef.current = null;
      sessionRef.current = null;
      publishEncoderHealth(eventId, null);
    };
    // `air` and `overlays` reach the running canvas through `update` above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldRun, eventId]);

  return null;
}
