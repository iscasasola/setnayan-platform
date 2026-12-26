/**
 * S1 · the program canvas worker.
 *
 * Owns a 1280×720 `OffscreenCanvas`, composites the on-air picture onto it on every tick of
 * the AUDIO master clock, encodes the programme audio, and reports stats to the page once a
 * second — a second counted in audio frames, not by a timer. Thin by design:
 * the planner (program-plan.ts), the state machine (program-compositor.ts) and the clock
 * (audio-clock.ts) are all pure and tested in Node; this file is the only place the
 * browser APIs are touched.
 *
 * HOW THE PICTURE GETS HERE. The page holds the `MediaStream` the controller already
 * receives (a WebRTC remote track). Two transports, chosen on the page:
 *   · Chromium — `MediaStreamTrackProcessor` exists on the window; the page builds one over
 *     a CLONE of the track and transfers its `readable` here.
 *   · WebKit — the processor is worker-only (and video-only), so the page transfers the
 *     cloned track itself and this worker builds the processor.
 * Either way the frames arrive as `VideoFrame`s on a `ReadableStream`, and this worker
 * keeps exactly one per slot (the compositor closes the previous). Frames MUST be closed
 * promptly or the track's frame pool stalls — that is why the read loop never buffers.
 *
 * HOW THE SOUND GETS HERE, AND WHY IT DRIVES THE PICTURE (S3). The page's audio graph
 * (`audio-mixer.ts`) hands this worker one end of a `MessageChannel`; the tap running on the
 * audio render thread posts every 128-frame quantum straight down it. Those quanta are the
 * clock. There is no `requestAnimationFrame` here, and the one `setInterval` only writes silence
 * while no quantum comes at all (programme-timeline.ts), so a page whose sound may not start yet
 * still sends its picture. The picture itself is never on a timer: S1 MEASURED what page/worker timers do when the window is minimised (26.0 ticks/s,
 * 635 gaps > 2 ticks in 540 s, worst 8.4 s; see audio-clock.ts for the full numbers), and a
 * live wedding cannot be at the mercy of which window the couple has in front. The audio
 * thread is real-time and visibility does not throttle it.
 *
 * So: quanta in → `audio-packer` fills 1024-frame `AudioData`s and `AudioEncoder` turns them
 * into AAC-LC → `audio-clock` floors the same frame counter into 30 fps slots and each slot
 * composites one picture. Both timelines are stamped from ONE integer, so they cannot drift
 * apart; `maxAvSkewMs` on the stats is that claim, measured rather than asserted.
 *
 * NO DESKTOP-SHELL (TAURI) GATE HERE. The same JS ships to plain browsers; S5 gates the call site.
 *
 * S4: every tick also encodes `canvas` to H.264 (`new VideoFrame(canvas, { timestamp:
 * tick.timestampMicros })`), on the SAME master-clock timestamp the audio side stamps its AAC
 * packets from — see video-encode.ts for the configs, the keyframe cadence, what happens to a
 * late picture, and the bounded ring; this file only wires them to the real `VideoEncoder`.
 */

import { ProgramCompositor, type ProgramPainter, type VideoFrameLike } from './program-compositor';
import {
  AUDIO_SAMPLE_RATE,
  PROGRAM_FPS,
  createAudioMasterClock,
} from './audio-clock';
import { createAudioPacker, type AudioPacket } from './audio-packer';
import { IDLE_EVERY_MS, createProgrammeTimeline } from './programme-timeline';
import { PROGRAM_HEIGHT, PROGRAM_WIDTH, type ProgramFrameWire, type Region, type VideoSlot } from './program-plan';
import type { ProgramAirDecision } from '../live-studio-publish-pure';
import {
  AUDIO_BITRATE,
  isKeyframeTick,
  createVideoEncodeSink,
  createChunkRing,
  isLate,
  ENCODE_QUEUE_LIMIT,
  VIDEO_ENCODER_CONFIGS,
  firstSupportedConfig,
  drainToWire,
  type MediaChunkWire,
  type RingEntry,
} from './video-encode';
import type { ResolvedOverlays } from '../live-studio-overlays';
import { drawOverlays, shouldDrawOverlays, type OverlayAssets, type OverlayCanvasContext } from './draw-overlays';
import { REFERENCE_LAYOUT } from './encoder-layout';

