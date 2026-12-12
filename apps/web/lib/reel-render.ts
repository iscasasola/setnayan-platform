// Shared client-side reel render engine.
//
// (Formerly lib/patiktok-render.ts — renamed at the 2026-06-29 Patiktok
// retirement to a product-neutral name. Patiktok was UN-RETIRED 2026-07-01
// (PR #2464) and again renders through this engine; Guest Stories — the free,
// photo-driven personal-reel tier — also renders through it. So this generic
// 9:16 reel encoder is the shared client renderer for BOTH.)
//
// Render host (owner-locked 2026-06-18): CLIENT-SIDE, ₱0 server compute. The
// couple browser stitches the captured clips/photos into a 9:16 MP4 and uploads
// the finished file to R2. There is NO server ffmpeg/Remotion.
//
// Two paths:
//   • PRIMARY — WebCodecs `VideoEncoder` feeding `mp4-muxer` (clean H.264 MP4,
//     deterministic, faster-than-realtime). Used when WebCodecs is available
//     AND a hardware/software AVC config is supported.
//   • FALLBACK — `MediaRecorder` over `canvas.captureStream()` (real-time;
//     webm on most browsers). Used when WebCodecs/AVC isn't available.
//
// Both composite each source clip cover-fit onto a 1080×1920 canvas with a
// light template overlay. Music is an optional seam: when a `musicUrl` is
// present (the couple's Pakanta song, selected in #2057) the renderer mixes it
// into the output so the reel plays audio. Audio mixing only works on the
// MediaRecorder path (it muxes an audio MediaStreamTrack alongside the canvas
// video track into one webm/opus blob), so the entry point PREFERS that path
// whenever a track URL is present. The WebCodecs path stays video-only for now
// (adding an AudioEncoder + audio track to mp4-muxer is a follow-up — see the
// note on renderWithWebCodecs). When `musicUrl` is null, both paths behave
// exactly as before and the reel renders silent.
//
// CORS: the music is a presigned R2 URL fetched cross-origin. It's loaded with
// `crossOrigin='anonymous'` (and the AudioContext decode goes through a CORS
// fetch) so the captured MediaStream stays untainted. If the music fails to
// fetch/decode (CORS or load error), we FALL BACK to a silent render — a reel
// is never failed over its backing track.
//
// IMPORTANT: decoding the clip <video> onto the canvas requires R2 to send
// CORS headers (the clips are fetched cross-origin via presigned URLs). Without
// CORS the canvas taints and VideoFrame()/encode throws SecurityError. R2 CORS
// is the owner action gating this end to end — same gate as PR2's upload.

import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { BeatGrid } from './stories-templates';
import {
  cameraAt,
  beatPunchAtDownbeats,
  resolveFocus,
  type CameraMove,
  type Transform,
  type Focus,
} from './stories-camera-move';

/**
 * One render source. Historically every source was a booth CLIP (a short
 * <video>); Guest Stories (the free, photo-driven tier) adds still PHOTOS,
 * which paint a frozen <img> for the slot's whole span instead of seeking a
 * video. `kind` defaults to `'clip'` so every existing caller (the Patiktok
 * booth) keeps working untouched.
 */
export type RenderClip = {
  clipId: string;
  url: string;
  durationSec: number | null;
  /** 'clip' = moving <video> (default), 'photo' = still <img>. */
  kind?: 'clip' | 'photo';
  /**
   * Optional virtual camera move for a PHOTO (§16.9) — a deterministic
   * push-in / pan / roll / orbit-feel applied across the slot so the still
   * reads as filmed. Ignored for clips (they already move). ₱0 per render.
   */
  cameraMove?: CameraMove;
  /**
   * Tier 2 — normalized subject center (0–1) from a detector at ingest, if
   * available. When `cameraMove.auto_reframe` is on, the zoom converges here so
   * the subject stays framed. Null/absent → a portrait-biased default.
   */
  subjectCenter?: Focus | null;
  /**
   * Tier 3 — URL of a grayscale DEPTH MAP for this photo (white = near, black =
   * far), produced once at ingest. When present, the render does a 2-layer
   * 2.5D parallax (near layer moves more than far) for the "orbit" depth. Absent
   * → a flat rigid move. Generating the map is the owner-infra model step.
   */
  depthUrl?: string | null;
};

export type RenderTemplate = {
  slug: string;
  name: string;
  palette: readonly [string, string, string, string];
  /**
   * Footer wordmark baked into the bottom scrim. Defaults to the plain
   * 'Setnayan' mark; Guest Stories passes its own ('Stories · Setnayan').
   */
  footerLabel?: string;
  /**
   * A light PREVIEW mark burned into every frame (Patiktok, unpaid — owner
   * 2026-09-29: "yes use for free. but pay to save and share"). Set, the reel is
   * watchable but a screen recording of it is visibly not the product. Absent,
   * the frame is untouched — every other caller (thank-you, guest stories,
   * creator teaser) never sets it.
   */
  watermark?: string;
};

export type RenderResult = {
  blob: Blob;
  mimeType: 'video/mp4' | 'video/webm';
  width: number;
  height: number;
  durationSec: number;
  renderMode: 'client_webcodecs' | 'client_mediarecorder';
};

export type RenderOptions = {
  clips: RenderClip[];
  template: RenderTemplate;
  durationSec: number;
  musicUrl?: string | null;
  /**
   * The chosen music track's beat grid (the `beat_grid` JSONB on
   * `reel_music_tracks`). When present, cut points snap to the music's
   * beats so the montage hits the rhythm; when NULL/absent the renderer falls
   * back to the legacy EVEN split — behavior never regresses for a track that
   * hasn't been analyzed yet.
   */
  beatGrid?: BeatGrid | null;
  /**
   * Beats between cuts — 1 = cut on every beat (frenetic), 2 = every other,
   * 4 = roughly once per bar (calm). Mirrors a Stories template's
   * `beatsPerCut`. Only consulted when `beatGrid` is present. Defaults to 1.
   */
  beatsPerCut?: number;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
};

const OUT_W = 1080;
const OUT_H = 1920;
const FPS = 30;
const BITRATE = 6_000_000;

export function supportsWebCodecs(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { VideoEncoder?: unknown }).VideoEncoder !==
      'undefined' &&
    typeof (window as unknown as { VideoFrame?: unknown }).VideoFrame !==
      'undefined'
  );
}

/**
 * Should the renderer take the MediaRecorder path for these options?
 *
 * Audio mixing only works on the MediaRecorder path today, so a reel that has a
 * backing track (`musicUrl`) is steered there even when WebCodecs is available
 * — getting audio out matters more than the cleaner MP4. With no music, we keep
 * preferring the WebCodecs MP4 path. Pure + exported so it's unit-testable.
 */
export function shouldUseMediaRecorder(opts: {
  musicUrl?: string | null;
  webCodecsAvailable: boolean;
}): boolean {
  if (!opts.webCodecsAvailable) return true;
  // WebCodecs is available but it can't mux audio yet — fall back to
  // MediaRecorder so a reel with a song actually plays sound.
  return Boolean(opts.musicUrl);
}

