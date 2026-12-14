// lib/papic-upload/prepare.ts — make a shot's small pieces ON THE PHONE.
//
// Owner relay 2026-10-23 ("as realtime as possible"): the thumbnail and the
// display copy are made here, from the photo the shutter already saved, so the
// first thing that crosses the network is ~30 KB instead of the whole frame.
// The sizes are the platform's own (lib/papic-derivatives.ts): thumb 320 ·
// tile 640 · display 1280 long edge — the server writes the phone's copies into
// the same thumb/tile/display columns, so no reader changes.
//
// WebP where the browser can encode it (Chrome, Safari 16+…), JPEG otherwise —
// `canvas.toBlob('image/webp')` silently returns a PNG on a browser that cannot,
// so the returned type is checked rather than trusted.
//
// Runs in the replayer's background step, never on the shutter.
//
// 🧵 OFF THE PAGE'S THREAD (live fault 14 Dec 2026, the owner's iPhone: after the first photo every button stopped
// answering for a moment). Where the browser has OffscreenCanvas in a worker, the decode, the resizes, the mark and the
// encodes run in the copy-maker worker (`pieces.worker.ts`) and the face pass in the face worker
// (lib/face-embed.worker.ts) — the same sizes, qualities, mark and descriptors. The page-thread code below is the
// fallback for a browser without them, unchanged.
//
// 🏷 THE MARK (owner 2026-10-24: "a small Setnayan mark on saved photos" /
// "their monogram" on Pro) is burned into the copies made HERE — thumb, tile,
// display, a clip's poster — and never into the original (lib/papic-photo-mark.ts).

import { markArtBitmap, paintMark, type PapicMark } from '../papic-photo-mark';
import { fitLongEdge } from './fit';

export const THUMB_EDGE = 320;
export const TILE_EDGE = 640;
export const DISPLAY_EDGE = 1280;

const QUALITY = { thumb: 0.7, tile: 0.75, display: 0.8, poster: 0.8 } as const;

type Drawable = ImageBitmap | HTMLImageElement | HTMLCanvasElement | HTMLVideoElement;

function sizeOf(src: Drawable): { w: number; h: number } {
  if ('videoWidth' in src) return { w: src.videoWidth, h: src.videoHeight };
  if ('naturalWidth' in src) return { w: src.naturalWidth, h: src.naturalHeight };
  return { w: src.width, h: src.height };
}

export { fitLongEdge };

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Encode WebP, or JPEG where the browser cannot encode WebP. */
export async function encodeStill(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  const webp = await canvasToBlob(canvas, 'image/webp', quality);
  if (webp && webp.type === 'image/webp' && webp.size > 0) return webp;
  const jpeg = await canvasToBlob(canvas, 'image/jpeg', quality);
  return jpeg && jpeg.size > 0 ? jpeg : null;
}

export async function resizeTo(src: Drawable, edge: number, quality: number, mark?: PapicMark | null): Promise<Blob | null> {
  const { w, h } = sizeOf(src);
  if (!w || !h) return null;
  const fit = fitLongEdge(w, h, edge);
  const canvas = document.createElement('canvas');
  canvas.width = fit.w;
  canvas.height = fit.h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, fit.w, fit.h);
  if (mark) await paintMark(ctx, fit.w, fit.h, mark);
  const out = await encodeStill(canvas, quality);
  // Free the backing store now — iOS caps total canvas memory per page.
  canvas.width = 0;
  canvas.height = 0;
  return out;
}

