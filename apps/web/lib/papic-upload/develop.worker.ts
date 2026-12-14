/**
 * The Papic "develop" worker — the event look, off the page's thread.
 *
 * Receives one frame's RGBA pixels (transferred, not copied) and the shot's
 * optional inputs (Retro's trail, the person mask, faces, a seed), runs the SAME
 * pass the camera always ran (`applyPapicStylePixels`, lib/papic-photo-styles.ts),
 * and transfers the pixels back. On a phone that pass is long enough to freeze
 * the page; here the camera stays pressable while it runs.
 *
 * 🧵 THE WHOLE SHOT, OFF THE PAGE (live fault 14 Dec 2026, the owner's iPhone: after the first photo every button
 * stopped answering for a moment). A `shot` request carries the frame as an ImageBitmap (transferred); this worker
 * reads its pixels, makes the mode_a clean face copy (asked for only under the Mode-A gate, before the look), runs
 * the look, draws Retro's stamp, and encodes the full JPEG and the small thumbnail — the full-size read-back,
 * write-back and encodes the page used to do itself. Same qualities, same sizes, same pixels. A worker that cannot draw
 * (no OffscreenCanvas) answers `unsupported`, and the page develops the shot as before.
 */
import { applyPapicStylePixels, type PapicStyle } from '@/lib/papic-photo-styles';
import { upscaleMask, upscaleRgba } from '@/lib/papic-upscale';
import { drawRetroStamp } from '@/lib/papic-retro-stamp';
import { fitLongEdge } from './fit';
import { canDrawOffscreen, encodeStillOffscreen } from './offscreen';
import { getSegmenter } from '@/lib/papic-look-sight';
import { MASK_SIDE, maskFromConfidence } from '@/lib/papic-person-mask';
import type { SmallPlane } from '@/lib/papic-upscale';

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

/** A whole shot: the frame as an ImageBitmap, and what to make of it. */
type ShotRequest = {
  kind: 'shot';
  id: number;
  bitmap: ImageBitmap;
  style: PapicStyle;
  trail?: SmallBuffer | null;
  mask?: SmallBuffer | null;
  faces?: { x: number; y: number; r: number }[] | null;
  seed?: number | null;
  /** Read the person outline HERE, from the clean frame (the page did not — `masks` answered true). */
  segment?: boolean;
  /** mode_a only: the CLEAN copy for the on-device face pass (long edge, quality), made BEFORE the look. */
  faceCopy: { edge: number; quality: number } | null;
  /** The full photo's JPEG quality. */
  jpegQuality: number;
  /** The small copy for the thumbnail and "My shots". */
  thumb: { edge: number; quality: number };
  stamp: { label: string; capturedAtMs: number } | null;
};

export type ShotReply = {
  id: number;
  ok: boolean;
  unsupported?: boolean;
  decision?: string;
  blob?: Blob | null;
  small?: Blob | null;
  faceSource?: Blob | null;
  /** `segment` was asked for but the segmenter could not run here. */
  maskFailed?: boolean;
  /** The answer to a `warmMask`: this worker can read the outline. */
  masks?: boolean;
};

/**
 * 📸 The person outline, read in this worker (14 Dec 2026 — on the page MediaPipe's read was one of the last long
 * tasks after a shot): the SAME segmenter and options as the page (`getSegmenter`, lib/papic-look-sight.ts), the same
 * 256 px copy of the CLEAN frame, the same quantising (`maskFromConfidence`). Shape only — no face is recognised,
 * nothing is kept. `undefined` = the segmenter could not run here (the page then reads it instead).
 */
async function outlineOf(canvas: OffscreenCanvas): Promise<SmallPlane<Float32Array> | null | undefined> {
  const seg = await getSegmenter();
  if (!seg) return undefined;
  try {
    const w = canvas.width;
    const h = canvas.height;
    const k = MASK_SIDE / Math.max(w, h);
    const small = new OffscreenCanvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
    small.getContext('2d')?.drawImage(canvas, 0, 0, small.width, small.height);
    const result = seg.segment(small as unknown as HTMLCanvasElement);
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
    return undefined;
  }
}