/** Entry point. Picks the WebCodecs path when possible, else MediaRecorder. */
export async function renderReel(
  opts: RenderOptions,
): Promise<RenderResult> {
  if (!opts.clips.length) {
    throw new Error('No clips to render.');
  }
  const webCodecsAvailable = supportsWebCodecs();
  if (
    webCodecsAvailable &&
    !shouldUseMediaRecorder({ musicUrl: opts.musicUrl, webCodecsAvailable })
  ) {
    const config = await pickAvcConfig();
    if (config) return renderWithWebCodecs(opts, config);
  }
  return renderWithMediaRecorder(opts);
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

function makeCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = OUT_W;
  canvas.height = OUT_H;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  return { canvas, ctx };
}

function loadVideo(url: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const onReady = () => {
      cleanup();
      resolve(video);
    };
    const onError = () =>
      reject(new Error('Could not load a booth clip (check R2 CORS).'));
    const cleanup = () => {
      video.removeEventListener('loadeddata', onReady);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('loadeddata', onReady, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.src = url;
  });
}

/** Load a still photo for a Guest Stories slot (cross-origin, CORS-safe). */
function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error('Could not load a tagged photo (check R2 CORS).'));
    img.src = url;
  });
}

function destroyVideo(video: HTMLVideoElement) {
  try {
    video.pause();
    video.removeAttribute('src');
    video.load();
  } catch {
    /* best-effort */
  }
}

function seekTo(video: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve) => {
    const target = Math.max(0, t);
    if (Math.abs(video.currentTime - target) < 1e-3) {
      resolve();
      return;
    }
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener('seeked', done);
      resolve();
    };
    video.addEventListener('seeked', done, { once: true });
    // Safety net: some codecs don't fire 'seeked' on tiny deltas.
    setTimeout(done, 400);
    video.currentTime = target;
  });
}

function effectiveDuration(video: HTMLVideoElement, fallbackSec: number | null): number {
  if (Number.isFinite(video.duration) && video.duration > 0) return video.duration;
  if (fallbackSec && fallbackSec > 0) return fallbackSec;
  return 2;
}

/** Even frame split across clips; remainder goes to the earlier clips. */
export function splitFrames(total: number, parts: number): number[] {
  if (parts <= 0) return [];
  const base = Math.floor(total / parts);
  const rem = total - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < rem ? 1 : 0));
}

/**
 * Hard ceiling on any single CLIP slot, in seconds.
 *
 * Raised 5 → 10 (2026-07-22) after clip capture moved to a 10s/7-point currency
 * (#3501): a guest can now record up to 10s, so the reel must be able to PLAY up
 * to 10s of that footage at 1×. This is a per-slot ceiling, NOT the reel budget
 * — the reel is still 1–30s total (see {@link buildBeatSchedule}). 10 clips ×
 * 10s would be 100s, far past the 30s cap, so the scheduler budgets the WHOLE
 * reel to `totalSec` and each clip gets `min(this ceiling, its footage length,
 * its fair share of the budget)`. Many clips → each gets a smaller share;
 * few clips → each can stretch toward 10s.
 */
const CLIP_SLOT_MAX_SEC = 10;

/**
 * Ceiling (seconds) for ONE render source's slot, used by both render paths to
 * feed `buildBeatSchedule({ slotMaxSec })`:
 *   • photo → ∞ (a still holds any length),
 *   • clip  → min({@link CLIP_SLOT_MAX_SEC}, its own footage length when known),
 *     so a short clip never wins a slot it can't fill at 1× (which would leave a
 *     frozen tail on both paths). Footage length unknown (null) → the flat 10s
 *     ceiling; the render loop's own duration clamp bounds playback either way.
 */
export function clipSlotCeilingSec(source: RenderClip): number {
  if ((source.kind ?? 'clip') === 'photo') {
    // A still normally holds any length (∞) — that is what lets photos absorb
    // the remainder so the reel sums to exactly totalSec.
    //
    // 🚨 BUT AN ∞ CEILING ON THE **LAST** SOURCE IS A TRAP. buildBeatSchedule
    // gives the final source everything left ("Last source fills to the end"),
    // and the montage callers append a rigid "Made with Setnayan" END CARD as
    // that final photo. At 6s the card took ~2.5s and nobody noticed. Raise the
    // target to 30s and the card takes ~27s: three seconds of wedding, then
    // half a minute of a logo — at exactly the right total duration, with no
    // error anywhere. A caller can now pin such a slot by giving the PHOTO an
    // explicit `durationSec`.
    //
    // Behaviour-preserving: every existing photo caller passes
    // `durationSec: null` (verified across the repo), so this branch is opt-in
    // and no shipped film re-cuts.
    const fixed = source.durationSec;
    return fixed && fixed > 0 ? fixed : Infinity;
  }
  const dur = source.durationSec;
  return dur && dur > 0 ? Math.min(CLIP_SLOT_MAX_SEC, dur) : CLIP_SLOT_MAX_SEC;
}

/**
 * Per-source duration schedule (SECONDS), beat-aware and total-budgeted.
 *
 * Walks the track's beat onsets with a `beatsPerCut` stride and assigns one
 * source per cut, so each source's on-screen span is a run of beats — cuts land
 * on the rhythm. Each source's span is clamped to its CEILING: a clip is capped
 * at {@link CLIP_SLOT_MAX_SEC} (and, when the caller passes `slotMaxSec`, at its
 * own footage length so a short clip never wins a slot it can't fill at 1×); a
 * photo is uncapped (a still holds any length). The returned spans sum to
 * `totalSec` whenever the reel has at least one uncapped (photo) source to
 * absorb the remainder; an all-clips reel with too little footage ends a touch
 * short rather than fast-motioning to fill the target.
 *
 * BUDGET, not just a cap: because the spans are derived from `totalSec` and then
 * capped, the SUM never exceeds the reel's chosen length. Bumping the clip
 * ceiling to 10s therefore cannot blow past 30s — with many clips each still
 * only gets `totalSec / n` (their fair share); the 10s ceiling only bites when
 * few clips compete for a long reel.
 *
 * Falls back to an EVEN split (every source gets `totalSec / n`, then capped)
 * when there's no usable beat grid — so a NULL `beat_grid` reproduces the legacy
 * behavior exactly.
 *
 * Pure + exported so the scheduler is unit-testable in Node (no DOM/canvas).
 *
 * @param totalSec  Target reel length, seconds (the whole budget; 1–30).
 * @param kinds     Per-source media kind, in order ('clip' | 'photo').
 * @param opts      `beatGrid` (nullable) + `beatsPerCut` (default 1) +
 *                  `slotMaxSec` (per-source ceiling, seconds — clips should pass
 *                  `min(CLIP_SLOT_MAX_SEC, footageSec)`) + `minSlotSec` (per-slot
 *                  FLOOR; default 0 — dormant, no template ships one, see note).
 */