async function decode(blob: Blob): Promise<Drawable | null> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob);
    } catch {
      // fall through to <img>
    }
  }
  return await new Promise<HTMLImageElement | null>((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

type PiecesReplyLike = { id: number; ok: boolean; unsupported?: boolean; blobs?: (Blob | null)[] };
let piecesWorker: Worker | null | undefined;
/** The worker said it cannot draw here: every later copy is made on the page, as before. */
let piecesUnsupported = false;
let piecesSeq = 0;
const piecesWaiting = new Map<number, (r: PiecesReplyLike) => void>();

function copyMaker(): Worker | null {
  if (piecesWorker !== undefined) return piecesWorker;
  try {
    if (typeof Worker === 'undefined') return (piecesWorker = null);
    piecesWorker = new Worker(new URL('./pieces.worker.ts', import.meta.url));
    piecesWorker.onmessage = (e: MessageEvent<PiecesReplyLike>) => {
      const done = piecesWaiting.get(e.data.id);
      piecesWaiting.delete(e.data.id);
      done?.(e.data);
    };
    piecesWorker.onerror = () => {
      piecesWorker = null;
      for (const [, done] of piecesWaiting) done({ id: 0, ok: false, unsupported: true });
      piecesWaiting.clear();
    };
  } catch {
    piecesWorker = null;
  }
  return piecesWorker;
}

/**
 * 🧵 The copies made in the copy-maker worker: one Blob per tier, in order — or null when this browser's worker cannot
 * make them (the caller then makes them on the page, exactly as before). Same sizes, qualities and mark.
 */
async function copiesOffThread(
  source: Blob,
  tiers: { edge: number; quality: number }[],
  mark: PapicMark | null,
): Promise<(Blob | null)[] | null> {
  if (piecesUnsupported) return null;
  const w = copyMaker();
  if (!w) return null;
  const art = mark ? await markArtBitmap(mark) : null;
  const id = ++piecesSeq;
  const r = await new Promise<PiecesReplyLike>((resolve) => {
    piecesWaiting.set(id, resolve);
    // The mark's picture is cloned (the page keeps its copy for the next shot); the photo goes as a Blob.
    w.postMessage({ id, blob: source, tiers, mark, art });
  });
  if (r.unsupported) piecesUnsupported = true;
  if (!r.ok || !r.blobs || r.blobs.length !== tiers.length) return null;
  return r.blobs;
}

export interface PhotoPieces {
  thumb: Blob;
  tile: Blob;
  display: Blob;
}

/**
 * Thumbnail, tile and display copy from a saved photo. Null when the browser
 * cannot decode or resize it — the shot then records with its original and the
 * server makes the copies, as it always did (phaseOf, hasThumb === false).
 */
export async function makePhotoPieces(original: Blob, mark: PapicMark | null = null): Promise<PhotoPieces | null> {
  const off = await copiesOffThread(
    original,
    [
      { edge: THUMB_EDGE, quality: QUALITY.thumb },
      { edge: TILE_EDGE, quality: QUALITY.tile },
      { edge: DISPLAY_EDGE, quality: QUALITY.display },
    ],
    mark,
  );
  if (off) {
    const [thumb, tile, display] = off;
    return thumb && tile && display ? { thumb, tile, display } : null;
  }
  const img = await decode(original);
  if (!img) return null;
  try {
    const thumb = await resizeTo(img, THUMB_EDGE, QUALITY.thumb, mark);
    const tile = await resizeTo(img, TILE_EDGE, QUALITY.tile, mark);
    const display = await resizeTo(img, DISPLAY_EDGE, QUALITY.display, mark);
    if (!thumb || !tile || !display) return null;
    return { thumb, tile, display };
  } finally {
    if ('close' in img && typeof img.close === 'function') img.close();
  }
}

/** A clip's poster at display size (the NSFW proxy and the still others see first). */
export async function makePoster(poster: Blob, mark: PapicMark | null = null): Promise<Blob | null> {
  const off = await copiesOffThread(poster, [{ edge: DISPLAY_EDGE, quality: QUALITY.poster }], mark);
  if (off) return off[0] ?? null;
  const img = await decode(poster);
  if (!img) return null;
  try {
    return await resizeTo(img, DISPLAY_EDGE, QUALITY.poster, mark);
  } finally {
    if ('close' in img && typeof img.close === 'function') img.close();
  }
}

/** How long the phone may spend making a clip's web copy before it sends the clip as it is. */
export const CLIP_WEB_BUDGET_MS = 90_000;

/**
 * The ~0.5 MB web copy of a clip (the existing ffmpeg.wasm path,
 * lib/video-compress.ts `web720`). Null when this browser cannot make one, it
 * fails, it is not smaller, or it takes longer than the budget — the raw clip is
 * then the playable piece and goes with the record.
 */
export async function makeClipWebCopy(clip: Blob): Promise<Blob | null> {
  try {
    const { canCompressVideo, compressVideoForWeb, WEB_COPY_MIN_BYTES } = await import('@/lib/video-compress');
    if (!canCompressVideo()) return null;
    const src = new File([clip], 'papic-clip.mp4', { type: clip.type || 'video/mp4' });
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), CLIP_WEB_BUDGET_MS);
    try {
      const web = await compressVideoForWeb(src, { profile: 'web720', signal: ctl.signal });
      if (web === src || web.size <= WEB_COPY_MIN_BYTES || web.size >= clip.size) return null;
      return new Blob([web], { type: 'video/mp4' });
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

/** How long the face pass waits for the page to be idle before it runs anyway. */
export const FACE_IDLE_WAIT_MS = 1500;

type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
};

/**
 * 🧊 An idle moment on the page's thread — `requestIdleCallback`, or (Safari has none) the frame after next plus a
 * short timer, so the work starts between frames rather than in the middle of one. Never waits past `timeoutMs`.
 */
export function idleMoment(timeoutMs = FACE_IDLE_WAIT_MS): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve();
    const w = window as IdleWindow;
    if (typeof w.requestIdleCallback === 'function') {
      w.requestIdleCallback(() => resolve(), { timeout: timeoutMs });
      return;
    }
    const later = () => window.setTimeout(resolve, 50);
    if (typeof w.requestAnimationFrame === 'function') w.requestAnimationFrame(() => w.requestAnimationFrame(later));
    else later();
  });
}