/** Load the segmenter here and run it once on a blank frame (its first read builds the delegate). True when it can read. */
async function warmOutline(): Promise<boolean> {
  if (!canDrawOffscreen()) return false;
  const seg = await getSegmenter();
  if (!seg) return false;
  try {
    const c = new OffscreenCanvas(MASK_SIDE, MASK_SIDE);
    c.getContext('2d')?.fillRect(0, 0, MASK_SIDE, MASK_SIDE);
    seg.segment(c as unknown as HTMLCanvasElement).close();
    return true;
  } catch {
    return false;
  }
}

async function developShot(req: ShotRequest): Promise<ShotReply> {
  const { id, bitmap, style } = req;
  if (!canDrawOffscreen()) {
    bitmap.close();
    return { id, ok: false, unsupported: true };
  }
  const w = bitmap.width;
  const h = bitmap.height;
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D | null;
  if (!ctx || !w || !h) {
    bitmap.close();
    return { id, ok: false, unsupported: true };
  }
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  // 🔒 mode_a's clean copy — the frame before the look (the look would wreck face-api's descriptors). The page's
  // `resizeTo(canvas, 1280, 0.85)`: fit the long edge, high-quality smoothing, WebP or JPEG. No mark, ever.
  let faceSource: Blob | null = null;
  if (req.faceCopy) {
    try {
      const fit = fitLongEdge(w, h, req.faceCopy.edge);
      const fc = new OffscreenCanvas(fit.w, fit.h);
      const fctx = fc.getContext('2d');
      if (fctx) {
        fctx.imageSmoothingEnabled = true;
        fctx.imageSmoothingQuality = 'high';
        fctx.drawImage(canvas, 0, 0, fit.w, fit.h);
        faceSource = await encodeStillOffscreen(fc, req.faceCopy.quality);
      }
      fc.width = 0;
      fc.height = 0;
    } catch {
      faceSource = null; // best-effort — a face-tag miss never affects the photo
    }
  }
  // The outline is read from the CLEAN frame, before the look — here when the page asked, else the page's own.
  let small: SmallPlane<Float32Array> | null = req.mask ? { data: new Float32Array(req.mask.data), w: req.mask.w, h: req.mask.h } : null;
  if (req.segment) {
    const read = await outlineOf(canvas);
    if (read === undefined) {
      canvas.width = 0;
      canvas.height = 0;
      return { id, ok: false, maskFailed: true };
    }
    small = read;
  }
  const image = ctx.getImageData(0, 0, w, h);
  const decision = applyPapicStylePixels(image.data, w, h, style, {
    trail: req.trail ? upscaleRgba({ data: new Uint8ClampedArray(req.trail.data), w: req.trail.w, h: req.trail.h }, w, h) : null,
    mask: small ? upscaleMask(small, w, h) : null,
    faces: req.faces ?? null,
    seed: req.seed ?? null,
  });
  ctx.putImageData(image, 0, 0);
  if (style === 'RETRO' && req.stamp) drawRetroStamp(canvas, req.stamp.label, req.stamp.capturedAtMs);
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: req.jpegQuality });
  // The page's `smallThumb`: ≤ 320 px long edge, default smoothing, JPEG 0.7 — the look already on it.
  let thumb: Blob | null = null;
  try {
    const scale = Math.min(1, req.thumb.edge / Math.max(w, h));
    const sc = new OffscreenCanvas(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
    sc.getContext('2d')?.drawImage(canvas, 0, 0, sc.width, sc.height);
    thumb = await sc.convertToBlob({ type: 'image/jpeg', quality: req.thumb.quality });
    sc.width = 0;
    sc.height = 0;
  } catch {
    thumb = null;
  }
  canvas.width = 0;
  canvas.height = 0;
  return { id, ok: true, decision, blob: blob && blob.size > 0 ? blob : null, small: thumb, faceSource };
}

self.onmessage = (e: MessageEvent<DevelopRequest | ShotRequest | { kind: 'warmMask'; id: number }>) => {
  if ('kind' in e.data && e.data.kind === 'warmMask') {
    const id = e.data.id;
    void warmOutline()
      .catch(() => false)
      .then((masks) => (self as unknown as Worker).postMessage({ id, ok: true, masks }));
    return;
  }
  if ('kind' in e.data && e.data.kind === 'shot') {
    const req = e.data;
    void developShot(req)
      .catch((): ShotReply => ({ id: req.id, ok: false }))
      .then((reply) => (self as unknown as Worker).postMessage(reply));
    return;
  }
  const { id, buffer, w, h, style, trail, mask, faces, seed } = e.data as DevelopRequest;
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