export function buildBeatSchedule(
  totalSec: number,
  kinds: ReadonlyArray<'clip' | 'photo'>,
  opts: {
    beatGrid?: BeatGrid | null;
    beatsPerCut?: number;
    /**
     * Per-source slot CEILING (seconds), in `kinds` order. Lets a caller cap a
     * clip slot at the clip's own footage length so budget isn't wasted on a
     * slot it can't fill at 1×. Omit an entry (or pass a non-finite value) to
     * use the default ceiling: {@link CLIP_SLOT_MAX_SEC} for a clip, ∞ for a
     * photo (a still holds any length).
     */
    slotMaxSec?: ReadonlyArray<number>;
    /**
     * Per-slot FLOOR (seconds; default 0 = no floor). When a template declares a
     * minimum slot duration, pass it here: the scheduler raises each slot to the
     * floor, borrowing from larger slots, and DROPS trailing slots that no
     * longer fit the budget (`floor(totalSec / minSlotSec)` slots max).
     *
     * NOTE (2026-07-22): NO template in the corpus declares a minimum-slot
     * duration today — there is no such field on `RenderTemplate`, `Stories
     * Template`, or the external `/template_library/*.json` manifests. This
     * parameter makes the pure scheduler READY to honor a floor without faking a
     * manifest value; wiring a real per-template floor needs an owner decision on
     * the schema field + an under-run policy (drop-slot / swap-template / error).
     */
    minSlotSec?: number;
  } = {},
): number[] {
  const n = kinds.length;
  if (n === 0 || totalSec <= 0) return [];

  // Per-source ceiling: explicit `slotMaxSec` wins; else clip → CLIP_SLOT_MAX_SEC,
  // photo → ∞ (uncapped).
  const ceilAt = (i: number): number => {
    const provided = opts.slotMaxSec?.[i];
    if (provided != null && Number.isFinite(provided) && provided >= 0) return provided;
    return kinds[i] === 'clip' ? CLIP_SLOT_MAX_SEC : Infinity;
  };
  const cap = (i: number, span: number) => Math.min(span, ceilAt(i));
  const finish = (spans: number[]): number[] =>
    applyMinFloor(normalizeToTotal(spans, totalSec, ceilAt), totalSec, opts.minSlotSec ?? 0);

  const evenFallback = (): number[] => {
    const each = totalSec / n;
    const out = kinds.map((_, i) => cap(i, each));
    // Make the spans cover exactly [0, totalSec]: stretch the LAST uncapped span
    // to absorb the rounding/cap remainder (a photo can grow; a capped clip
    // can't, so a residual tail just means the previous frame holds).
    return finish(out);
  };

  const grid = opts.beatGrid;
  const beats = grid?.beats;
  if (!beats || beats.length < 2) return evenFallback();

  const stride = Math.max(1, Math.round(opts.beatsPerCut ?? 1));
  const sorted = [...beats].filter((b) => Number.isFinite(b) && b >= 0).sort((a, b) => a - b);
  if (sorted.length < 2) return evenFallback();

  // Re-base so the first usable beat is t=0 of the reel, then keep beats inside
  // the reel window.
  const t0 = sorted[0]!;
  const rel = sorted.map((b) => b - t0).filter((b) => b <= totalSec + 1e-6);
  if (rel.length < 2) return evenFallback();

  const spans: number[] = [];
  let cursor = 0;
  let beatIdx = 0;
  for (let i = 0; i < n; i++) {
    const isLast = i === n - 1;
    if (isLast) {
      // Last source fills to the end so the reel is exactly totalSec.
      spans.push(cap(i, totalSec - cursor));
      break;
    }
    // Next cut = `stride` beats ahead of the current beat onset.
    const nextIdx = Math.min(beatIdx + stride, rel.length - 1);
    let cutAt = rel[nextIdx]!;
    // Guard against a stalled cursor (duplicate/degenerate beats): always move
    // forward by at least one beat's worth, else evenly.
    if (cutAt <= cursor + 1e-3) cutAt = cursor + totalSec / n;
    cutAt = Math.min(cutAt, totalSec);
    spans.push(cap(i, cutAt - cursor));
    cursor = cutAt;
    beatIdx = nextIdx;
    if (cursor >= totalSec - 1e-3) {
      // Beats ran out before all sources placed — even-split the rest.
      const remaining = n - spans.length;
      if (remaining > 0) {
        const tail = Math.max(0, totalSec - cursor);
        const each = remaining > 0 ? tail / remaining : 0;
        for (let j = i + 1; j < n; j++) spans.push(cap(j, each));
      }
      break;
    }
  }
  return finish(spans);
}

/**
 * Stretch/scale a span list so it sums to `totalSec`, WITHOUT ever pushing a
 * span past its own ceiling ({@link ceilAt}).
 *
 * Positive residual is poured first onto an UNCAPPED (photo, ∞ ceiling) span,
 * then onto bounded (clip) spans only up to each one's headroom under its
 * ceiling. If no headroom remains, the residual is intentionally left UNFILLED:
 * a clip slot's footage/10s ceiling outranks hitting the exact target duration,
 * so an all-clips reel with too little footage just ends a touch short rather
 * than fast-motioning. Negative residual (cap math overshot) trims the longest
 * span. Keeps every span ≥ 0.
 *
 * @param ceilAt Per-index ceiling in seconds (∞ = uncapped, e.g. a photo).
 */
function normalizeToTotal(
  spans: number[],
  totalSec: number,
  ceilAt: (i: number) => number,
): number[] {
  const out = spans.map((s) => Math.max(0, s));
  const sum = out.reduce((a, b) => a + b, 0);
  let residual = totalSec - sum;
  if (Math.abs(residual) < 1e-3) return out;

  if (residual > 0) {
    // Pass 1 — the first uncapped (∞-ceiling / photo) span absorbs residual
    // freely, so a reel with any photo lands exactly on totalSec.
    for (let i = 0; i < out.length && residual > 1e-6; i++) {
      if (!Number.isFinite(ceilAt(i))) {
        out[i] = (out[i] ?? 0) + residual;
        residual = 0;
        break;
      }
    }
    // Pass 2 — bounded (clip) spans take residual only up to their headroom.
    for (let i = 0; i < out.length && residual > 1e-6; i++) {
      const headroom = Math.max(0, ceilAt(i) - (out[i] ?? 0));
      if (!Number.isFinite(headroom)) continue; // already handled in pass 1
      const give = Math.min(headroom, residual);
      out[i] = (out[i] ?? 0) + give;
      residual -= give;
    }
    // Any remaining residual is dropped — the per-slot ceiling wins over exact
    // duration.
  } else {
    // Over-allocated (cap math overshot) — trim the longest span down.
    let longest = 0;
    for (let i = 1; i < out.length; i++) if ((out[i] ?? 0) > (out[longest] ?? 0)) longest = i;
    out[longest] = Math.max(0, (out[longest] ?? 0) + residual);
  }
  return out;
}

/**
 * Honor a per-slot minimum (FLOOR), seconds. No-op when `minSec <= 0` (the
 * default — no template ships a floor today, see {@link buildBeatSchedule}).
 *
 * Guarantees every non-zero slot is ≥ `minSec`: sub-floor slots are raised by
 * borrowing from the largest slots (never taking a donor below the floor). When
 * more slots exist than the budget can seat at the floor
 * (`n · minSec > totalSec`), the TRAILING slots are dropped to 0 — the render
 * loop skips a 0-length source. Best-effort: it never grows the total beyond
 * `totalSec` by more than borrow rounding, and may end the reel a touch short
 * when floors force it. Deterministic; keeps every span ≥ 0.
 */
