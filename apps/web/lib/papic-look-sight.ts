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
 *      run on a small copy of the CLEAN frame, upsampled to a 0..1 mask. It finds the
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

const SEGMENTER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm';

/** The long side the segmenter sees. The model itself is 256 px; more only costs time. */
const MASK_SIDE = 256;

let segmenterPromise: Promise<ImageSegmenterType | null> | null = null;

function getSegmenter(): Promise<ImageSegmenterType | null> {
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
export function warmLookSight(): void {
  void getSegmenter();
}

/**
 * The 0..1 person mask of a CLEAN frame, at the frame's full size — or null (no model,
 * no people found, any failure). Read BEFORE the look runs.
 */
export async function personMaskFor(frame: HTMLCanvasElement): Promise<Float32Array | null> {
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
    const conf = result.confidenceMasks?.[0];
    if (!conf) {
      result.close();
      return null;
    }
    const mw = conf.width;
    const mh = conf.height;
    const m = conf.getAsFloat32Array();
    const img = new ImageData(mw, mh);
    let any = 0;
    for (let j = 0; j < mw * mh; j += 1) {
      const v = Math.round((m[j] ?? 0) * 255);
      if (v > 150) any += 1;
      img.data[j * 4] = v;
      img.data[j * 4 + 3] = 255;
    }
    result.close();
    if (any < mw * mh * 0.01) return null; // nobody in frame — the looks' no-person versions
    // Upsample with the browser's smoothing (a GPU scale), then read the red channel back once.
    const tiny = document.createElement('canvas');
    tiny.width = mw;
    tiny.height = mh;
    tiny.getContext('2d')?.putImageData(img, 0, 0);
    const big = document.createElement('canvas');
    big.width = w;
    big.height = h;
    const bc = big.getContext('2d', { willReadFrequently: true });
    if (!bc) return null;
    bc.imageSmoothingEnabled = true;
    bc.imageSmoothingQuality = 'high';
    bc.drawImage(tiny, 0, 0, w, h);
    const px = bc.getImageData(0, 0, w, h).data;
    big.width = 0;
    big.height = 0;
    const out = new Float32Array(w * h);
    for (let j = 0; j < out.length; j += 1) out[j] = px[j * 4]! / 255;
    return out;
  } catch {
    return null;
  }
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
 * as full-size RGBA — or null when the phone gave too few frames.
 */
export function shutterTrail(
  video: HTMLVideoElement,
  crop: { sx: number; sy: number; sw: number; sh: number },
): Promise<Uint8ClampedArray | null> {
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
        const full = document.createElement('canvas');
        full.width = sw;
        full.height = sh;
        const fc = full.getContext('2d', { willReadFrequently: true });
        if (!fc) return resolve(null);
        fc.imageSmoothingEnabled = true;
        fc.drawImage(half, 0, 0, sw, sh);
        const data = fc.getImageData(0, 0, sw, sh).data;
        full.width = 0;
        half.width = 0;
        resolve(data);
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
