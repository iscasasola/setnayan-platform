'use client';

// lib/papic-upload/develop.ts — bake the event look into a frame without
// freezing the page. The pixel pass runs in a Web Worker when the browser has
// one; on the page itself otherwise (exactly what the camera always did).
//
// 📸 Owner 2026-12-05 ("PAPIC LOOKS PLAY THEIR TRUE ROLES"): the look may take the
// shot's optional inputs (Retro's trail of live frames, a person mask, faces), and
// RETRO always carries its amber date stamp — drawn HERE, on the page's canvas,
// after the pixels come back (a worker has no fonts). No switch: zero setup.

import { applyPapicStyle, type PapicShotInputs, type PapicStyle } from '@/lib/papic-photo-styles';
import { drawRetroStamp } from '@/lib/papic-retro-stamp';

export { drawRetroStamp };
import { upscaleMask, upscaleRgba, type SmallPlane } from '@/lib/papic-upscale';

let worker: Worker | null | undefined;
let seq = 0;
type Reply = { buffer: ArrayBuffer; ok: boolean; decision: string };
/** A whole shot developed in the worker (`develop.worker.ts` `developShot`). */
type ShotReplyLike = {
  ok: boolean;
  unsupported?: boolean;
  decision?: string;
  blob?: Blob | null;
  small?: Blob | null;
  faceSource?: Blob | null;
  maskFailed?: boolean;
  masks?: boolean;
};
type AnyReply = Reply & ShotReplyLike;
const waiting = new Map<number, (r: AnyReply) => void>();

function developWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./develop.worker.ts', import.meta.url));
    worker.onmessage = (e: MessageEvent<{ id: number } & AnyReply>) => {
      const done = waiting.get(e.data.id);
      waiting.delete(e.data.id);
      done?.(e.data);
    };
    worker.onerror = () => {
      worker = null;
      for (const [, done] of waiting) done({ buffer: new ArrayBuffer(0), ok: false, decision: '' });
      waiting.clear();
    };
  } catch {
    worker = null;
  }
  return worker;
}

let masksReady: Promise<boolean> | null = null;
/** Ask the develop worker one thing and wait for its answer. */
function askDevelop(wk: Worker, msg: Record<string, unknown>, transfer: Transferable[] = []): Promise<AnyReply> {
  const id = ++seq;
  return new Promise<AnyReply>((resolve) => {
    waiting.set(id, resolve);
    wk.postMessage({ ...msg, id }, transfer);
  });
}

/**
 * Start the develop worker before the first shot needs it (its script loads and compiles off the shutter), and have
 * it load the person-outline reader and run it once on a blank frame — in the worker, not on the page.
 */
export function warmDevelop(): void {
  void developWorkerMasks();
}

/**
 * Can the develop worker read the person outline itself (MediaPipe in a worker: OffscreenCanvas + importScripts)?
 * Asked once; false means the page reads it, as before (`personMaskFor`, lib/papic-look-sight.ts).
 */