function applyMinFloor(spans: number[], totalSec: number, minSec: number): number[] {
  if (!(minSec > 0)) return spans;
  const out = spans.map((s) => Math.max(0, s));
  const maxSlots = Math.max(0, Math.floor(totalSec / minSec + 1e-9));
  const active = out.map((s, i) => (s > 1e-6 ? i : -1)).filter((i) => i >= 0);
  // Drop trailing slots that can't be seated at the floor.
  while (active.length > maxSlots) out[active.pop()!] = 0;
  // Raise any surviving sub-floor slot to the floor, borrowing from the largest.
  for (const i of active) {
    if ((out[i] ?? 0) >= minSec - 1e-9) continue;
    let need = minSec - (out[i] ?? 0);
    const donors = active
      .filter((d) => d !== i)
      .sort((a, b) => (out[b] ?? 0) - (out[a] ?? 0));
    for (const d of donors) {
      if (need <= 1e-9) break;
      const avail = (out[d] ?? 0) - minSec;
      if (avail <= 1e-9) continue;
      const take = Math.min(avail, need);
      out[d] = (out[d] ?? 0) - take;
      out[i] = (out[i] ?? 0) + take;
      need -= take;
    }
    // No donor headroom left (all at the floor) — pull the remainder up; the
    // reel total dips slightly below target so the floor still holds.
    if (need > 1e-9) out[i] = (out[i] ?? 0) + need;
  }
  return out;
}

/**
 * Convert a per-source SECONDS schedule into a per-source UNIT count (frames or
 * milliseconds), preserving the exact `totalUnits` (remainder rides the largest
 * spans). Used by both render paths so the beat schedule maps cleanly onto the
 * frame loop (WebCodecs) or the wall-clock loop (MediaRecorder).
 */
export function spansToUnits(spans: number[], totalUnits: number): number[] {
  const total = spans.reduce((a, b) => a + b, 0);
  if (total <= 0 || spans.length === 0) return splitFrames(totalUnits, Math.max(1, spans.length));
  const raw = spans.map((s) => (s / total) * totalUnits);
  const floored = raw.map((r) => Math.floor(r));
  let used = floored.reduce((a, b) => a + b, 0);
  let leftover = totalUnits - used;
  // Hand the leftover units to the sources with the largest fractional parts.
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac);
  for (const { i } of order) {
    if (leftover <= 0) break;
    floored[i] = (floored[i] ?? 0) + 1;
    leftover--;
  }
  return floored;
}

// The camera-move engine's translate units are tuned against a 360×640 frame
// (the §16.9 preview viewBox); scale them to the real output dimensions.
const MOVE_TX_BASE = 360;
const MOVE_TY_BASE = 640;

/**
 * Auto-reframe focal, CLAMPED to the band the overscan can actually cover for
 * THIS move (audit #3 — "off-center focal breaks no-edge-reveal").
 *
 * Geometry: `withCamera` scales the cover image by `move.scale` about the focal,
 * then pans by `move.tx/ty`. The overscan headroom on a side is (distance of the
 * focal from that edge) × (scale − 1). A pan of `tN = tx/MOVE_TX_BASE` (fraction
 * of width) is covered only if the focal sits ≥ `tN/(scale−1)` in from each edge.
 * At the centered focal the headroom exactly equals the max pan (why the audit
 * measured ~87px reveal at the extreme); an off-center `subjectCenter` near an
 * edge pulls the image edge inside the frame → dark backdrop strip.
 *
 * We sample this move's own envelope (so push/pull — no pan — keep FULL reframe,
 * and pans tighten exactly as much as their amplitude needs) and clamp the focal
 * into `[m, 1−m]` per axis. Conservative: ignores the beat-punch zoom (only adds
 * headroom) — but does NOT account for the Tier-3 near-layer 1.6× pan
 * amplification (depth is dormant; revisit when parallax ships).
 *
 * Tradeoff for Vids AI: stronger reframe on big pans needs more `BASE_OVERSCAN`,
 * not a looser clamp — that's an aesthetic call. This only prevents the bug.
 */
function safeFocal(move: CameraMove | undefined, subjectCenter?: Focus | null): Focus {
  const focal = resolveFocus(move, subjectCenter);
  if (!move) return focal;
  let maxTxN = 0;
  let maxTyN = 0;
  let minScale = Infinity;
  for (let p = 0; p <= 1.0001; p += 0.1) {
    const t = cameraAt(move, p);
    maxTxN = Math.max(maxTxN, Math.abs(t.tx) / MOVE_TX_BASE);
    maxTyN = Math.max(maxTyN, Math.abs(t.ty) / MOVE_TY_BASE);
    minScale = Math.min(minScale, t.scale);
  }
  const z = Math.max(1e-3, minScale - 1);
  const mx = Math.min(0.5, maxTxN / z);
  const my = Math.min(0.5, maxTyN / z);
  return {
    x: Math.min(1 - mx, Math.max(mx, focal.x)),
    y: Math.min(1 - my, Math.max(my, focal.y)),
  };
}

/** Apply a camera transform about a focal point, then run `paint`. */
function withCamera(
  ctx: CanvasRenderingContext2D,
  move: Transform | undefined,
  focal: Focus,
  paint: () => void,
) {
  if (!move) {
    paint();
    return;
  }
  const fx = focal.x * OUT_W;
  const fy = focal.y * OUT_H;
  const txPx = (move.tx / MOVE_TX_BASE) * OUT_W;
  const tyPx = (move.ty / MOVE_TY_BASE) * OUT_H;
  ctx.save();
  ctx.translate(fx + txPx, fy + tyPx);
  ctx.rotate((move.rot * Math.PI) / 180);
  ctx.scale(move.scale, move.scale);
  ctx.translate(-fx, -fy);
  paint();
  ctx.restore();
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement,
  template: RenderTemplate,
  move?: Transform,
  focal: Focus = { x: 0.5, y: 0.5 },
  nearLayer?: HTMLCanvasElement | null,
) {
  const [, , , dark] = template.palette;
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, OUT_W, OUT_H);
  const vw =
    source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const vh =
    source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!vw || !vh) return;
  const scale = Math.max(OUT_W / vw, OUT_H / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  // FAR layer: the full photo. The engine's overscan (scale ≥ 1.16) plus the
  // focal-point convergence keep pan/roll/zoom inside the frame.
  withCamera(ctx, move, focal, () => {
    ctx.drawImage(source, (OUT_W - dw) / 2, (OUT_H - dh) / 2, dw, dh);
  });
  // NEAR layer (Tier 3): the depth-masked foreground, moved MORE than the far
  // layer so foreground separates from background → 2.5D "orbit" depth.
  if (nearLayer && move) {
    const amp: Transform = {
      scale: 1 + (move.scale - 1) * 1.6,
      tx: move.tx * 1.6,
      ty: move.ty * 1.6,
      rot: move.rot,
    };
    withCamera(ctx, amp, focal, () => {
      ctx.drawImage(nearLayer, 0, 0);
    });
  }
}

/**
 * Tier 3 — build the depth-masked NEAR layer once per photo: the cover-fit photo
 * with per-pixel alpha taken from the depth map's luminance (white = near =
 * opaque, black = far = transparent). Returns an OUT-sized canvas the render
 * draws (shifted more than the far layer) for parallax. One O(pixels) pass at
 * photo load — never per frame.
 */
