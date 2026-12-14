'use client';

/**
 * lib/papic-look-sight.ts — what the camera SEES for the look, at the shutter.
 *
 * Owner 2026-12-05 (DECISION_LOG "PAPIC LOOKS PLAY THEIR TRUE ROLES", choices 3 + 5):
 * the guest only presses the shutter; the look measures the shot and decides. This
 * file gathers the two optional inputs the engine (`lib/papic-photo-styles.ts`)
 * decides with. Each is best-effort: a failure means `null`, and the look uses its
 * fallback — never a lost photo, never a slower shutter.
 *
 *   1. THE TRAIL (Retro only) — the shutter "drags": for ~0.3 s after the press, the
 *      next live frames are drawn at HALF size with `lighten` (a GPU blend, no pixel
 *      loop), read back once. Only in a dark room — by day there is nothing to trail
 *      and the pump would only cost heat. The engine lets in bright moving lights
 *      only, so a person never smears.
 *
 *   2. THE PERSON OUTLINE (every look, every event) — MediaPipe's selfie segmenter,
 *      run on a small copy of the CLEAN frame: a 0..1 mask at 256 px, which the develop
 *      worker scales to the frame (never the page — live fault 6 Dec 2026). It finds the
 *      SHAPE of people only: no face is recognised, nothing is stored, nothing leaves
 *      the phone, and the mask is dropped once the photo is developed. The privacy
 *      page says exactly that (choice 5). It loads lazily from the same CDN pair the
 *      face check already uses (`lib/face-gate.ts`; allowed in next.config.ts's CSP),
 *      so none of it touches the shared bundle.
 *
 * ⚠ Not yet measured on a real phone (the study's open items): the segmenter's time
 * per shot (estimated 10–40 ms), how it holds up on a group several metres away
 * (the selfie model is trained close-range), and how many frames a phone gives the
 * trail in a dark room (low-light council M3). Under three frames the trail is
 * dropped and Retro develops sharp.
 */

import type { ImageSegmenter as ImageSegmenterType } from '@mediapipe/tasks-vision';
import type { SmallPlane } from '@/lib/papic-upscale';

const SEGMENTER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm';

/** The long side the segmenter sees. The model itself is 256 px; more only costs time. */
export const MASK_SIDE = 256;

let segmenterPromise: Promise<ImageSegmenterType | null> | null = null;

/**
 * The segmenter, loaded once per thread — the page's, or the develop worker's (lib/papic-upload/develop.worker.ts,
 * 14 Dec 2026: there it reads the outline off the page's thread; MediaPipe loads its wasm with importScripts in a
 * worker). Null when it cannot load here.
 */
export function getSegmenter(): Promise<ImageSegmenterType | null> {
  if (segmenterPromise) return segmenterPromise;
  segmenterPromise = (async () => {
    try {
      const { FilesetResolver, ImageSegmenter } = await import('@mediapipe/tasks-vision');
      const fileset = await FilesetResolver.forVisionTasks(WASM_CDN);
      return await ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: SEGMENTER_MODEL_URL },
        runningMode: 'IMAGE',
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
    } catch {
      return null;
    }
  })();
  return segmenterPromise;
}

/** Start the download when the camera opens, so the first shot does not wait for it. No frame is read. */
let warmed = false;
export function warmLookSight(): void {
  if (warmed) return;
  warmed = true;
  // ⚡ One throwaway read of a blank 256 px frame: the first `segment()` builds the XNNPACK delegate and runs the
  // model's first pass on the page's thread (~0.25 s on a laptop, seconds on a phone). Paid here, while the guest
  // frames the shot — never on the first shutter press.
  void getSegmenter().then((seg) => {
    if (!seg) return;
    try {
      const c = document.createElement('canvas');
      c.width = MASK_SIDE;
      c.height = MASK_SIDE;
      c.getContext('2d')?.fillRect(0, 0, MASK_SIDE, MASK_SIDE);
      seg.segment(c).close();
      c.width = 0;
      c.height = 0;
    } catch {
      /* best-effort — the first shot simply pays it */
    }
  });
}

/**
 * The 0..1 person mask of a CLEAN frame, at the SEGMENTER'S OWN SIZE (≤ 256 px long side) — or null (no model, no
 * people found, any failure). Read BEFORE the look runs.
 *
 * ⚡ SMALL ON PURPOSE (live fault 6 Dec 2026, the owner's iPhone: the ✕ "lags and doesnt want to be pressed" after a
 * shot). This used to blow the mask up to the full frame here — a full-size canvas, a full-size read-back and a loop
 * over all ~3.7 M pixels into a Float32Array, on the page's one thread, after every photo. The develop worker now
 * scales it (`upscaleMask`, lib/papic-photo-styles.ts); the page touches 256 px only.
 */