export function developWorkerMasks(): Promise<boolean> {
  if (masksReady) return masksReady;
  const wk = developWorker();
  if (!wk || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') return (masksReady = Promise.resolve(false));
  masksReady = askDevelop(wk, { kind: 'warmMask' }).then((r) => r.masks === true);
  return masksReady;
}

/**
 * ⚡ The shot's inputs as the camera reads them — SMALL (the 256 px person mask, Retro's half-size trail). The worker
 * scales them to the frame (`upscaleMask` / `upscaleRgba`), so no full-size pixel work runs on the page (live fault
 * 6 Dec 2026). Only the page-thread fallback, used when there is no worker, scales them here.
 */
export type DevelopInputs = Omit<PapicShotInputs, 'mask' | 'trail'> & {
  mask?: SmallPlane<Float32Array> | null;
  trail?: SmallPlane<Uint8ClampedArray> | null;
};

/** The inputs at the frame's own size — for the page-thread fallback only. */
function fullSize(inputs: DevelopInputs, w: number, h: number): PapicShotInputs {
  return {
    ...inputs,
    mask: inputs.mask ? upscaleMask(inputs.mask, w, h) : null,
    trail: inputs.trail ? upscaleRgba(inputs.trail, w, h) : null,
  };
}

export type DevelopOptions = {
  inputs?: DevelopInputs;
  /** Retro's date stamp: the short label (first names, may be empty) and the shutter time. */
  stamp?: { label: string; capturedAtMs: number };
};

/** Apply the look to the canvas in place. Resolves with what the look decided once the pixels are back. */
export async function developCanvas(canvas: HTMLCanvasElement, style: PapicStyle, opts: DevelopOptions = {}): Promise<string> {
  const inputs = opts.inputs ?? {};
  const finish = (decision: string) => {
    if (style === 'RETRO' && opts.stamp) drawRetroStamp(canvas, opts.stamp.label, opts.stamp.capturedAtMs);
    return decision;
  };
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const w = canvas.width;
  const h = canvas.height;
  const wk = developWorker();
  if (!ctx || !w || !h || !wk) return finish(applyPapicStyle(canvas, style, fullSize(inputs, w, h)));
  const image = ctx.getImageData(0, 0, w, h);
  const id = ++seq;
  // The small trail and mask are copied for the worker (the page may still hold them), the frame is transferred.
  const trail = inputs.trail ? { data: inputs.trail.data.slice().buffer, w: inputs.trail.w, h: inputs.trail.h } : null;
  const mask = inputs.mask ? { data: inputs.mask.data.slice().buffer, w: inputs.mask.w, h: inputs.mask.h } : null;
  const transfer: ArrayBuffer[] = [image.data.buffer];
  if (trail) transfer.push(trail.data);
  if (mask) transfer.push(mask.data);
  const result = await new Promise<Reply>((resolve) => {
    waiting.set(id, resolve);
    wk.postMessage(
      { id, buffer: image.data.buffer, w, h, style, trail, mask, faces: inputs.faces ?? null, seed: inputs.seed ?? null },
      transfer,
    );
  });
  if (!result.ok || result.buffer.byteLength !== w * h * 4) {
    // The worker failed: the frame's pixels are still on the canvas (getImageData
    // copied them), so do the pass here instead.
    return finish(applyPapicStyle(canvas, style, fullSize(inputs, w, h)));
  }
  ctx.putImageData(new ImageData(new Uint8ClampedArray(result.buffer), w, h), 0, 0);
  return finish(result.decision);
}

/** The worker said it cannot draw (no OffscreenCanvas): every later shot develops on the page, as before. */
let shotUnsupported = false;

export type DevelopedShot = {
  /** The full photo, look baked in, JPEG at the asked quality. */
  blob: Blob | null;
  /** The ≤ 320 px JPEG for the thumbnail and "My shots". */
  small: Blob | null;
  /** mode_a only: the clean copy (before the look) for the on-device face pass. */
  faceSource: Blob | null;
  decision: string;
};

/**
 * 🧵 THE WHOLE SHOT, OFF THE PAGE (live fault 14 Dec 2026, the owner's iPhone: after the first photo every button
 * stopped answering for a moment). The frame leaves the page as an ImageBitmap (`createImageBitmap` — no pixel
 * read-back here); the develop worker reads it, makes the mode_a clean copy (only when `faceCopy` is asked for, under
 * the caller's Mode-A gate), runs the look, stamps Retro and encodes the full JPEG and the small copy. The page never
 * touches the 3.7 MP of pixels. Same inputs, qualities and sizes as `developCanvas` + `canvas.toBlob` + `smallThumb`.
 *
 * Null when this browser cannot (no worker, no createImageBitmap, no OffscreenCanvas in the worker, a failed pass):
 * the canvas is left exactly as it was, and the caller develops it on the page as before.
 */
export async function developShotOffThread(
  canvas: HTMLCanvasElement,
  style: PapicStyle,
  opts: DevelopOptions & {
    faceCopy: { edge: number; quality: number } | null;
    jpegQuality: number;
    thumb: { edge: number; quality: number };
    /** Read the person outline in the worker (only when `developWorkerMasks()` said it can). */
    segment?: boolean;
  },
): Promise<DevelopedShot | null> {
  if (shotUnsupported || typeof createImageBitmap !== 'function') return null;
  const w = canvas.width;
  const h = canvas.height;
  const wk = developWorker();
  if (!w || !h || !wk) return null;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(canvas);
  } catch {
    return null;
  }
  const inputs = opts.inputs ?? {};
  const trail = inputs.trail ? { data: inputs.trail.data.slice().buffer, w: inputs.trail.w, h: inputs.trail.h } : null;
  const mask = inputs.mask ? { data: inputs.mask.data.slice().buffer, w: inputs.mask.w, h: inputs.mask.h } : null;
  const transfer: Transferable[] = [bitmap];
  if (trail) transfer.push(trail.data);
  if (mask) transfer.push(mask.data);
  const r = await askDevelop(
    wk,
    {
      kind: 'shot',
      bitmap,
      style,
      trail,
      mask,
      segment: opts.segment === true,
      faces: inputs.faces ?? null,
      seed: inputs.seed ?? null,
      faceCopy: opts.faceCopy,
      jpegQuality: opts.jpegQuality,
      thumb: opts.thumb,
      stamp: opts.stamp ?? null,
    },
    transfer,
  );
  // The worker could not read the outline after all: the page reads it from now on (and for this shot).
  if (r.maskFailed) masksReady = Promise.resolve(false);
  if (r.unsupported) shotUnsupported = true;
  if (!r.ok || !r.blob) return null;
  return { blob: r.blob, small: r.small ?? null, faceSource: r.faceSource ?? null, decision: r.decision ?? '' };
}
