// lib/papic-upload/offscreen.ts — the two helpers every Papic worker shares (develop.worker.ts, pieces.worker.ts).
// No DOM at module level: imported only from workers.

/** Can this worker draw (OffscreenCanvas 2D + createImageBitmap — Safari 16.4+, every current Chrome)? */
export function canDrawOffscreen(): boolean {
  try {
    return typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function' && !!new OffscreenCanvas(1, 1).getContext('2d');
  } catch {
    return false;
  }
}

/**
 * WebP, or JPEG where this browser cannot encode WebP — the page's `encodeStill` (prepare.ts) on an OffscreenCanvas.
 * A browser that cannot encode WebP hands back a PNG, so the returned type is checked rather than trusted.
 */
export async function encodeStillOffscreen(canvas: OffscreenCanvas, quality: number): Promise<Blob | null> {
  try {
    const webp = await canvas.convertToBlob({ type: 'image/webp', quality });
    if (webp && webp.type === 'image/webp' && webp.size > 0) return webp;
  } catch {
    /* fall through to JPEG */
  }
  const jpeg = await canvas.convertToBlob({ type: 'image/jpeg', quality });
  return jpeg && jpeg.size > 0 ? jpeg : null;
}