function buildNearLayer(
  image: HTMLImageElement,
  depth: HTMLImageElement,
): HTMLCanvasElement | null {
  const vw = image.naturalWidth;
  const vh = image.naturalHeight;
  if (!vw || !vh) return null;
  const cnv = document.createElement('canvas');
  cnv.width = OUT_W;
  cnv.height = OUT_H;
  const c = cnv.getContext('2d');
  if (!c) return null;
  const scale = Math.max(OUT_W / vw, OUT_H / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  c.drawImage(image, (OUT_W - dw) / 2, (OUT_H - dh) / 2, dw, dh);
  // Depth, cover-fit to the same frame.
  const dcnv = document.createElement('canvas');
  dcnv.width = OUT_W;
  dcnv.height = OUT_H;
  const dc = dcnv.getContext('2d');
  if (!dc) return null;
  const dscale = Math.max(OUT_W / depth.naturalWidth, OUT_H / depth.naturalHeight);
  const ddw = depth.naturalWidth * dscale;
  const ddh = depth.naturalHeight * dscale;
  dc.drawImage(depth, (OUT_W - ddw) / 2, (OUT_H - ddh) / 2, ddw, ddh);
  const img = c.getImageData(0, 0, OUT_W, OUT_H);
  const dep = dc.getImageData(0, 0, OUT_W, OUT_H).data;
  const px = img.data;
  for (let i = 0; i < px.length; i += 4) {
    // Rec.601 luminance of the depth map → alpha of the photo pixel.
    const lum = 0.299 * dep[i]! + 0.587 * dep[i + 1]! + 0.114 * dep[i + 2]!;
    px[i + 3] = lum;
  }
  c.putImageData(img, 0, 0);
  return cnv;
}

/**
 * Load + build the depth near-layer for a photo when it has a `depthUrl` and
 * parallax is requested. Returns null (flat move) when there's no depth map or
 * the depth image can't be read (e.g. CORS-tainted) — never throws.
 */
async function maybeBuildNearLayer(
  image: HTMLImageElement,
  source: RenderClip,
): Promise<HTMLCanvasElement | null> {
  const parallax = source.cameraMove?.parallax;
  if (!source.depthUrl || !parallax || parallax === 'none') return null;
  try {
    const depth = await loadImage(source.depthUrl);
    const layer = buildNearLayer(image, depth);
    depth.removeAttribute('src');
    return layer;
  } catch {
    return null;
  }
}

function drawOverlay(ctx: CanvasRenderingContext2D, template: RenderTemplate) {
  const [bg, a1, a2] = template.palette;
  // Top accent bar
  ctx.fillStyle = a1;
  ctx.fillRect(0, 0, OUT_W, 20);
  // Bottom scrim for legibility
  const grad = ctx.createLinearGradient(0, OUT_H - 280, 0, OUT_H);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, OUT_H - 280, OUT_W, 280);
  // Template name
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 58px ui-sans-serif, system-ui, -apple-system, sans-serif';
  ctx.fillText(template.name, OUT_W / 2, OUT_H - 132, OUT_W - 120);
  // Accent rule
  ctx.fillStyle = a2;
  ctx.fillRect(OUT_W / 2 - 84, OUT_H - 104, 168, 4);
  // Footer wordmark
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '500 30px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(template.footerLabel ?? 'Setnayan', OUT_W / 2, OUT_H - 56, OUT_W - 120);
  // Bottom palette ticks
  const tickW = OUT_W / 4;
  [bg, a1, a2].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(i * tickW, OUT_H - 8, tickW, 8);
  });
  if (template.watermark) drawWatermark(ctx, template.watermark);
}

/**
 * The PREVIEW mark: the word tiled on a diagonal at low opacity across the
 * whole frame (so no crop removes it), plus one legible band near the top.
 * Light enough to watch through; present in every frame of the file.
 */
export function drawWatermark(ctx: CanvasRenderingContext2D, text: string) {
  ctx.save();
  ctx.translate(OUT_W / 2, OUT_H / 2);
  ctx.rotate(-Math.PI / 6);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 64px ui-sans-serif, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let y = -OUT_H; y <= OUT_H; y += 300) {
    for (let x = -OUT_W; x <= OUT_W; x += 760) {
      ctx.fillText(text, x + ((y / 300) % 2 === 0 ? 0 : 380), y);
    }
  }
  ctx.restore();
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 60, OUT_W, 72);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '600 34px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(text, OUT_W / 2, 96, OUT_W - 80);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// WebCodecs path
// ---------------------------------------------------------------------------

type AvcConfig = { codec: string };

/**
 * The reel's own output — 1080×1920, 30 fps, 6 Mb/s. Exported so a test can hold it: the countdown video
 * (`renderPaintedVideo`) brings its own sizes and NEVER changes these.
 */
export const REEL_OUTPUT = Object.freeze({ width: OUT_W, height: OUT_H, fps: FPS, bitrate: BITRATE });

async function pickAvcConfig(
  // Defaults = the reel's own size, so every reel caller probes exactly as before.
  width: number = OUT_W,
  height: number = OUT_H,
  bitrate: number = BITRATE,
  framerate: number = FPS,
): Promise<AvcConfig | null> {
  // High/Main/Baseline @ level 4.0–4.2 — all cover 1080×1920@30 (and 1920×1080 / 1440×1080). Probe in
  // descending quality; the first the platform accepts wins.
  const codecs = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.42001f'];
  for (const codec of codecs) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate,
      });
      if (support.supported) return { codec };
    } catch {
      /* try next */
    }
  }
  return null;
}

