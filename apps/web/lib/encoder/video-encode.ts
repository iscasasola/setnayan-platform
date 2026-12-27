/**
 * S4 · H.264 from the canvas, on the audio clock — pure control logic.
 *
 * Everything here is pure and tested in Node (`video-encode.test.ts`), same split as
 * audio-clock.ts / audio-packer.ts: this file decides WHAT to do, program-canvas.worker.ts
 * (untested — the only place `VideoEncoder`/`VideoFrame`/`OffscreenCanvas` are touched) does it.
 *
 * CONFIG. `hardwareAcceleration` is filled from S0-FINDING.md § 2.2, measured inside the real
 * Tauri webview: `'require-hardware'` is not even a member of the WebCodecs `HardwareAcceleration`
 * enum (https://www.w3.org/TR/webcodecs/ defines only `no-preference` / `prefer-hardware` /
 * `prefer-software`), so WebKit's `TypeError` on it is spec-conformant, not a bug to work around.
 * `'prefer-hardware'` is the only floor-safe value. `avc:{format:'avc'}` (length-prefixed AVCC,
 * not Annex B) is required, not a preference: `src-tauri/crates/encoder/src/contract.rs`'s
 * `ChunkKind::Video` doc is explicit that the wire format is "avcC (length-prefixed) form", and
 * only AVCC carries decoder config out-of-band in `decoderConfig.description` — Annex B has no
 * such side channel. Codec is Constrained Baseline (`avc1.42E01F`) because Windows' OpenH264
 * software fallback (S9's territory) supports nothing higher (README "OS floor").
 *
 * KEYFRAME CADENCE. Every 60 ticks = 2 s at the locked 30 fps (`PROGRAM_FPS` in audio-clock.ts) —
 * YouTube's own GOP target for live ingest.
 *
 * A LATE PICTURE IS KEPT. `videoPTS` and `audioPTS` both come off audio-clock.ts's ONE frame counter,
 * so a picture that leaves the encoder late still carries the right time, and RTMP orders each track by itself. Dropping
 * it (as this file did past 100 ms) broke every picture that refers to it, until the next keyframe: on a slow laptop, all
 * of them. What a slow laptop needs is fewer pictures BEFORE the encoder (`ENCODE_QUEUE_LIMIT`): one that was never
 * encoded breaks nothing. Late ones are counted (`isLate`) and shown.
 *
 * THE RING. A bounded, non-blocking store of encoded chunks. "S5 defines the drop policy" (S4
 * prompt) — this ring's drop-oldest-on-overflow is a placeholder so producer and counters exist;
 * S5 owns what actually happens when the IPC consumer falls behind the encoder.
 */

/** Constrained Baseline L3.1 — Windows' OpenH264 SW fallback ceiling (README "OS floor"). */
export const VIDEO_CODEC = 'avc1.42E01F';

export const VIDEO_WIDTH = 1280;
export const VIDEO_HEIGHT = 720;
export const VIDEO_BITRATE = 2_500_000;
export const VIDEO_FRAMERATE = 30;

/**
 * AAC-LC programme audio, bits per second — what `program-canvas.worker.ts` hands `AudioEncoder.configure()`.
 * Named here (it was a literal in the worker) so the venue connection check (`lib/venue-check.ts`) adds the
 * SAME number to `VIDEO_BITRATE` instead of retyping it.
 */
export const AUDIO_BITRATE = 128_000;

/** S0-FINDING.md § 2.2 — the only value this WebKit accepts without throwing. */
export const VIDEO_HARDWARE_ACCELERATION = 'prefer-hardware' as const;

/**
 * The `VideoEncoder.configure()` shape. `framerate` and `bitrate` are BOTH always present
 * (Safari 17.4 drops frames silently if `framerate` is omitted — S4 prompt) and `bitrateMode`
 * is `'constant'` (CBR — a live RTMP ingest, not a file export) — both asserted by
 * `video-encode.test.ts` so a later edit that drops either one goes red immediately.
 */
