/**
 * The Papic "develop" worker — the event look, off the page's thread.
 *
 * Receives one frame's RGBA pixels (transferred, not copied) and the shot's
 * optional inputs (Retro's trail, the person mask, faces, a seed), runs the SAME
 * pass the camera always ran (`applyPapicStylePixels`, lib/papic-photo-styles.ts),
 * and transfers the pixels back. On a phone that pass is long enough to freeze
 * the page; here the camera stays pressable while it runs.
 */
import { applyPapicStylePixels, type PapicStyle } from '@/lib/papic-photo-styles';
import { upscaleMask, upscaleRgba } from '@/lib/papic-upscale';

/** A small plane as it crosses to the worker: its bytes and its own size. */
type SmallBuffer = { data: ArrayBuffer; w: number; h: number };

type DevelopRequest = {
  id: number;
  buffer: ArrayBuffer;
  w: number;
  h: number;
  style: PapicStyle;
  /** Retro's trail at HALF size, RGBA — scaled to the frame here, never on the page (live fault 6 Dec 2026). */
  trail?: SmallBuffer | null;
  /** The person mask at the segmenter's 256 px — scaled to the frame here. */
  mask?: SmallBuffer | null;
  faces?: { x: number; y: number; r: number }[] | null;
  seed?: number | null;
};

self.onmessage = (e: MessageEvent<DevelopRequest>) => {
  const { id, buffer, w, h, style, trail, mask, faces, seed } = e.data;
  try {
    const decision = applyPapicStylePixels(new Uint8ClampedArray(buffer), w, h, style, {
      trail: trail ? upscaleRgba({ data: new Uint8ClampedArray(trail.data), w: trail.w, h: trail.h }, w, h) : null,
      mask: mask ? upscaleMask({ data: new Float32Array(mask.data), w: mask.w, h: mask.h }, w, h) : null,
      faces: faces ?? null,
      seed: seed ?? null,
    });
    (self as unknown as Worker).postMessage({ id, buffer, ok: true, decision }, [buffer]);
  } catch {
    (self as unknown as Worker).postMessage({ id, buffer, ok: false, decision: '' }, [buffer]);
  }
};