// NOTE (audio follow-up): this path is VIDEO-ONLY. Mixing the backing track
// here would mean standing up a WebCodecs `AudioEncoder` (AAC/opus), decoding
// `musicUrl` to PCM, encoding it, and feeding `mp4-muxer`'s audio track — a
// substantial encoder/muxer change. Until then, `renderReel` steers any
// reel that has a `musicUrl` to the MediaRecorder path (see
// `shouldUseMediaRecorder`), which DOES mux audio. So a reel with a song never
// silently loses it just because WebCodecs was available.
async function renderWithWebCodecs(
  opts: RenderOptions,
  avc: AvcConfig,
): Promise<RenderResult> {
  const { clips, template, durationSec, onProgress, signal } = opts;
  const { canvas, ctx } = makeCanvas();

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width: OUT_W, height: OUT_H },
    fastStart: 'in-memory',
  });

  let encoderError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => {
      encoderError = e instanceof Error ? e : new Error(String(e));
    },
  });
  encoder.configure({
    codec: avc.codec,
    width: OUT_W,
    height: OUT_H,
    bitrate: BITRATE,
    framerate: FPS,
  });

  const totalFrames = Math.max(1, Math.round(durationSec * FPS));
  const kinds = clips.map((c) => c.kind ?? 'clip');
  const slotMaxSec = clips.map(clipSlotCeilingSec);
  // Beat-aware frame budget when a grid is present; even split otherwise. Each
  // clip slot is ceilinged at min(10s, its own footage) so budget isn't spent on
  // a slot it can't fill at 1×.
  const spans = buildBeatSchedule(durationSec, kinds, {
    beatGrid: opts.beatGrid,
    beatsPerCut: opts.beatsPerCut,
    slotMaxSec,
  });
  const perClip = spansToUnits(spans, totalFrames);
  const frameDurUs = Math.round(1_000_000 / FPS);
  const downbeats = opts.beatGrid?.downbeats ?? [];
  let frameIdx = 0;

  try {
    for (let ci = 0; ci < clips.length; ci++) {
      if (signal?.aborted) throw new DOMException('Render cancelled', 'AbortError');
      const n = perClip[ci] ?? 0;
      if (n === 0) continue;
      const source = clips[ci]!;
      if ((source.kind ?? 'clip') === 'photo') {
        // PHOTO slot — paint the still once per frame across its span (no seek).
        const img = await loadImage(source.url);
        const nearLayer = await maybeBuildNearLayer(img, source);
        const focal = safeFocal(source.cameraMove, source.subjectCenter);
        try {
          for (let f = 0; f < n; f++) {
            if (encoderError) throw encoderError;
            if (signal?.aborted) throw new DOMException('Render cancelled', 'AbortError');
            const p = n <= 1 ? 0 : f / (n - 1);
            const move = source.cameraMove ? cameraAt(source.cameraMove, p) : undefined;
            if (move) move.scale *= beatPunchAtDownbeats(frameIdx / FPS, downbeats);
            drawCover(ctx, img, template, move, focal, nearLayer);
            drawOverlay(ctx, template);
            const frame = new VideoFrame(canvas, {
              timestamp: frameIdx * frameDurUs,
              duration: frameDurUs,
            });
            encoder.encode(frame, { keyFrame: frameIdx % (FPS * 2) === 0 });
            frame.close();
            frameIdx++;
            if (frameIdx % 4 === 0) onProgress?.(Math.min(0.97, frameIdx / totalFrames));
            if (encoder.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 0));
          }
        } finally {
          img.removeAttribute('src');
        }
        continue;
      }
      const video = await loadVideo(source.url);
      try {
        const span = effectiveDuration(video, source.durationSec);
        // Play the clip at 1× REAL-TIME: output frame f (shown at t = f/FPS into
        // the slot) samples source time f/FPS, so a 10s clip in a 10s slot runs
        // 0→10s at natural speed — no fast-motion. When the slot is shorter than
        // the footage (many clips share the budget) it plays the first `n/FPS`
        // seconds at 1× (graceful early cut, not a speed-up); when the slot
        // outruns the footage, the last frame holds via the `maxT` clamp.
        const maxT = Math.max(0, span - 1e-3);
        for (let f = 0; f < n; f++) {
          if (encoderError) throw encoderError;
          if (signal?.aborted) throw new DOMException('Render cancelled', 'AbortError');
          const localT = Math.min(f / FPS, maxT);
          await seekTo(video, localT);
          drawCover(ctx, video, template);
          drawOverlay(ctx, template);
          const frame = new VideoFrame(canvas, {
            timestamp: frameIdx * frameDurUs,
            duration: frameDurUs,
          });
          encoder.encode(frame, { keyFrame: frameIdx % (FPS * 2) === 0 });
          frame.close();
          frameIdx++;
          if (frameIdx % 4 === 0) {
            onProgress?.(Math.min(0.97, frameIdx / totalFrames));
          }
          // Backpressure so the encode queue doesn't balloon memory.
          if (encoder.encodeQueueSize > 8) {
            await new Promise((r) => setTimeout(r, 0));
          }
        }
      } finally {
        destroyVideo(video);
      }
    }

    await encoder.flush();
    if (encoderError) throw encoderError;
    muxer.finalize();
    onProgress?.(1);
    const blob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
    return {
      blob,
      mimeType: 'video/mp4',
      width: OUT_W,
      height: OUT_H,
      durationSec,
      renderMode: 'client_webcodecs',
    };
  } finally {
    try {
      if (encoder.state !== 'closed') encoder.close();
    } catch {
      /* already closed */
    }
  }
}

// ---------------------------------------------------------------------------
// MediaRecorder fallback (real-time)
// ---------------------------------------------------------------------------

// Codec preference lists for the MediaRecorder container. With audio we MUST
// pick a mime that carries an audio codec (opus), otherwise the muxed audio
// track is silently dropped; without audio we keep the original video-only
// ladder (mp4 first, where supported).
const RECORDER_MIME_WITH_AUDIO = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=opus',
  'video/webm',
] as const;
const RECORDER_MIME_VIDEO_ONLY = [
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
] as const;

/**
 * Choose a MediaRecorder mimeType. Pure (takes the support predicate) so it's
 * unit-testable in Node where `MediaRecorder` doesn't exist. Returns the first
 * supported candidate, preferring audio-capable containers when `hasAudio`.
 */
export function selectRecorderMime(
  hasAudio: boolean,
  isTypeSupported: (mime: string) => boolean,
): string | undefined {
  const candidates = hasAudio
    ? RECORDER_MIME_WITH_AUDIO
    : RECORDER_MIME_VIDEO_ONLY;
  for (const c of candidates) {
    if (isTypeSupported(c)) return c;
  }
  return undefined;
}

function pickRecorderMime(hasAudio: boolean): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  return selectRecorderMime(hasAudio, (m) => MediaRecorder.isTypeSupported(m));
}

// ---------------------------------------------------------------------------
// Audio mixing for the MediaRecorder path
// ---------------------------------------------------------------------------

type MixedAudio = {
  /** The audio MediaStreamTrack to add to the recorded stream. */
  track: MediaStreamTrack;
  /** Begin playback from the start. Called the moment recording starts. */
  start: () => void;
  /** Tear everything down (stop the track, close the context). */
  stop: () => void;
};

/**
 * Load `musicUrl` (a presigned R2 URL), decode it through an AudioContext, and
 * route it into a `MediaStreamAudioDestinationNode` so we get a real audio
 * MediaStreamTrack to mux alongside the canvas video.
 *
 * CORS-safe: the fetch is cross-origin and the decoded buffer never taints the
 * recorded stream. Returns `null` (NOT throwing) on any failure — a fetch/CORS
 * error, an unsupported AudioContext, or a decode error — so the caller renders
 * silent rather than failing the reel.
 */
async function prepareMusicTrack(
  musicUrl: string,
  signal?: AbortSignal,
): Promise<MixedAudio | null> {
  try {
    const Ctx =
      typeof window !== 'undefined'
        ? (window.AudioContext ??
            (window as unknown as { webkitAudioContext?: typeof AudioContext })
              .webkitAudioContext)
        : undefined;
    if (!Ctx) return null;

    // `crossOrigin: 'anonymous'`-equivalent for fetch: a CORS request with no
    // credentials. Presigned R2 URLs must send Access-Control-Allow-Origin.
    const res = await fetch(musicUrl, { mode: 'cors', credentials: 'omit', signal });
    if (!res.ok) return null;
    const encoded = await res.arrayBuffer();

    const ctx = new Ctx();
    // Some browsers start the context suspended (autoplay policy); resume so
    // the destination node actually produces samples once playback starts.
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {});

    const buffer = await ctx.decodeAudioData(encoded);
    const dest = ctx.createMediaStreamDestination();

    let source: AudioBufferSourceNode | null = null;
    let started = false;

    const start = () => {
      if (started) return;
      started = true;
      source = ctx.createBufferSource();
      source.buffer = buffer;
      // Don't loop: the song may be longer than the reel; we just play from the
      // start and let `stop()` (bound to the render duration) cut it off.
      source.loop = false;
      source.connect(dest);
      try {
        source.start();
      } catch {
        /* already started / context closed */
      }
    };

    const track = dest.stream.getAudioTracks()[0] ?? null;
    if (!track) {
      await ctx.close().catch(() => {});
      return null;
    }

    const stop = () => {
      try {
        source?.stop();
      } catch {
        /* not started or already stopped */
      }
      try {
        track.stop();
      } catch {
        /* best-effort */
      }
      void ctx.close().catch(() => {});
    };

    return { track, start, stop };
  } catch {
    // CORS, load error, decode failure, or no AudioContext — render silent.
    return null;
  }
}