/* ── message contract (page ↔ worker) ─────────────────────────────────────── */

export type ProgramCanvasInbound =
  | { type: 'start' }
  | { type: 'stop' }
  | { type: 'frame'; frame: ProgramFrameWire }
  | { type: 'air'; air: Pick<ProgramAirDecision, 'enforced' | 'permittedSlots'> | null }
  /**
   * S2 · the ₱0 broadcast extras, already resolved server-side exactly as the
   * controller page's `airOverlays` holds them. This worker never derives `owned`,
   * never calls `resolveOverlays` — it only draws what it is handed (rule 18).
   * `qrSrc` and `lowerThirdFallback` are the DOM parity data `ResolvedOverlays` does
   * not itself carry; see `draw-overlays.ts`'s `OverlayAssets`.
   */
  | { type: 'overlays'; overlays: ResolvedOverlays | null; qrSrc: string | null; lowerThirdFallback: string }
  /** A transferred `MediaStreamTrackProcessor.readable` (Chromium path). Null = slot cleared. */
  | { type: 'track'; slot: VideoSlot; readable: ReadableStream<VideoFrame> | null }
  /** A transferred cloned `MediaStreamTrack` (WebKit path — the worker wraps it). */
  | { type: 'track'; slot: VideoSlot; track: MediaStreamTrack }
  /**
   * The worker's end of the channel the audio tap posts quanta down. While none arrive the timeline goes on in silence
   * (programme-timeline.ts), so the picture never waits for the sound.
   */
  | { type: 'audio-link'; port: MessagePort };

export type ProgramCanvasStats = {
  /** Compositor ticks — advances every 33.3 ms whether or not a fresh frame arrived. */
  frameCount: number;
  /** Ticks that re-drew the last composite because no new VideoFrame had arrived. */
  repeatedCount: number;
  /** Worst inter-tick gap seen so far, in whole ticks, and when (ms since start) it ended. */
  maxGapTicks: number;
  maxGapMs: number;
  maxGapAtMs: number;
  /** Inter-tick gaps wider than two ticks, counted. The evidence threshold: 0 outside warm-up. */
  longGaps: number;
  elapsedMs: number;
  /* ── S3: the audio half, and the drift the two halves are held to ──────── */
  /** Render quanta received from the tap. Zero means the audio graph never reached us. */
  audioQuanta: number;
  /** 1024-frame `AudioData`s handed to `AudioEncoder`. */
  audioPackets: number;
  /** AAC-LC chunks the encoder gave back. */
  audioChunks: number;
  /** Media time in ms as the audio clock reckons it — `frames / 48`. */
  audioMs: number;
  /**
   * Worst |videoPTS − audioPTS| in ms since start. Bounded by construction at just under one
   * AAC frame (21.3 ms) because both come from the same counter; the S3 evidence bar is 40 ms.
   */
  maxAvSkewMs: number;
  /**
   * Worst |wall clock − audio clock| in ms. NOT a failure on its own — it is the number that
   * says how far a timer-driven encoder would have wandered, i.e. why this clock exists.
   */
  maxWallDriftMs: number;
  /** True once `decoderConfig.description` (the AudioSpecificConfig) has been captured. */
  ascReady: boolean;
  /* ── S4: the video half ─────────────────────────────────────────────────── */
  /** Encoded H.264 access units handed back by `VideoEncoder`. */
  videoChunks: number;
  /** Of `videoChunks`, how many were forced keyframes (should be `⌈videoChunks / 60⌉`). */
  videoKeyframes: number;
  /** True once `decoderConfig.description` (the AVCDecoderConfigurationRecord) has been captured. */
  avccReady: boolean;
  /** Pictures that left the encoder more than a second behind the sound. They are sent: their time is right. */
  videoLate: number;
  /** Pictures left out before the encoder, because it still had `ENCODE_QUEUE_LIMIT` to do. */
  videoSkipped: number;
  /** Is sound arriving from the page's audio graph? */
  soundArrives: boolean;
  /** Silence written because none did, in ms. */
  silenceMs: number;
  /** Time the sound lost because this computer could not keep up, in ms. */
  lostMs: number;
  /** Ring entries dropped for being unconsumed, not for drift — S5's backpressure, not S4's. */
  videoRingDrops: number;
  /**
   * S18 — audio chunks dropped because the page stopped draining. Its own
   * counter, and its own ring, because S5's rule is "NEVER audio": video
   * backpressure must not be able to cost a single AAC frame, and it cannot,
   * since the two rings do not share a budget. A non-zero value here means the
   * PAGE stalled, which is a different fault from a congested uplink.
   */
  audioRingDrops: number;
  /** Bytes of H.264 payload encoded so far — `videoAvgKbps` below is derived from this. */
  videoBytes: number;
  /** `videoBytes × 8 / elapsedMs` — the evidence bar is the 2.5 Mbps target ±10%. */
  videoAvgKbps: number;
};

