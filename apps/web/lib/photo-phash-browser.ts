/**
 * 🧬 A PHOTO'S PERCEPTUAL HASH, TAKEN IN THE BROWSER — the same 63-bit DCT pHash the server takes with sharp
 * (lib/perceptual-hash.ts `computePHash`), from the SAME pure core (`phashFromLuma`), so a photo can be checked
 * against the ones the couple already has BEFORE it is uploaded and before any credit is spent.
 *
 * How the 32×32 luma block is made, matched to sharp's pipeline step by step:
 *   1. the image is decoded by the browser with its EXIF orientation applied (an `<img>` drawn to a canvas is
 *      upright in every current browser — sharp's `.rotate()`);
 *   2. it is stretched to a square and brought down to 32×32 in halving steps with high-quality smoothing (each step
 *      averages its 2×2 neighbours, close to sharp's area-weighted shrink — a single 4000 → 32 draw would sample a
 *      few pixels and alias);
 *   3. each pixel's grey is its sRGB luminance taken in linear light and encoded back (`lumaFromRgba`) — measured
 *      against sharp's `.grayscale()` on the real-stories photos: mean error 0.34–0.46 of 255, where Rec.601 on
 *      the encoded values was off by up to 1.83 mean / 8.9 max.
 *
 * The resampler is the browser's, not libvips', so the browser hash of a file can differ from the server hash by a
 * few bits (measured and reported with the thresholds in lib/countdown-video-dupes.ts); the same 32×32 block always
 * gives the same hash on both sides. Every failure — a file that will not decode, an image the canvas may not read
 * (no CORS), no canvas at all — is `null`, never a hash and never a throw: a failed hash must never block an upload
 * and never read as a duplicate.
 */
import { PHASH_EDGE, phashFromLuma } from './perceptual-hash-core';
import { zScore, type DupePrint } from './countdown-video-dupes';

/** sRGB 0–255 → linear light 0–1, precomputed. */
const TO_LINEAR: Float64Array = (() => {
  const t = new Float64Array(256);
  for (let i = 0; i < 256; i++) {
    const v = i / 255;
    t[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }
  return t;
})();

function toSrgb(linear: number): number {
  const v = linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(v * 255)));
}

/**
 * RGBA bytes (a canvas's `ImageData.data`, 4 per pixel) → one grey per pixel: the sRGB luminance (Rec.709 weights)
 * in linear light, encoded back to sRGB and rounded — what sharp's `.grayscale()` gives. Alpha is ignored, as sharp's
 * `.removeAlpha()` does. Pure.
 */
export function lumaFromRgba(rgba: ArrayLike<number>, pixels: number = PHASH_EDGE * PHASH_EDGE): number[] {
  const out = new Array<number>(pixels);
  for (let i = 0; i < pixels; i++) {
    const r = TO_LINEAR[rgba[i * 4]! | 0]!;
    const g = TO_LINEAR[rgba[i * 4 + 1]! | 0]!;
    const b = TO_LINEAR[rgba[i * 4 + 2]! | 0]!;
    out[i] = toSrgb(0.2126 * r + 0.7152 * g + 0.0722 * b);
  }
  return out;
}

/** The first square the image is drawn to before the halving steps (256 → 128 → 64 → 32). */
const FIRST_EDGE = PHASH_EDGE * 8;

type Surface = { canvas: HTMLCanvasElement | OffscreenCanvas; ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D };

function surface(edge: number): Surface | null {
  try {
    const canvas: HTMLCanvasElement | OffscreenCanvas =
      typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(edge, edge) : Object.assign(document.createElement('canvas'), { width: edge, height: edge });
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    return { canvas, ctx };
  } catch {
    return null;
  }
}

/** The grey block the fine check compares (64 × 64) — the halving step just before the hash's 32 × 32. */
const FINE_EDGE = PHASH_EDGE * 2;

/** Linear-light grey of RGBA bytes (the fine check's block; z-scored after, so the encoding back is not needed). */
function linearGrey(rgba: ArrayLike<number>, pixels: number): number[] {
  const out = new Array<number>(pixels);
  for (let i = 0; i < pixels; i++) {
    out[i] = 0.2126 * TO_LINEAR[rgba[i * 4]! | 0]! + 0.7152 * TO_LINEAR[rgba[i * 4 + 1]! | 0]! + 0.0722 * TO_LINEAR[rgba[i * 4 + 2]! | 0]!;
  }
  return out;
}

/** A decoded, upright image → its print. Null when the canvas cannot be made or read (a tainted canvas throws). */
export function printOfDrawable(img: CanvasImageSource): DupePrint | null {
  try {
    let edge = FIRST_EDGE;
    let cur = surface(edge);
    if (!cur) return null;
    cur.ctx.drawImage(img, 0, 0, edge, edge);
    let fine: Float32Array | null = null;
    while (edge > PHASH_EDGE) {
      const half = Math.max(PHASH_EDGE, edge / 2);
      const next = surface(half);
      if (!next) return null;
      next.ctx.drawImage(cur.canvas, 0, 0, edge, edge, 0, 0, half, half);
      cur = next;
      edge = half;
      if (edge === FINE_EDGE) fine = zScore(linearGrey(cur.ctx.getImageData(0, 0, edge, edge).data, edge * edge));
    }
    const hash = phashFromLuma(lumaFromRgba(cur.ctx.getImageData(0, 0, PHASH_EDGE, PHASH_EDGE).data));
    return hash === null || !fine ? null : { hash, fine };
  } catch {
    return null;
  }
}

/** A photo that has not loaded in this long is skipped (null): the check never holds an upload up for long. */
const LOAD_TIMEOUT_MS = 8000;

function loadImage(src: string, crossOrigin: boolean): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      if (crossOrigin) img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      const timer = setTimeout(() => resolve(null), LOAD_TIMEOUT_MS);
      img.onload = () => {
        clearTimeout(timer);
        resolve(img.naturalWidth > 0 && img.naturalHeight > 0 ? img : null);
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
      img.src = src;
    } catch {
      resolve(null);
    }
  });
}

/** A picked file's print (EXIF orientation applied by the browser's own decode). Null on any failure. */
export async function printOfFile(file: Blob): Promise<DupePrint | null> {
  let url: string | null = null;
  try {
    url = URL.createObjectURL(file);
    const img = await loadImage(url, false);
    return img ? printOfDrawable(img) : null;
  } catch {
    return null;
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}

/** A photo already on Setnayan, by its display URL (read with CORS, as the countdown painter reads it). Null on any failure. */
export async function printOfUrl(url: string): Promise<DupePrint | null> {
  try {
    const img = await loadImage(url, true);
    return img ? printOfDrawable(img) : null;
  } catch {
    return null;
  }
}