function normalizeOutMime(t: string): 'video/mp4' | 'video/webm' {
  return t.startsWith('video/mp4') ? 'video/mp4' : 'video/webm';
}

async function renderWithMediaRecorder(opts: RenderOptions): Promise<RenderResult> {
  const { clips, template, durationSec, onProgress, signal, musicUrl } = opts;
  const { canvas, ctx } = makeCanvas();

  // Prime the canvas so the first captured frame isn't transparent.
  ctx.fillStyle = template.palette[3];
  ctx.fillRect(0, 0, OUT_W, OUT_H);

  // Prepare the backing track (best-effort). On any failure this is null and we
  // render silent — a reel is never failed over its music.
  const audio = musicUrl ? await prepareMusicTrack(musicUrl, signal) : null;

  const stream = canvas.captureStream(FPS);
  if (audio) stream.addTrack(audio.track);

  // Only request an audio-capable container when we actually have an audio track
  // to mux — otherwise keep the original video-only mime ladder.
  const mime = pickRecorderMime(Boolean(audio));
  const recorder = mime
    ? new MediaRecorder(stream, { mimeType: mime })
    : new MediaRecorder(stream);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  recorder.start();
  // Start the song the instant recording begins so audio and video share a t0.
  audio?.start();
  const totalMs = Math.max(500, durationSec * 1000);
  const kinds = clips.map((c) => c.kind ?? 'clip');
  const slotMaxSec = clips.map(clipSlotCeilingSec);
  // Beat-aware wall-clock budget when a grid is present; even split otherwise.
  // Each clip slot is ceilinged at min(10s, its own footage); the <video> plays
  // at 1× for the slot's `ms`, so a 10s clip in a 10s slot plays end-to-end.
  const spans = buildBeatSchedule(durationSec, kinds, {
    beatGrid: opts.beatGrid,
    beatsPerCut: opts.beatsPerCut,
    slotMaxSec,
  });
  const perClipMs = spansToUnits(spans, Math.round(totalMs));
  const downbeats = opts.beatGrid?.downbeats ?? [];
  const startedAt = performance.now();

  try {
    for (let ci = 0; ci < clips.length; ci++) {
      if (signal?.aborted) throw new DOMException('Render cancelled', 'AbortError');
      const ms = perClipMs[ci] ?? 0;
      if (ms === 0) continue;
      const source = clips[ci]!;
      if ((source.kind ?? 'clip') === 'photo') {
        // PHOTO slot — hold the still on the canvas for the slot's span.
        const img = await loadImage(source.url);
        const nearLayer = await maybeBuildNearLayer(img, source);
        const focal = safeFocal(source.cameraMove, source.subjectCenter);
        try {
          await new Promise<void>((resolve) => {
            const slotStart = performance.now();
            const tick = () => {
              const elapsed = performance.now() - slotStart;
              const p = ms <= 0 ? 0 : Math.min(1, elapsed / ms);
              const move = source.cameraMove ? cameraAt(source.cameraMove, p) : undefined;
              if (move) {
                move.scale *= beatPunchAtDownbeats(
                  (performance.now() - startedAt) / 1000,
                  downbeats,
                );
              }
              drawCover(ctx, img, template, move, focal, nearLayer);
              drawOverlay(ctx, template);
              if (elapsed % 200 < 20) {
                onProgress?.(Math.min(0.97, (performance.now() - startedAt) / totalMs));
              }
              if (elapsed >= ms || signal?.aborted) {
                resolve();
                return;
              }
              requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          });
        } finally {
          img.removeAttribute('src');
        }
        continue;
      }
      const video = await loadVideo(source.url);
      video.muted = true;
      try {
        await video.play().catch(() => {});
        await new Promise<void>((resolve) => {
          const clipStart = performance.now();
          const tick = () => {
            drawCover(ctx, video, template);
            drawOverlay(ctx, template);
            const clipElapsed = performance.now() - clipStart;
            if (clipElapsed % 200 < 20) {
              onProgress?.(Math.min(0.97, (performance.now() - startedAt) / totalMs));
            }
            if (clipElapsed >= ms || signal?.aborted) {
              resolve();
              return;
            }
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
      } finally {
        destroyVideo(video);
      }
    }
  } finally {
    if (recorder.state !== 'inactive') recorder.stop();
    await stopped;
    // Bound the song to the render: stop it when the reel ends (we never loop).
    audio?.stop();
    stream.getTracks().forEach((t) => t.stop());
  }

  onProgress?.(1);
  const type = recorder.mimeType || mime || 'video/webm';
  const outMime = normalizeOutMime(type);
  const blob = new Blob(chunks, { type: outMime });
  return {
    blob,
    mimeType: outMime,
    width: OUT_W,
    height: OUT_H,
    durationSec,
    renderMode: 'client_mediarecorder',
  };
}

// ---------------------------------------------------------------------------
// ⏳ PAINTED VIDEO — the Event Ultra countdown (owner 7 Dec 2026)
// ---------------------------------------------------------------------------
//
// A second entry point on the same engine for a video whose every frame is
// PAINTED by the caller (lib/countdown-video-painter.ts) rather than cut from
// clips: its own size (1920×1080 · 1440×1080 · 1080×1920), its own length
// (the countdown's 5 minutes + the names' hold — its own cap, never the 30 s
// reel cap) and the same WebCodecs → mp4-muxer path. `renderReel` above is
// untouched: it still probes, sizes and encodes exactly as before
// (`REEL_OUTPUT`, held by lib/reel-render.test.ts).
//
// H.264 MP4 ONLY. There is NO MediaRecorder fallback here: a webm is what most
// venue LED players cannot play, so a browser without the WebCodecs H.264
// path is told plainly instead (`PaintedVideoUnsupportedError`).

/** The browser cannot write an H.264 MP4 — say "Open this on a laptop in Chrome", never hand over a webm. */
export class PaintedVideoUnsupportedError extends Error {
  constructor() {
    super('This browser cannot make the MP4. Open this on a laptop in Chrome.');
    this.name = 'PaintedVideoUnsupportedError';
  }
}

/**
 * The browser closed or reclaimed the encoder mid-make (a phone that locked, a tab that was left), or the encoder
 * raised an error. The make is NOT resumed with a fresh encoder: a second encoder's stream joined to the first
 * would need an identical avcC and a keyframe at the join, which this path does not prove — so the shape is made
 * again from its first frame. The caller says so in words; it never sits looking like "still working".
 */
export class PaintedVideoEncoderLostError extends Error {
  constructor(cause?: unknown) {
    super('The browser stopped the video encoder before the video was finished.');
    this.name = 'PaintedVideoEncoderLostError';
    if (cause !== undefined) (this as { cause?: unknown }).cause = cause;
  }
}

export type PaintedVideoOptions = {
  width: number;
  height: number;
  durationSec: number;
  /** The caller's own length cap — the render refuses anything longer. */
  maxDurationSec: number;
  fps: number;
  bitrate: number;
  /**
   * Called (and awaited) before each frame is painted — the caller loads
   * the photos the frame needs and lets go of the ones it no longer does.
   */
  prepareFrame?: (tSec: number, frameIndex: number) => Promise<void> | void;
  /** Paint frame `frameIndex` (at `tSec`) onto the canvas. Synchronous: it only draws what `prepareFrame` loaded. */
  paintFrame: (ctx: CanvasRenderingContext2D, tSec: number, frameIndex: number) => void;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
  /**
   * Asked at every frame boundary, before anything is painted or encoded. Answer nothing to go on; answer a promise
   * to HOLD the make there (the page is hidden) — nothing is painted or encoded until it settles, and progress does
   * not move. When it settles the encoder is checked: one the browser closed or reclaimed meanwhile throws
   * `PaintedVideoEncoderLostError` (never a stall). The promise must settle on abort too.
   */
  holdFrame?: (frameIndex: number) => Promise<void> | void;
};

/** Can this browser write an H.264 MP4 of this size? (WebCodecs present AND an AVC config accepted.) */
export async function canPaintMp4(width: number, height: number, bitrate: number, fps: number): Promise<boolean> {
  if (!supportsWebCodecs()) return false;
  return (await pickAvcConfig(width, height, bitrate, fps)) !== null;
}

/** Pure: is this a length and size the painted path will take? Exported for the unit tests. */
export function paintedVideoShapeError(opts: {
  width: number;
  height: number;
  durationSec: number;
  maxDurationSec: number;
  fps: number;
}): string | null {
  const { width, height, durationSec, maxDurationSec, fps } = opts;
  if (!(width > 0 && height > 0) || width % 2 !== 0 || height % 2 !== 0) return 'The video size must be even.';
  if (!(fps > 0)) return 'The frame rate must be above zero.';
  if (!(durationSec > 0)) return 'The video must have a length.';
  if (durationSec > maxDurationSec) return 'The video is longer than this product allows.';
  return null;
}

/** The encoder as the painted frame loop sees it — the real `VideoEncoder` behind it, a fake in the unit tests. */
export type PaintedEncoderLike = {
  /** 'configured' while usable; 'closed' once the browser reclaimed it or it errored. */
  readonly state: string;
  readonly encodeQueueSize: number;
  /** Encode what is on the canvas now as frame `frameIndex`. */
  encodeFrame: (frameIndex: number, keyFrame: boolean) => void;
  flush: () => Promise<void>;
  /** The error the encoder raised through its error callback, if any. */
  error: () => Error | null;
};

export type PaintedFrameLoop = {
  totalFrames: number;
  fps: number;
  encoder: PaintedEncoderLike;
  prepareFrame?: (frameIndex: number) => Promise<void> | void;
  paintFrame: (frameIndex: number) => void;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
  holdFrame?: (frameIndex: number) => Promise<void> | void;
  /** How the loop yields while the encode queue drains (a macrotask in the browser). */
  yieldToEncoder?: () => Promise<void>;
};

const aborted = () => new DOMException('Render cancelled', 'AbortError');

/** Is the encoder still the one we configured? A closed or errored one means the make cannot go on. */
function assertEncoderUsable(encoder: PaintedEncoderLike): void {
  const raised = encoder.error();
  if (raised) throw new PaintedVideoEncoderLostError(raised);
  if (encoder.state !== 'configured') throw new PaintedVideoEncoderLostError();
}

/**
 * The painted frame loop, apart from the browser objects so its pause / resume / lost rules are unit-tested
 * (lib/countdown-video-stay.test.ts): hold at a frame boundary → check the encoder → prepare → paint → encode.
 * Progress counts encoded frames only, so a held (paused) make never looks like it is moving.
 */
export async function runPaintedFrames(loop: PaintedFrameLoop): Promise<void> {
  const { totalFrames, fps, encoder, onProgress, signal } = loop;
  const yieldToEncoder = loop.yieldToEncoder ?? (() => new Promise<void>((r) => setTimeout(r, 0)));
  for (let f = 0; f < totalFrames; f++) {
    if (signal?.aborted) throw aborted();
    const held = loop.holdFrame?.(f);
    if (held) {
      await held;
      if (signal?.aborted) throw aborted();
    }
    assertEncoderUsable(encoder);
    await loop.prepareFrame?.(f);
    if (signal?.aborted) throw aborted();
    loop.paintFrame(f);
    // The browser can close the encoder between the check and here (a reclaim fires on its own clock).
    assertEncoderUsable(encoder);
    try {
      encoder.encodeFrame(f, f % (fps * 2) === 0);
    } catch (e) {
      throw new PaintedVideoEncoderLostError(e);
    }
    if (f % 15 === 0) onProgress?.(Math.min(0.97, f / totalFrames));
    // Backpressure so the encode queue doesn't balloon memory.
    if (encoder.encodeQueueSize > 8) await yieldToEncoder();
  }
  assertEncoderUsable(encoder);
  try {
    await encoder.flush();
  } catch (e) {
    throw new PaintedVideoEncoderLostError(e);
  }
  assertEncoderUsable(encoder);
}

export async function renderPaintedVideo(opts: PaintedVideoOptions): Promise<RenderResult> {
  const { width, height, durationSec, fps, bitrate, onProgress, signal } = opts;
  const shapeError = paintedVideoShapeError(opts);
  if (shapeError) throw new Error(shapeError);
  if (!supportsWebCodecs()) throw new PaintedVideoUnsupportedError();
  const avc = await pickAvcConfig(width, height, bitrate, fps);
  if (!avc) throw new PaintedVideoUnsupportedError();

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width, height },
    fastStart: 'in-memory',
  });
  let encoderError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => {
      encoderError = e instanceof Error ? e : new Error(String(e));
    },
  });
  encoder.configure({ codec: avc.codec, width, height, bitrate, framerate: fps });

  const totalFrames = Math.max(1, Math.round(durationSec * fps));
  const frameDurUs = Math.round(1_000_000 / fps);
  try {
    await runPaintedFrames({
      totalFrames,
      fps,
      signal,
      onProgress,
      holdFrame: opts.holdFrame,
      prepareFrame: opts.prepareFrame ? (f) => opts.prepareFrame?.(f / fps, f) : undefined,
      paintFrame: (f) => opts.paintFrame(ctx, f / fps, f),
      encoder: {
        get state() {
          return encoder.state;
        },
        get encodeQueueSize() {
          return encoder.encodeQueueSize;
        },
        encodeFrame: (f, keyFrame) => {
          const frame = new VideoFrame(canvas, { timestamp: f * frameDurUs, duration: frameDurUs });
          try {
            encoder.encode(frame, { keyFrame });
          } finally {
            frame.close();
          }
        },
        flush: () => encoder.flush(),
        error: () => encoderError,
      },
    });
    muxer.finalize();
    onProgress?.(1);
    return {
      blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }),
      mimeType: 'video/mp4',
      width,
      height,
      durationSec,
      renderMode: 'client_webcodecs',
    };
  } finally {
    try {
      if (encoder.state !== 'closed') encoder.close();
    } catch {
      /* already closed */
    }
  }
}