/** How long the page must have gone untouched before the page-thread fallback face pass may run. */
export const FACE_FALLBACK_QUIET_MS = 3000;

let lastInputAtMs = 0;
let watchingInput = false;
/** When did the guest last touch the page (a press, a key)? Watched passively, from the first face pass on. */
function watchInput(): void {
  if (watchingInput || typeof window === 'undefined') return;
  watchingInput = true;
  const mark = () => {
    lastInputAtMs = performance.now();
  };
  for (const type of ['pointerdown', 'touchstart', 'keydown'] as const) window.addEventListener(type, mark, { passive: true, capture: true });
}

/** Wait until nobody has touched the page for `quietMs`, but never past `maxWaitMs`. True when it went quiet in time. */
async function untilUntouched(quietMs: number, maxWaitMs: number): Promise<boolean> {
  const start = performance.now();
  for (;;) {
    const since = performance.now() - lastInputAtMs;
    if (since >= quietMs) return true;
    if (performance.now() - start >= maxWaitMs) return false;
    await new Promise((r) => setTimeout(r, Math.max(50, quietMs - since)));
  }
}

/**
 * Run the on-device face pass on the CLEAN frame (mode_a events only).
 *
 * 🧵 IN THE FACE WORKER (live fault 14 Dec 2026, the owner's iPhone: after the first photo every button stopped
 * answering for a moment — face-api's first read on the page's thread was one task of seconds). `embedFacesOffThread`
 * (lib/face-embed.ts) runs the same face-api read in a Web Worker and returns the same descriptors.
 *
 * ⚡ THE PAGE-THREAD FALLBACK, only where the worker cannot read (no OffscreenCanvas): it waits for an idle moment AND
 * for the guest to have left the page untouched for FACE_FALLBACK_QUIET_MS, and the queue only starts it once the
 * camera is quiet (`untilQuiet`, replayer.ts). A guest still shooting gets a missed tag, never a frozen camera. Its
 * result is unchanged.
 */
export async function faceVectorsFrom(clean: Blob): Promise<{ vectors: number[][]; subjectCenter: { x: number; y: number } | null }> {
  const empty = { vectors: [] as number[][], subjectCenter: null };
  watchInput();
  const { embedFaces, embedFacesOffThread } = await import('@/lib/face-embed');
  const off = await embedFacesOffThread(clean).catch(() => null);
  if (off) return { vectors: off.vectors, subjectCenter: off.subjectCenter };
  if (!(await untilUntouched(FACE_FALLBACK_QUIET_MS, FACE_IDLE_WAIT_MS * 4))) return empty;
  await idleMoment();
  const img = await decode(clean);
  if (!img) return empty;
  try {
    const { w, h } = sizeOf(img);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d')?.drawImage(img, 0, 0);
    const fe = await embedFaces(canvas);
    canvas.width = 0;
    canvas.height = 0;
    return { vectors: fe.vectors, subjectCenter: fe.subjectCenter };
  } catch {
    return empty;
  } finally {
    if ('close' in img && typeof img.close === 'function') img.close();
  }
}