export type ProgramCanvasOutbound =
  | { type: 'ready' }
  | { type: 'stats'; stats: ProgramCanvasStats }
  /**
   * The AudioSpecificConfig from the first encoded chunk's `decoderConfig.description`.
   * S4/S5 ship it to Rust as the `asc` half of `ChunkKind::Config` (see
   * `src-tauri/crates/encoder/src/contract.rs`); it is emitted once, before any media.
   */
  | { type: 'audio-config'; description: ArrayBuffer; sampleRate: number; numberOfChannels: number }
  /**
   * The AVCDecoderConfigurationRecord from the first encoded video chunk's
   * `decoderConfig.description` — the `avcC` half of `ChunkKind::Config`. Emitted once, before
   * any media, and S5 must re-ship both configs on every reconnect (S4 prompt) since Rust's
   * FLV/RTMP muxer cannot decode a keyframe without them.
   */
  | { type: 'video-config'; description: ArrayBuffer; codec: string; width: number; height: number }
  /**
   * What this browser can encode, once, before any media. 'browser' = it said no to hardware and chooses by itself.
   * A `false` or `null` here means nothing will ever be sent: Rust needs both halves.
   */
  | { type: 'support'; picture: 'hardware' | 'browser' | null; sound: boolean }
  /**
   * S18 · THE ENCODED MEDIA ITSELF — the message that was missing, and with it
   * the entire reason nothing this pipeline encodes ever reached YouTube.
   *
   * Before this existed the worker encoded H.264 into a 180-entry ring whose
   * `drain()` had callers only in tests, and threw every AAC chunk away at the
   * `AudioEncoder` output callback under a comment reading "S4/S5: hand `chunk`
   * to the IPC sender here."
   *
   * WHY THIS GOES TO THE PAGE AND NOT STRAIGHT TO RUST: `__TAURI_INTERNALS__`
   * is window-only (S5.md § 6), so a worker cannot `invoke`. The bytes cross as
   * TRANSFERRED `ArrayBuffer`s — never copied — and the page base64s them and
   * invokes. Every `data` here is a fresh buffer the encode sink allocated per
   * chunk, so transferring it detaches nothing anyone else holds.
   */
  | { type: 'media'; video: MediaChunkWire[]; audio: MediaChunkWire[] }
  | { type: 'error'; where: string; message: string };

/** Re-exported so the page's existing import path does not move. Defined in
 *  `video-encode.ts`, beside `drainToWire`, which is what builds it. */
export type { MediaChunkWire } from './video-encode';

/** How often stats go back to the page, counted in TICKS — 30 ticks is one second of media. */
export const STATS_INTERVAL_TICKS = PROGRAM_FPS;

/** Programme audio is always stereo, whatever a phone publishes — see audio-tap.worklet.ts. */
export const AUDIO_CHANNELS = 2;