export const VIDEO_ENCODER_CONFIG: VideoEncoderConfig = {
  codec: VIDEO_CODEC,
  width: VIDEO_WIDTH,
  height: VIDEO_HEIGHT,
  bitrate: VIDEO_BITRATE,
  framerate: VIDEO_FRAMERATE,
  bitrateMode: 'constant',
  latencyMode: 'realtime',
  hardwareAcceleration: VIDEO_HARDWARE_ACCELERATION,
  avc: { format: 'avc' },
};

/**
 * What the encoder is asked for, best first. Chromium answers "no" to `prefer-hardware` on a computer without a hardware
 * H.264 encoder, so the second one lets the browser choose. Everything else is the same picture.
 */
export const VIDEO_ENCODER_CONFIGS: readonly VideoEncoderConfig[] = [
  VIDEO_ENCODER_CONFIG,
  { ...VIDEO_ENCODER_CONFIG, hardwareAcceleration: 'no-preference' },
];

/** The first one from `from` on that this browser supports; -1: none. A refusal by exception counts as a no. */
export async function firstSupportedConfig(
  isSupported: (config: VideoEncoderConfig) => Promise<boolean>,
  from = 0,
): Promise<number> {
  for (let i = from; i < VIDEO_ENCODER_CONFIGS.length; i += 1) {
    if (await isSupported(VIDEO_ENCODER_CONFIGS[i]!).catch(() => false)) return i;
  }
  return -1;
}

/**
 * Pictures waiting in the encoder. At this many (one second, about 40 MB of them) the next one is left out. Fewer would
 * lose pictures whenever the page is busy for a moment, which the encoder catches up with by itself.
 */
export const ENCODE_QUEUE_LIMIT = 30;

/** YouTube's 2 s GOP at 30 fps. */
export const KEYFRAME_INTERVAL_TICKS = 60;

/** Whether the tick at this (0-based, monotonic) index must be forced to a keyframe. */
export function isKeyframeTick(tickIndex: number): boolean {
  return tickIndex % KEYFRAME_INTERVAL_TICKS === 0;
}

/** A picture that leaves the encoder this far behind the sound counts as late. An encoder's own delay is far below it. */
export const LATE_AFTER_MS = 1_000;

export function isLate(videoTsMicros: number, audioTsMicros: number): boolean {
  return audioTsMicros - videoTsMicros > LATE_AFTER_MS * 1_000;
}

/* ── config capture (the AVCDecoderConfigurationRecord) ────────────────────────────────── */

/** The slice of `EncodedVideoChunk` this module needs — real in the worker, synthetic in tests. */
export type VideoChunkLike = {
  type: 'key' | 'delta';
  timestamp: number;
  byteLength: number;
  copyTo(dest: BufferSource): void;
};

export type VideoChunkMetadataLike = {
  /** `AllowSharedBufferSource`, matching the real `EncodedVideoChunkMetadata` DOM type — a
   *  `SharedArrayBuffer` is never actually produced here (nothing in this pipeline shares one),
   *  but the real callback's metadata type allows it, so this one must too. */
  decoderConfig?: { description?: AllowSharedBufferSource };
};

export type RingEntry = {
  keyframe: boolean;
  timestampMicros: number;
  seq: number;
  data: Uint8Array;
};

/** Copies into a fresh, non-shared `ArrayBuffer` — `Uint8Array.prototype.slice()` always
 *  allocates a plain `ArrayBuffer` by spec, even when the source view was over a
 *  `SharedArrayBuffer`, which is what makes the result safe to transfer in `postMessage`. */
function toArrayBuffer(source: AllowSharedBufferSource): ArrayBuffer {
  const view = ArrayBuffer.isView(source)
    ? new Uint8Array(source.buffer, source.byteOffset, source.byteLength)
    : new Uint8Array(source);
  return view.slice().buffer;
}

export type VideoEncodeSink = {
  /**
   * ORDER IS THE CONTRACT: within one call, if this chunk carries the config (only ever the
   * first chunk — WebCodecs emits `decoderConfig` once, on the first output), `onConfig` fires
   * BEFORE `onChunk`. A consumer that ships chunks to the wire the instant `onChunk` fires must
   * never be able to observe media before the config that decodes it — see the "released before
   * config" guard in video-encode.test.ts.
   */
  handle(chunk: VideoChunkLike, metadata: VideoChunkMetadataLike | undefined): void;
  stats(): { chunks: number; keyframes: number; configCaptured: boolean };
};

