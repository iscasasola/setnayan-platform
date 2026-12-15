/**
 * The Papic copy-maker, OFF the page's thread (live fault 14 Dec 2026, the owner's iPhone: after the first photo every
 * button stopped answering for a moment). The upload queue makes each photo's thumbnail, tile and display copy
 * (lib/papic-upload/prepare.ts `makePhotoPieces`) and a clip's poster (`makePoster`); on the page that is a full-size
 * decode, three resizes and three encodes. Here the same work runs in a worker:
 *
 *   · the SAME sizes and qualities (the caller hands them over — prepare.ts owns them), the SAME fit (`fitLongEdge`),
 *     the same high-quality smoothing, WebP where the browser can encode it and JPEG otherwise (the returned type is
 *     checked, never trusted, exactly as `encodeStill` does on the page);
 *   · 🏷 THE MARK on the copies only (`paintMarkArt`, the one painter the page uses too), from the mark's picture the
 *     page decoded once (a worker cannot decode an SVG). The ORIGINAL never comes here and is never marked.
 *
 * A browser whose worker cannot draw (no OffscreenCanvas) answers `unsupported`, and the page makes the copies as it
 * always did.
 */
import { paintMarkArt, type PapicMark } from '@/lib/papic-photo-mark';
import { fitLongEdge } from './fit';
import { canDrawOffscreen, encodeStillOffscreen } from './offscreen';

export type PiecesRequest = {
  id: number;
  /** The saved photo (or a clip's poster frame) — decoded here. */
  blob: Blob;
  /** One copy per entry: its long edge and its encode quality. */
  tiers: { edge: number; quality: number }[];
  mark: PapicMark | null;
  /** The mark's picture, decoded on the page (null for a lettered monogram). */
  art: ImageBitmap | null;
};

export type PiecesReply = { id: number; ok: boolean; unsupported?: boolean; blobs?: (Blob | null)[] };

const post = (msg: PiecesReply) => (self as unknown as Worker).postMessage(msg);

self.onmessage = (e: MessageEvent<PiecesRequest>) => {
  const { id, blob, tiers, mark, art } = e.data;
  void (async () => {
    if (!canDrawOffscreen()) return post({ id, ok: false, unsupported: true });
    let img: ImageBitmap | null = null;
    try {
      img = await createImageBitmap(blob);
      const blobs: (Blob | null)[] = [];
      for (const t of tiers) {
        const fit = fitLongEdge(img.width, img.height, t.edge);
        const canvas = new OffscreenCanvas(fit.w, fit.h);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          blobs.push(null);
          continue;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, fit.w, fit.h);
        if (mark) paintMarkArt(ctx, fit.w, fit.h, mark, art ? { src: art, w: art.width, h: art.height } : null);
        blobs.push(await encodeStillOffscreen(canvas, t.quality));
        canvas.width = 0;
        canvas.height = 0;
      }
      post({ id, ok: true, blobs });
    } catch {
      post({ id, ok: false });
    } finally {
      img?.close();
    }
  })();
};