/* ── worker globals, typed narrowly (tsconfig lib is DOM, not WebWorker) ───── */

type WorkerScope = {
  postMessage: (message: ProgramCanvasOutbound, transfer?: Transferable[]) => void;
  addEventListener: (type: 'message', fn: (ev: MessageEvent<ProgramCanvasInbound>) => void) => void;
};

type TrackProcessorCtor = new (init: { track: MediaStreamTrack }) => {
  readable: ReadableStream<VideoFrame>;
};

const scope = self as unknown as WorkerScope;

/* ── the painter: OffscreenCanvas 2D ───────────────────────────────────────── */

const CARD_FONT = '500 22px system-ui, -apple-system, "Segoe UI", sans-serif';
const CARD_KICKER_FONT = '700 15px ui-monospace, Menlo, monospace';
const NOTICE_FONT = '500 15px system-ui, -apple-system, "Segoe UI", sans-serif';

function makePainter(ctx: OffscreenCanvasRenderingContext2D): ProgramPainter {
  return {
    clear() {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, PROGRAM_WIDTH, PROGRAM_HEIGHT);
    },
    drawVideo(frame: VideoFrameLike, dest: Region) {
      // A real VideoFrame is a CanvasImageSource; the compositor's narrow type is for tests.
      ctx.drawImage(frame as unknown as CanvasImageSource, dest.x, dest.y, dest.w, dest.h);
    },
    drawDivider(x, width) {
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(x, 0, width, PROGRAM_HEIGHT);
    },
    drawCard(card, lines) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (card === 'no-signal') {
        // The pop-out: uppercase, letter-spaced, white/40.
        ctx.font = CARD_FONT;
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.fillText((lines[0] ?? '').toUpperCase(), PROGRAM_WIDTH / 2, PROGRAM_HEIGHT / 2);
        return;
      }
      // withheld-source: kicker · title · body · hint, stacked like the DOM card.
      const [kicker = '', title = '', body = '', hint = ''] = lines;
      const cx = PROGRAM_WIDTH / 2;
      let y = PROGRAM_HEIGHT / 2 - 80;
      ctx.font = CARD_KICKER_FONT;
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillText(kicker.toUpperCase(), cx, y);
      y += 40;
      ctx.font = '600 28px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(title, cx, y);
      y += 44;
      ctx.font = '400 18px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      for (const line of wrap(ctx, body, 720)) {
        ctx.fillText(line, cx, y);
        y += 26;
      }
      y += 12;
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      for (const line of wrap(ctx, hint, 720)) {
        ctx.fillText(line, cx, y);
        y += 26;
      }
    },
    drawNotice(text) {
      // Bottom-left, small, on the picture — the pop-out's PinnedChannelNotice placement.
      ctx.font = NOTICE_FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillText(text.toUpperCase(), 24, PROGRAM_HEIGHT - 20);
    },
  };
}

