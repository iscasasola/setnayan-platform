/**
 * S1 · the program canvas — page side.
 *
 * Subscribes to the program bridge ON THIS WINDOW (the controller page installs it; the
 * canvas runs beside the controller, not in a pop-out), forwards every `ProgramFrame` and
 * every track change to `program-canvas.worker.ts`, and surfaces the worker's frame stats.
 *
 * It re-resolves the bridge on the same 2 s cadence the pop-out uses, for the same reason:
 * a remounted controller installs a NEW bridge object over the same key, and a canvas
 * latched to the old one would hold a still photograph with no error state.
 *
 * Plain browser code — no desktop-shell (Tauri) gate here. S5 gates the call site.
 *
 * Every browser touch-point is injectable (`deps`) so the whole page-side contract runs in
 * Node against a fake worker and a fake bridge.
 */

import { REFERENCE_LAYOUT } from './encoder-layout';
import {
  resolveLocalProgramBridge,
  type ProgramBridge,
  type ProgramFrame,
} from '../panood-program-bridge';
import type { ProgramAirDecision } from '../live-studio-publish-pure';
import type { ResolvedOverlays } from '../live-studio-overlays';
import { toWireFrame, type VideoSlot } from './program-plan';
import type {
  MediaChunkWire,
  ProgramCanvasInbound,
  ProgramCanvasOutbound,
  ProgramCanvasStats,
} from './program-canvas.worker';

export type { ProgramCanvasStats, MediaChunkWire } from './program-canvas.worker';

/** The slice of `Worker` the controller uses; a test passes a recorder. */
export type ProgramWorkerLike = {
  postMessage: (message: ProgramCanvasInbound, transfer?: Transferable[]) => void;
  addEventListener: (type: 'message', fn: (ev: { data: ProgramCanvasOutbound }) => void) => void;
  terminate: () => void;
};

/** `MediaStreamTrackProcessor` as the page sees it (not in TS's lib.dom yet). */
type TrackProcessorCtor = new (init: { track: MediaStreamTrack }) => {
  readable: ReadableStream<VideoFrame>;
};

export type ProgramCanvasDeps = {
  createWorker: () => ProgramWorkerLike;
  resolveBridge: () => ProgramBridge | null;
  /** Chromium exposes the processor on the page; WebKit only inside workers. */
  trackProcessor: TrackProcessorCtor | null;
  setInterval: (fn: () => void, ms: number) => unknown;
  clearInterval: (handle: unknown) => void;
  /** The couple's own mark as a PNG. A worker can't decode an SVG; a page can. Null: it can't be drawn. */
  drawMark: (dataUri: string) => Promise<string | null>;
};

export type ProgramOverlays = {
  resolved: ResolvedOverlays | null;
  /** The same-origin QR route the page already builds (`/api/website/qr/<slug>`),
   *  or null for a slug-less event. Resolved to an ABSOLUTE url before crossing
   *  into the worker — a relative fetch there would resolve against the WORKER's
   *  own script URL, not this page's. */
  qrSrc: string | null;
  /** The couple's monogram text — the DOM's `lowerThirdFallback` prop, unchanged. */
  lowerThirdFallback: string;
} | null;

export type ProgramCanvasOptions = {
  /** Server-resolved program-output entitlement, as the controller page already holds it. */
  air?: Pick<ProgramAirDecision, 'enforced' | 'permittedSlots'> | null;
  /**
   * S2 · the ₱0 broadcast extras, as the controller page already holds them
   * (`airOverlays` — `resolveOverlays({ owned, ... })`). Exactly like `air` above, this page never re-derives `owned` and never calls `resolveOverlays`
   * itself, it only forwards the already-resolved decision to the worker.
   */
  overlays?: ProgramOverlays;
  deps?: Partial<ProgramCanvasDeps>;
};

/** Pure so it is directly testable without a `location` global (Node has none). */
export function resolveQrUrl(qrSrc: string | null): string | null {
  if (!qrSrc) return null;
  if (typeof location === 'undefined') return qrSrc;
  try {
    return new URL(qrSrc, location.href).href;
  } catch {
    return qrSrc;
  }
}

