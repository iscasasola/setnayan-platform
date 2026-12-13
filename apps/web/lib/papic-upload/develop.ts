'use client';

// lib/papic-upload/develop.ts — bake the event look into a frame without
// freezing the page. The pixel pass runs in a Web Worker when the browser has
// one; on the page itself otherwise (exactly what the camera always did).
//
// 📸 Owner 2026-12-05 ("PAPIC LOOKS PLAY THEIR TRUE ROLES"): the look may take the
// shot's optional inputs (Retro's trail of live frames, a person mask, faces), and
// RETRO always carries its amber date stamp — drawn HERE, on the page's canvas,
// after the pixels come back (a worker has no fonts). No switch: zero setup.

import { applyPapicStyle, retroStampDate, type PapicShotInputs, type PapicStyle } from '@/lib/papic-photo-styles';
import { upscaleMask, upscaleRgba, type SmallPlane } from '@/lib/papic-upscale';

let worker: Worker | null | undefined;
let seq = 0;
type Reply = { buffer: ArrayBuffer; ok: boolean; decision: string };
const waiting = new Map<number, (r: Reply) => void>();

function developWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./develop.worker.ts', import.meta.url));
    worker.onmessage = (e: MessageEvent<{ id: number } & Reply>) => {
      const done = waiting.get(e.data.id);
      waiting.delete(e.data.id);
      done?.({ buffer: e.data.buffer, ok: e.data.ok, decision: e.data.decision });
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

/** Start the develop worker before the first shot needs it (its script loads and compiles off the shutter). */
export function warmDevelop(): void {
  developWorker();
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

/**
 * Retro's date back (spec 2026-07-21 § 4): amber with a slight bloom, lower right,
 * monospace with letter-spacing — an LED exposing the film. RETRO ONLY, never wrapped.
 */
export function drawRetroStamp(canvas: HTMLCanvasElement, label: string, capturedAtMs: number): void {
  const c = canvas.getContext('2d');
  if (!c || !canvas.width || !canvas.height) return;
  const s = Math.min(canvas.width, canvas.height) / 720;
  const size = Math.max(10, Math.round(21 * s));
  c.save();
  c.textAlign = 'right';
  c.textBaseline = 'alphabetic';
  c.font = `700 ${size}px "Courier New", ui-monospace, monospace`;
  try {
    (c as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${(2.5 * s).toFixed(1)}px`;
  } catch {
    /* older browsers draw without spacing */
  }
  c.shadowColor = 'rgba(255,120,20,.95)';
  c.shadowBlur = 9 * s;
  c.fillStyle = '#ffb347';
  const right = canvas.width - 30 * s;
  const bottom = canvas.height - 30 * s;
  c.fillText(retroStampDate(capturedAtMs), right, bottom);
  if (label) c.fillText(label, right, bottom - 28 * s);
  c.restore();
}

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