export function createVideoEncodeSink(callbacks: {
  onConfig: (description: ArrayBuffer) => void;
  onChunk: (entry: RingEntry) => void;
}): VideoEncodeSink {
  let configCaptured = false;
  let seq = 0;
  let chunks = 0;
  let keyframes = 0;
  return {
    handle(chunk, metadata) {
      const description = metadata?.decoderConfig?.description;
      if (!configCaptured && description) {
        configCaptured = true;
        callbacks.onConfig(toArrayBuffer(description));
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      chunks += 1;
      if (chunk.type === 'key') keyframes += 1;
      callbacks.onChunk({
        keyframe: chunk.type === 'key',
        timestampMicros: chunk.timestamp,
        seq: seq++,
        data,
      });
    },
    stats: () => ({ chunks, keyframes, configCaptured }),
  };
}

/* ── the bounded ring ───────────────────────────────────────────────────────────────────── */

export type ChunkRing = {
  /** Never blocks, never awaits a consumer. Drops the OLDEST entry on overflow (placeholder —
   *  S5 owns the real policy) and counts every drop. */
  push(entry: RingEntry): void;
  drain(): RingEntry[];
  stats(): { size: number; capacity: number; pushed: number; dropped: number };
};

export function createChunkRing(capacity: number): ChunkRing {
  if (!Number.isInteger(capacity) || capacity < 1) {
    throw new Error(`video-encode: ring capacity must be a positive integer, got ${capacity}`);
  }
  const buf: RingEntry[] = [];
  let pushed = 0;
  let dropped = 0;
  return {
    push(entry) {
      pushed += 1;
      if (buf.length >= capacity) {
        buf.shift();
        dropped += 1;
      }
      buf.push(entry);
    },
    drain() {
      return buf.splice(0, buf.length);
    },
    stats: () => ({ size: buf.length, capacity, pushed, dropped }),
  };
}

/* ── S18 · the drain, on its way to the page ─────────────────────────────────────────────── */

/**
 * One encoded access unit crossing to the page. `data` is the entry's own
 * `ArrayBuffer`, TRANSFERRED rather than copied — see `drainToWire`.
 */
export type MediaChunkWire = {
  keyframe: boolean;
  timestampMicros: number;
  seq: number;
  data: ArrayBuffer;
};

/**
 * Empty both rings into the shape `postMessage` sends, plus the transfer list
 * that keeps it zero-copy.
 *
 * LIVES HERE, NOT IN THE WORKER, FOR ONE REASON: the worker module touches
 * `self`, `OffscreenCanvas` and `postMessage` at import time, so nothing inside
 * it can be unit-tested in Node. This is the part with decisions in it — does a
 * quiet tick send anything, are the rings actually emptied, does every buffer
 * reach the transfer list — so it belongs where those decisions can be broken
 * in a test and seen to fail.
 *
 * Returns `null` when both rings are empty: an empty `media` message every
 * 33 ms costs an IPC hop and a structured clone to say "no news".
 */
export function drainToWire(
  videoRing: Pick<ChunkRing, 'drain'>,
  audioRing: Pick<ChunkRing, 'drain'>,
): { video: MediaChunkWire[]; audio: MediaChunkWire[]; transfer: ArrayBuffer[] } | null {
  const video = videoRing.drain();
  const audio = audioRing.drain();
  if (video.length === 0 && audio.length === 0) return null;
  const wire = (entry: RingEntry): MediaChunkWire => ({
    keyframe: entry.keyframe,
    timestampMicros: entry.timestampMicros,
    seq: entry.seq,
    // `.buffer` is the whole allocation and every entry owns a fresh one (the
    // encode sink allocates per chunk), so this is exact — not a view into a
    // shared arena that would transfer more than it should.
    data: entry.data.buffer as ArrayBuffer,
  });
  const videoWire = video.map(wire);
  const audioWire = audio.map(wire);
  return {
    video: videoWire,
    audio: audioWire,
    // EVERY buffer, or the ones left out are structured-cloned instead —
    // silently, at 30 frames a second.
    transfer: [...videoWire, ...audioWire].map((chunk) => chunk.data),
  };
}