export type ProgramCanvas = {
  start(): void;
  stop(): void;
  /** The host's plan, or what the event may broadcast, changed while the show runs. The same values again send nothing. */
  update(next: Pick<ProgramCanvasOptions, 'air' | 'overlays'>): void;
  /** Called about once a second with the worker's counters while running. */
  onFrameCount(fn: (stats: ProgramCanvasStats) => void): () => void;
  onError(fn: (where: string, message: string) => void): () => void;
  /**
   * S18 — the encoded media, once per tick, exactly as the worker drained it.
   *
   * This surface did not exist: the worker's outbound contract carried stats,
   * configs, drift and errors, and no media at all. Which is why every stage of
   * this pipeline could be green while nothing it produced ever left the page.
   *
   * The listener is expected to ship these onward and is called on the tick, so
   * it must not block — `encoder-session.ts` is the intended consumer and does
   * its work inside a `void`ed async call.
   */
  onMedia(fn: (media: ProgramMedia) => void): () => void;
  /**
   * The two decoder configurations, each emitted ONCE and before any media of
   * its kind. Rust cannot mux a keyframe without them, so a consumer must have
   * shipped both before it ships a frame — `encoder-session.ts` holds media
   * back until it has.
   */
  onConfig(fn: (config: ProgramConfig) => void): () => void;
  /** Give the worker its end of the sound. After `start()`; the port is transferred. */
  linkAudio(port: MessagePort): void;
  /** What this browser can encode, once. */
  onSupport(fn: (support: ProgramSupport) => void): () => void;
};

export type ProgramSupport = { picture: 'hardware' | 'browser' | null; sound: boolean };

/** One tick's worth of drained chunks. `data` arrived transferred, not copied. */
export type ProgramMedia = {
  video: MediaChunkWire[];
  audio: MediaChunkWire[];
};

export type ProgramConfig =
  | { kind: 'video'; description: ArrayBuffer; codec: string; width: number; height: number }
  | { kind: 'audio'; description: ArrayBuffer; sampleRate: number; numberOfChannels: number };

/** Which way a track crosses into the worker. Pure, so the choice is testable. */
export function chooseTrackTransport(hasPageProcessor: boolean): 'readable' | 'track' {
  return hasPageProcessor ? 'readable' : 'track';
}

/** The pop-out's cadence for noticing a remounted controller. */
export const BRIDGE_REPOLL_MS = 2_000;

