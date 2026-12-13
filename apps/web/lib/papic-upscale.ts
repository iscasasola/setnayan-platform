/**
 * ⚡ THE SHOT'S INPUTS ARRIVE SMALL (live fault 6 Dec 2026, the owner's iPhone: the ✕ "lags and doesnt want to be
 * pressed" after a shot). The person mask (256 px from the segmenter) and Retro's trail (half size) used to be blown
 * up to the full frame ON THE PAGE — a full-size read-back and a loop over every pixel, which froze the camera after
 * each shot. The camera now hands them over at their own size and the develop worker scales them here, off the
 * page's thread. Bilinear on pixel centres — what the browser's own smoothed scale did.
 */
export type SmallPlane<T extends Float32Array | Uint8ClampedArray> = { data: T; w: number; h: number };

/** Source index and weight for each target column/row (pixel-centre bilinear, clamped at the edges). */
function bilinearAxis(src: number, dst: number): { i0: Int32Array; i1: Int32Array; f: Float32Array } {
  const i0 = new Int32Array(dst);
  const i1 = new Int32Array(dst);
  const f = new Float32Array(dst);
  const k = src / dst;
  for (let d = 0; d < dst; d += 1) {
    const s = Math.min(src - 1, Math.max(0, (d + 0.5) * k - 0.5));
    const a = Math.floor(s);
    i0[d] = a;
    i1[d] = Math.min(src - 1, a + 1);
    f[d] = s - a;
  }
  return { i0, i1, f };
}

/** A small 0..1 mask, scaled to w × h. */
export function upscaleMask(src: SmallPlane<Float32Array>, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  if (!src.w || !src.h || src.data.length < src.w * src.h) return out;
  const X = bilinearAxis(src.w, w);
  const Y = bilinearAxis(src.h, h);
  const d = src.data;
  for (let y = 0; y < h; y += 1) {
    const r0 = Y.i0[y]! * src.w;
    const r1 = Y.i1[y]! * src.w;
    const fy = Y.f[y]!;
    const row = y * w;
    for (let x = 0; x < w; x += 1) {
      const a = X.i0[x]!;
      const b = X.i1[x]!;
      const fx = X.f[x]!;
      const top = d[r0 + a]! + (d[r0 + b]! - d[r0 + a]!) * fx;
      const bot = d[r1 + a]! + (d[r1 + b]! - d[r1 + a]!) * fx;
      out[row + x] = top + (bot - top) * fy;
    }
  }
  return out;
}

/** A small RGBA frame, scaled to w × h. */
export function upscaleRgba(src: SmallPlane<Uint8ClampedArray>, w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  if (!src.w || !src.h || src.data.length < src.w * src.h * 4) return out;
  const X = bilinearAxis(src.w, w);
  const Y = bilinearAxis(src.h, h);
  const d = src.data;
  const sw4 = src.w * 4;
  for (let y = 0; y < h; y += 1) {
    const r0 = Y.i0[y]! * sw4;
    const r1 = Y.i1[y]! * sw4;
    const fy = Y.f[y]!;
    let o = y * w * 4;
    for (let x = 0; x < w; x += 1) {
      const a = X.i0[x]! * 4;
      const b = X.i1[x]! * 4;
      const fx = X.f[x]!;
      for (let c = 0; c < 4; c += 1) {
        const top = d[r0 + a + c]! + (d[r0 + b + c]! - d[r0 + a + c]!) * fx;
        const bot = d[r1 + a + c]! + (d[r1 + b + c]! - d[r1 + a + c]!) * fx;
        out[o + c] = top + (bot - top) * fy;
      }
      o += 4;
    }
  }
  return out;
}
