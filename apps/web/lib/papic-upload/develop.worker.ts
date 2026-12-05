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

type DevelopRequest = {
  id: number;
  buffer: ArrayBuffer;
  w: number;
  h: number;
  style: PapicStyle;
  trail?: ArrayBuffer | null;
  mask?: ArrayBuffer | null;
  faces?: { x: number; y: number; r: number }[] | null;
  seed?: number | null;
};

self.onmessage = (e: MessageEvent<DevelopRequest>) => {
  const { id, buffer, w, h, style, trail, mask, faces, seed } = e.data;
  try {
    const decision = applyPapicStylePixels(new Uint8ClampedArray(buffer), w, h, style, {
      trail: trail ? new Uint8ClampedArray(trail) : null,
      mask: mask ? new Float32Array(mask) : null,
      faces: faces ?? null,
      seed: seed ?? null,
    });
    (self as unknown as Worker).postMessage({ id, buffer, ok: true, decision }, [buffer]);
  } catch {
    (self as unknown as Worker).postMessage({ id, buffer, ok: false, decision: '' }, [buffer]);
  }
};