/** Twice its size on the picture: drawn down it stays sharp. */
async function drawMark(dataUri: string): Promise<string | null> {
  try {
    const img = new Image();
    img.src = dataUri;
    await img.decode();
    const side = REFERENCE_LAYOUT.monogramMarkSize * 2;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = side;
    canvas.getContext('2d')?.drawImage(img, 0, 0, side, side);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

function browserDeps(): ProgramCanvasDeps {
  return {
    createWorker: () =>
      new Worker(new URL('./program-canvas.worker.ts', import.meta.url)) as unknown as ProgramWorkerLike,
    resolveBridge: () => {
      const r = resolveLocalProgramBridge();
      return typeof r === 'string' ? null : r;
    },
    trackProcessor:
      (globalThis as unknown as { MediaStreamTrackProcessor?: TrackProcessorCtor })
        .MediaStreamTrackProcessor ?? null,
    setInterval: (fn, ms) => setInterval(fn, ms),
    clearInterval: (h) => clearInterval(h as ReturnType<typeof setInterval>),
    drawMark,
  };
}

export function createProgramCanvas(options: ProgramCanvasOptions = {}): ProgramCanvas {
  const deps: ProgramCanvasDeps = { ...browserDeps(), ...options.deps };
  const statsListeners = new Set<(s: ProgramCanvasStats) => void>();
  const errorListeners = new Set<(where: string, message: string) => void>();
  const mediaListeners = new Set<(m: ProgramMedia) => void>();
  const configListeners = new Set<(c: ProgramConfig) => void>();
  const supportListeners = new Set<(s: ProgramSupport) => void>();

  let worker: ProgramWorkerLike | null = null;
  let bound: ProgramBridge | null = null;
  let unsubscribe: (() => void) | null = null;
  let repoll: unknown = null;
  /** Identity of the stream last sent per slot, so an unchanged stream is never re-sent. */
  const sent: Record<VideoSlot, MediaStream | null> = { primary: null, secondary: null };
  /** Our clones of the on-air tracks; stopped when replaced so the pool is released. */
  const clones: Record<VideoSlot, MediaStreamTrack | null> = { primary: null, secondary: null };

  function post(message: ProgramCanvasInbound, transfer?: Transferable[]): void {
    worker?.postMessage(message, transfer);
  }

  let now: Pick<ProgramCanvasOptions, 'air' | 'overlays'> = { air: options.air, overlays: options.overlays };
  const posted = { air: '', overlays: '' };
  let overlaysTurn = 0;

  function postAir(): void {
    const air = now.air ?? null;
    const same = JSON.stringify(air);
    if (same === posted.air) return;
    posted.air = same;
    post({ type: 'air', air });
  }

  function postOverlays(): void {
    const next = now.overlays;
    const same = JSON.stringify(next ?? null);
    if (same === posted.overlays) return;
    posted.overlays = same;
    overlaysTurn += 1;
    const turn = overlaysTurn;
    const send = (overlays: ResolvedOverlays | null) =>
      post({
        type: 'overlays',
        overlays,
        qrSrc: resolveQrUrl(next?.qrSrc ?? null),
        lowerThirdFallback: next?.lowerThirdFallback ?? '',
      });
    const resolved = next?.resolved ?? null;
    const mark = resolved?.monogram?.markDataUri;
    if (!resolved?.monogram || !mark) return send(resolved);
    const { monogram } = resolved;
    void deps.drawMark(mark).then((png) => {
      // The initials stand in for a mark that can't be drawn, as they do for a couple without one.
      if (turn === overlaysTurn) send({ ...resolved, monogram: { ...monogram, markDataUri: png } });
    });
  }

  function sendTrack(slot: VideoSlot, stream: MediaStream | null): void {
    clones[slot]?.stop();
    clones[slot] = null;
    const track = stream?.getVideoTracks()[0] ?? null;
    if (!track) {
      post({ type: 'track', slot, readable: null });
      return;
    }
    // Always a CLONE: the original keeps feeding the controller's monitor, and on the
    // WebKit path a transferred track is detached from this thread entirely.
    const clone = track.clone();
    clones[slot] = clone;
    if (chooseTrackTransport(deps.trackProcessor !== null) === 'readable') {
      const readable = new deps.trackProcessor!({ track: clone }).readable;
      post({ type: 'track', slot, readable }, [readable as unknown as Transferable]);
    } else {
      post({ type: 'track', slot, track: clone }, [clone as unknown as Transferable]);
    }
  }

  function forward(frame: ProgramFrame): void {
    post({ type: 'frame', frame: toWireFrame(frame) });
    if (frame.stream !== sent.primary) {
      sent.primary = frame.stream;
      sendTrack('primary', frame.stream);
    }
    if (frame.secondaryStream !== sent.secondary) {
      sent.secondary = frame.secondaryStream;
      sendTrack('secondary', frame.secondaryStream);
    }
  }

  function attach(bridge: ProgramBridge): void {
    unsubscribe?.();
    bound = bridge;
    forward(bridge.get());
    unsubscribe = bridge.subscribe(forward);
  }

  function poll(): void {
    const resolved = deps.resolveBridge();
    if (!resolved) {
      // Controller mid-remount. Keep the worker ticking on the last frame; reattach later.
      if (bound) {
        unsubscribe?.();
        unsubscribe = null;
        bound = null;
      }
      return;
    }
    if (resolved !== bound) attach(resolved);
  }

  return {
    start() {
      if (worker) return;
      worker = deps.createWorker();
      worker.addEventListener('message', (ev) => {
        const msg = ev.data;
        if (msg.type === 'stats') for (const fn of statsListeners) fn(msg.stats);
        else if (msg.type === 'error') for (const fn of errorListeners) fn(msg.where, msg.message);
        else if (msg.type === 'support') for (const fn of supportListeners) fn({ picture: msg.picture, sound: msg.sound });
        else if (msg.type === 'media')
          for (const fn of mediaListeners) fn({ video: msg.video, audio: msg.audio });
        else if (msg.type === 'video-config')
          for (const fn of configListeners)
            fn({
              kind: 'video',
              description: msg.description,
              codec: msg.codec,
              width: msg.width,
              height: msg.height,
            });
        else if (msg.type === 'audio-config')
          for (const fn of configListeners)
            fn({
              kind: 'audio',
              description: msg.description,
              sampleRate: msg.sampleRate,
              numberOfChannels: msg.numberOfChannels,
            });
      });
      posted.air = posted.overlays = '';
      postAir();
      postOverlays();
      post({ type: 'start' });
      poll();
      repoll = deps.setInterval(poll, BRIDGE_REPOLL_MS);
    },
    stop() {
      if (repoll !== null) deps.clearInterval(repoll);
      repoll = null;
      unsubscribe?.();
      unsubscribe = null;
      bound = null;
      for (const slot of ['primary', 'secondary'] as const) {
        clones[slot]?.stop();
        clones[slot] = null;
        sent[slot] = null;
      }
      post({ type: 'stop' });
      worker?.terminate();
      worker = null;
    },
    update(next) {
      now = next;
      if (!worker) return;
      postAir();
      postOverlays();
    },
    onFrameCount(fn) {
      statsListeners.add(fn);
      return () => statsListeners.delete(fn);
    },
    onError(fn) {
      errorListeners.add(fn);
      return () => errorListeners.delete(fn);
    },
    onMedia(fn) {
      mediaListeners.add(fn);
      return () => mediaListeners.delete(fn);
    },
    onConfig(fn) {
      configListeners.add(fn);
      return () => configListeners.delete(fn);
    },
    linkAudio(port) {
      post({ type: 'audio-link', port }, [port]);
    },
    onSupport(fn) {
      supportListeners.add(fn);
      return () => supportListeners.delete(fn);
    },
  };
}