export async function personMaskFor(frame: HTMLCanvasElement): Promise<SmallPlane<Float32Array> | null> {
  const w = frame.width;
  const h = frame.height;
  if (!w || !h) return null;
  const seg = await getSegmenter();
  if (!seg) return null;
  try {
    const k = MASK_SIDE / Math.max(w, h);
    const sw = Math.max(1, Math.round(w * k));
    const sh = Math.max(1, Math.round(h * k));
    const small = document.createElement('canvas');
    small.width = sw;
    small.height = sh;
    small.getContext('2d')?.drawImage(frame, 0, 0, sw, sh);
    const result = seg.segment(small);
    small.width = 0;
    small.height = 0;
    const conf = result.confidenceMasks?.[0];
    if (!conf) {
      result.close();
      return null;
    }
    const out = maskFromConfidence(conf.getAsFloat32Array(), conf.width, conf.height);
    result.close();
    return out;
  } catch {
    return null;
  }
}

/**
 * The segmenter's confidence plane → the shot's mask: copied out (before the result is closed) in 8-bit steps, exactly
 * the values the old full-size read-back gave — or null when nobody is in frame (the looks' no-person versions).
 * One rule for the page (`personMaskFor`) and the develop worker.
 */
export function maskFromConfidence(m: Float32Array, mw: number, mh: number): SmallPlane<Float32Array> | null {
  const data = new Float32Array(mw * mh);
  let any = 0;
  for (let j = 0; j < mw * mh; j += 1) {
    const v = Math.round((m[j] ?? 0) * 255);
    if (v > 150) any += 1;
    data[j] = v / 255;
  }
  if (any < mw * mh * 0.01) return null; // nobody in frame — the looks' no-person versions
  return { data, w: mw, h: mh };
}

/** Mean brightness (0–255) of a frame from a 16×16 read — cheap, decides whether the trail is worth pumping. */
export function frameBrightness(frame: HTMLCanvasElement): number {
  try {
    const t = document.createElement('canvas');
    t.width = 16;
    t.height = 16;
    const c = t.getContext('2d', { willReadFrequently: true });
    if (!c) return 255;
    c.drawImage(frame, 0, 0, 16, 16);
    const d = c.getImageData(0, 0, 16, 16).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;
    return s / 256;
  } catch {
    return 255;
  }
}

/** Below this raw brightness a room is dark enough for lights to trail (the engine decides again after its base). */
export const TRAIL_DARK_BELOW = 100;
const TRAIL_FRAMES = 8;
const TRAIL_MAX_MS = 360;
const TRAIL_MIN_FRAMES = 3;

type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: () => void) => number;
};

/**
 * Retro's drag: the brightest of the next live frames, cropped like the photo,
 * as HALF-size RGBA (the develop worker scales it to the frame — `upscaleRgba`;
 * live fault 6 Dec 2026: no full-size read-back on the page) — or null when the
 * phone gave too few frames.
 */
export function shutterTrail(
  video: HTMLVideoElement,
  crop: { sx: number; sy: number; sw: number; sh: number },
): Promise<SmallPlane<Uint8ClampedArray> | null> {
  return new Promise((resolve) => {
    const { sx, sy, sw, sh } = crop;
    const half = document.createElement('canvas');
    half.width = Math.max(1, sw >> 1);
    half.height = Math.max(1, sh >> 1);
    const hc = half.getContext('2d');
    if (!hc) return resolve(null);
    hc.fillStyle = '#000';
    hc.fillRect(0, 0, half.width, half.height);
    hc.globalCompositeOperation = 'lighten';
    const v = video as VideoWithFrameCallback;
    const started = performance.now();
    let got = 0;
    let done = false;
    // A paused or stalled stream never calls back — the clock ends the trail regardless,
    // so the develop chain can never wait on it.
    const guard = setTimeout(() => finish(), TRAIL_MAX_MS + 200);
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(guard);
      if (got < TRAIL_MIN_FRAMES) {
        half.width = 0;
        return resolve(null);
      }
      try {
        const tw = half.width;
        const th = half.height;
        const data = hc.getImageData(0, 0, tw, th).data;
        half.width = 0;
        resolve({ data, w: tw, h: th });
      } catch {
        resolve(null);
      }
    };
    const step = () => {
      if (done) return;
      if (video.readyState >= 2) {
        try {
          hc.drawImage(video, sx, sy, sw, sh, 0, 0, half.width, half.height);
          got += 1;
        } catch {
          /* a dropped frame */
        }
      }
      if (got >= TRAIL_FRAMES || performance.now() - started > TRAIL_MAX_MS) return finish();
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(step);
      else requestAnimationFrame(step);
    };
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(step);
    else requestAnimationFrame(step);
  });
}