function wrap(ctx: OffscreenCanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/* ── wiring ────────────────────────────────────────────────────────────────── */

const canvas = new OffscreenCanvas(PROGRAM_WIDTH, PROGRAM_HEIGHT);
const ctx = canvas.getContext('2d', { alpha: false });
if (!ctx) throw new Error('program-canvas.worker: no 2d context');

const compositor = new ProgramCompositor(makePainter(ctx));

/* ── S2: the broadcast extras, drawn straight on `ctx` — see draw-overlays.ts ──────
   The hook receives `frame` precisely so THIS module decides whether there is
   anything on program to brand; draw-overlays.ts itself stays a pure painter with
   no bridge/frame awareness (its own docblock explains the split). */
let overlaysState: { overlays: ResolvedOverlays | null; assets: OverlayAssets } | null = null;
compositor.setOverlayHook((_painter, frame) => {
  if (!overlaysState || !shouldDrawOverlays(frame)) return;
  // Same cast the painter above already makes at this boundary (`ctx.drawImage(frame as
  // unknown as CanvasImageSource, ...)`): `OverlayCanvasContext` is a narrow structural
  // subset of the real context, not a lib.dom type it can satisfy invariantly.
  drawOverlays(ctx as unknown as OverlayCanvasContext, overlaysState.overlays, REFERENCE_LAYOUT, overlaysState.assets);
});

/* ── the audio half: encoder, packer, and the clock they share ─────────────── */

let startedAt = 0;
let running = false;
let audioPort: MessagePort | null = null;
let framesRendered = 0;
let audioQuanta = 0;
let audioChunks = 0;
let lastAudioPtsMicros = 0;
let maxAvSkewMs = 0;
let maxWallDriftMs = 0;
let ascReady = false;
let ticksSinceStats = 0;

let encoder: AudioEncoder | null = null;

/* ── S4: the video half ──────────────────────────────────────────────────── */

let videoTickIndex = 0;
let videoBytes = 0;
let avccReady = false;
let videoLate = 0;
let videoSkipped = 0;
/** A keyframe was due on a picture that was left out: the next one is it. */
let keyframeDue = false;

/** The bounded ring; the page drains it every tick. */
let videoRing = createChunkRing(180); // 6s at 30fps of headroom before S5's consumer must run
/**
 * S18 · the audio ring. Separate from the video one ON PURPOSE — see
 * `audioRingDrops` in the stats type. ~47 AAC frames a second, so 470 entries
 * is ten seconds of headroom: far more than the page needs to keep up, and
 * bounded so a stalled page costs memory that stops growing instead of memory
 * that does not.
 */
let audioRing = createChunkRing(470);
let audioSeq = 0;

function makeVideoSink() {
  return createVideoEncodeSink({
    onConfig: (description) => {
      avccReady = true;
      const { codec, width, height } = VIDEO_ENCODER_CONFIGS[0]!;
      scope.postMessage({ type: 'video-config', description, codec, width, height }, [description]);
    },
    onChunk: (entry: RingEntry) => {
      videoBytes += entry.data.byteLength;
      if (isLate(entry.timestampMicros, lastAudioPtsMicros)) videoLate += 1;
      videoRing.push(entry);
    },
  });
}
let videoSink = makeVideoSink();

let videoEncoder: VideoEncoder | null = null;

/** Close an encoder that may have closed itself (an error, or the page took the track away). */
function closeCodec(codec: VideoEncoder | AudioEncoder | null): void {
  if (codec && codec.state !== 'closed') codec.close();
}

/**
 * Hardware first, else what the browser chooses. A setting that is accepted and then fails while encoding moves on to the
 * next one: its first picture carries a new decoder configuration, which the page sends on before it.
 */
async function startVideoEncoder(from = 0): Promise<void> {
  if (videoEncoder || typeof VideoEncoder === 'undefined') return;
  const run = started;
  const at = await firstSupportedConfig(async (c) => (await VideoEncoder.isConfigSupported(c)).supported === true, from);
  if (run !== started || !running) return;
  const sound = typeof AudioEncoder !== 'undefined' && (await AudioEncoder.isConfigSupported(AUDIO_CONFIG).then((s) => s.supported === true, () => false));
  if (run !== started || !running) return;
  scope.postMessage({ type: 'support', picture: at < 0 ? null : at === 0 ? 'hardware' : 'browser', sound });
  if (at < 0) return;
  videoSink = makeVideoSink();
  keyframeDue = true;
  const enc = new VideoEncoder({
    output: (chunk, metadata) => videoSink.handle(chunk, metadata),
    error: (err: DOMException) => {
      scope.postMessage({ type: 'error', where: 'video-encoder', message: err.message });
      if (videoEncoder !== enc) return;
      videoEncoder = null;
      void startVideoEncoder(at + 1);
    },
  });
  enc.configure(VIDEO_ENCODER_CONFIGS[at]!);
  videoEncoder = enc;
}

const AUDIO_CONFIG: AudioEncoderConfig = {
  codec: 'mp4a.40.2',
  sampleRate: AUDIO_SAMPLE_RATE,
  numberOfChannels: AUDIO_CHANNELS,
  bitrate: AUDIO_BITRATE,
};

function startEncoder(): void {
  if (encoder || typeof AudioEncoder === 'undefined') return;
  const enc = new AudioEncoder({
    output: (chunk, metadata) => {
      audioChunks += 1;
      // The AudioSpecificConfig arrives once, on (or near) the first chunk. Rule 8: read the
      // live object — this is the ONLY place the real ASC exists, and Rust cannot mux without it.
      const description = metadata?.decoderConfig?.description;
      if (!ascReady && description) {
        const bytes = ArrayBuffer.isView(description)
          ? (description.buffer as ArrayBuffer).slice(
              description.byteOffset,
              description.byteOffset + description.byteLength,
            )
          : (description as ArrayBuffer).slice(0);
        ascReady = true;
        scope.postMessage(
          {
            type: 'audio-config',
            description: bytes,
            sampleRate: AUDIO_SAMPLE_RATE,
            numberOfChannels: AUDIO_CHANNELS,
          },
          [bytes],
        );
      }
      // S18 — WHERE THE AUDIO USED TO BE THROWN AWAY. This callback captured the
      // AudioSpecificConfig above and then dropped `chunk` on the floor under a
      // comment reading "S4/S5: hand `chunk` to the IPC sender here." A wedding
      // encoded a full programme of AAC that no one ever heard.
      const bytes = new Uint8Array(chunk.byteLength);
      chunk.copyTo(bytes);
      audioRing.push({
        // AAC-LC has no inter-frame prediction: every frame stands alone, so
        // the flag the video path uses to mean "safe resume point" is true for
        // all of them. `WireGate` only ever gates on the VIDEO keyframe.
        keyframe: true,
        timestampMicros: chunk.timestamp,
        seq: audioSeq++,
        data: bytes,
      });
    },
    error: (err: DOMException) => {
      scope.postMessage({ type: 'error', where: 'audio-encoder', message: err.message });
    },
  });
  enc.configure(AUDIO_CONFIG);
  encoder = enc;
}

function makePacker() {
  return createAudioPacker((packet: AudioPacket) => {
    lastAudioPtsMicros = packet.timestampMicros;
    if (typeof AudioData === 'undefined' || encoder?.state !== 'configured') return;
    const data = new AudioData({
      format: 'f32-planar',
      sampleRate: AUDIO_SAMPLE_RATE,
      numberOfFrames: packet.numberOfFrames,
      numberOfChannels: packet.numberOfChannels,
      timestamp: packet.timestampMicros,
      data: packet.data,
    });
    try {
      encoder.encode(data);
    } finally {
      // `encode()` does not take ownership; an AudioData left open holds its buffer for the
      // life of the stream, and there are 47 of them a second.
      data.close();
    }
  });
}

/**
 * S18 · drain both rings to the page, once per tick.
 *
 * Called from the clock, not from a timer of its own: the clock is the one
 * cadence in this file and adding a second one is how a pipeline starts
 * producing at 30 fps and shipping at 29.4.
 *
 * Emits nothing when both rings are empty — an empty `media` message every
 * 33 ms costs an IPC hop and a structured clone to say "no news". Ordering
 * within a message is ring order (production order); ACROSS the two arrays the
 * page pushes video before audio for a given tick, which the tagger re-orders
 * onto the wire by timestamp anyway (`rtmp::RtmpClock`).
 */
function flushMedia(): void {
  const drained = drainToWire(videoRing, audioRing);
  if (!drained) return;
  scope.postMessage(
    { type: 'media', video: drained.video, audio: drained.audio },
    drained.transfer,
  );
}

// THE MASTER CLOCK. Not a timer — see the file docblock and audio-clock.ts.
function makeClock() {
  return createAudioMasterClock((tick) => {
    compositor.tick();
    // S4: one encode per tick, stamped from the SAME counter the audio side stamps from —
    // this is the whole reason videoPTS and audioPTS cannot drift apart in steady state.
    if (videoEncoder?.state === 'configured') {
      if (isKeyframeTick(videoTickIndex)) keyframeDue = true;
      videoTickIndex += 1;
      if (videoEncoder.encodeQueueSize >= ENCODE_QUEUE_LIMIT) {
        // Left out BEFORE the encoder: no later picture refers to it.
        videoSkipped += 1;
      } else {
        const frame = new VideoFrame(canvas, { timestamp: tick.timestampMicros });
        try {
          videoEncoder.encode(frame, { keyFrame: keyframeDue });
          keyframeDue = false;
        } finally {
          frame.close();
        }
      }
    }
    const skewMs = Math.abs(tick.timestampMicros - lastAudioPtsMicros) / 1000;
    if (skewMs > maxAvSkewMs) maxAvSkewMs = skewMs;
    const driftMs = Math.abs(
      performance.now() - startedAt - (framesRendered * 1000) / AUDIO_SAMPLE_RATE,
    );
    if (driftMs > maxWallDriftMs) maxWallDriftMs = driftMs;
    // S18 — the hop that was missing. Everything above this line encodes; this
    // is what sends.
    flushMedia();
    ticksSinceStats += 1;
    if (ticksSinceStats >= STATS_INTERVAL_TICKS) {
      ticksSinceStats = 0;
      postStats();
    }
  });
}

let packer = makePacker();
let clock = makeClock();

function makeTimeline() {
  return createProgrammeTimeline({
    startedAtMs: performance.now(),
    write: (planar, position) => {
      framesRendered = position;
      packer.push(planar);
      clock.advance(position);
    },
    skip: (packets, position) => {
      framesRendered = position;
      packer.skip(packets);
      clock.advance(position);
    },
  });
}
let timeline = makeTimeline();
let idleTimer: ReturnType<typeof setInterval> | null = null;
/** Which `start` this is; an answer that comes after a stop belongs to nobody. */
let started = 0;

/**
 * Rebuild the audio pipeline. `createProgramCanvas` terminates the worker on stop and builds a
 * new one on start, so a second `start` on the SAME worker cannot happen through its public
 * API — but the clock and the packer both carry monotonic counters, and a reused worker with a
 * stale `lastSlot` would sit silent until the new context caught up to the old one's frame
 * count. Rebuilding costs two allocations and removes the trap.
 */
function resetAudio(): void {
  framesRendered = 0;
  audioQuanta = 0;
  audioChunks = 0;
  lastAudioPtsMicros = 0;
  maxAvSkewMs = 0;
  maxWallDriftMs = 0;
  ascReady = false;
  ticksSinceStats = 0;
  packer = makePacker();
  clock = makeClock();
  timeline = makeTimeline();
  videoTickIndex = 0;
  videoBytes = 0;
  avccReady = false;
  videoLate = 0;
  videoSkipped = 0;
  keyframeDue = false;
  audioRing = createChunkRing(470);
  audioSeq = 0;
  videoRing = createChunkRing(180);
  videoSink = makeVideoSink();
}

/** One quantum off the audio thread, onto the timeline: packed, and the clock moved on by it. */
function onQuantum(currentFrame: number, frames: Float32Array): void {
  if (!running) return;
  audioQuanta += 1;
  timeline.quantum(currentFrame, frames, performance.now());
}

function linkAudio(port: MessagePort): void {
  audioPort?.close();
  audioPort = port;
  port.onmessage = (ev: MessageEvent<{ type: string; currentFrame: number; frames: Float32Array }>) => {
    if (ev.data?.type === 'quantum') onQuantum(ev.data.currentFrame, ev.data.frames);
  };
  port.start();
}

/** One reader per slot; replacing a track cancels the old reader first. */
const readers: Record<VideoSlot, { cancel: () => void } | null> = { primary: null, secondary: null };

function attachReadable(slot: VideoSlot, readable: ReadableStream<VideoFrame>): void {
  detachSlot(slot);
  const reader = readable.getReader();
  let cancelled = false;
  readers[slot] = {
    cancel: () => {
      cancelled = true;
      void reader.cancel().catch(() => {});
    },
  };
  void (async () => {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done || cancelled) {
          if (value) value.close();
          break;
        }
        // Hand the frame straight to the compositor; it closes the one it replaces.
        compositor.pushVideoFrame(slot, value);
      }
    } catch (err) {
      if (!cancelled) {
        scope.postMessage({
          type: 'error',
          where: `read:${slot}`,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }
  })();
}

function detachSlot(slot: VideoSlot): void {
  readers[slot]?.cancel();
  readers[slot] = null;
  compositor.resetSlot(slot);
}

function attachTrack(slot: VideoSlot, track: MediaStreamTrack): void {
  const Ctor = (globalThis as unknown as { MediaStreamTrackProcessor?: TrackProcessorCtor })
    .MediaStreamTrackProcessor;
  if (!Ctor) {
    scope.postMessage({
      type: 'error',
      where: `track:${slot}`,
      message: 'MediaStreamTrackProcessor is unavailable in this worker',
    });
    return;
  }
  attachReadable(slot, new Ctor({ track }).readable);
}

function postStats(): void {
  const c = compositor.stats();
  const k = clock.stats();
  const a = packer.stats();
  const v = videoSink.stats();
  const elapsedMs = performance.now() - startedAt;
  scope.postMessage({
    type: 'stats',
    stats: {
      frameCount: c.frameCount,
      repeatedCount: c.repeatedCount,
      maxGapTicks: k.maxGapTicks,
      maxGapMs: k.maxGapMs,
      maxGapAtMs: k.maxGapAtMs,
      longGaps: k.longGaps,
      elapsedMs,
      audioQuanta,
      audioPackets: a.packets,
      audioChunks,
      audioMs: k.mediaMs,
      maxAvSkewMs,
      maxWallDriftMs,
      ascReady,
      videoChunks: v.chunks,
      videoKeyframes: v.keyframes,
      avccReady,
      videoLate,
      videoSkipped,
      soundArrives: timeline.soundArrives(),
      silenceMs: timeline.filledMs(),
      lostMs: timeline.lostMs(),
      videoRingDrops: videoRing.stats().dropped,
      audioRingDrops: audioRing.stats().dropped,
      videoBytes,
      videoAvgKbps: elapsedMs > 0 ? (videoBytes * 8) / elapsedMs : 0,
    },
  });
}

scope.addEventListener('message', (ev) => {
  const msg = ev.data;
  switch (msg.type) {
    case 'start':
      startedAt = performance.now();
      running = true;
      started += 1;
      resetAudio();
      startEncoder();
      void startVideoEncoder();
      // Not the picture's clock: it writes silence while no sound comes (programme-timeline.ts).
      idleTimer = setInterval(() => running && timeline.idle(performance.now()), IDLE_EVERY_MS);
      return;
    case 'stop':
      running = false;
      if (idleTimer !== null) clearInterval(idleTimer);
      idleTimer = null;
      audioPort?.close();
      audioPort = null;
      // Flush THEN close: closing an encoder mid-flush drops the tail of the audio/video.
      const closing = encoder;
      encoder = null;
      void closing
        ?.flush()
        .catch(() => {})
        .finally(() => closeCodec(closing));
      const closingVideo = videoEncoder;
      videoEncoder = null;
      void closingVideo
        ?.flush()
        .catch(() => {})
        .finally(() => closeCodec(closingVideo));
      detachSlot('primary');
      detachSlot('secondary');
      compositor.dispose();
      return;
    case 'frame':
      compositor.setFrame(msg.frame);
      return;
    case 'air':
      compositor.setAir(msg.air);
      return;
    case 'overlays':
      overlaysState = {
        overlays: msg.overlays,
        assets: { qrSrc: msg.qrSrc, lowerThirdFallback: msg.lowerThirdFallback },
      };
      return;
    case 'track':
      if ('track' in msg) attachTrack(msg.slot, msg.track);
      else if (msg.readable) attachReadable(msg.slot, msg.readable);
      else detachSlot(msg.slot);
      return;
    case 'audio-link':
      linkAudio(msg.port);
      return;
  }
});

scope.postMessage({ type: 'ready' });
