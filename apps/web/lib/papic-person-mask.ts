// lib/papic-person-mask.ts — the person outline's two plain rules, shared by the page (lib/papic-look-sight.ts) and the
// develop worker (lib/papic-upload/develop.worker.ts). No 'use client' and no DOM: a worker and a test import it.

import type { SmallPlane } from '@/lib/papic-upscale';

/** The long side the segmenter sees. The model itself is 256 px; more only costs time. */
export const MASK_SIDE = 256;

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
