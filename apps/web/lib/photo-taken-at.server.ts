import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { R2_BUCKETS, requireR2Client } from '@/lib/r2';
import { parseR2Ref } from '@/lib/nsfw-screen';
import { takenAtFromOriginalBytes, type TakenAtClaim } from '@/lib/photo-taken-at';

/**
 * lib/photo-taken-at.server.ts — 📅 the two server steps that date a HAND-ADDED file (owner 13 Dec 2026; the rules are
 * `lib/photo-taken-at.ts`). Called only by `recordSeatCapture`, for a host camera's seat AND the Add photos door
 * (`papicSeatCaptureSource` = 'upload'). Both are best-effort: a date that cannot be written never touches the photo.
 */

/** How much of the original is read for its EXIF — the same window the phone reads (`readTakenAt`). */
const ORIGINAL_HEAD_BYTES = 1024 * 1024;

/**
 * Write the taken date of one hand-added photo. With no claim the row is marked 'uploaded' — the insert trigger dated it
 * by `captured_at`, which for a hand-added file is the upload minute, not a shutter.
 */
export async function writeHandAddedTakenAt(
  admin: SupabaseClient,
  photoId: string,
  claim: TakenAtClaim | null,
): Promise<boolean> {
  const patch = claim
    ? { taken_at: new Date(claim.atMs).toISOString(), taken_at_source: claim.source }
    : { taken_at_source: 'uploaded' };
  const { error } = await admin.from('papic_photos').update(patch).eq('photo_id', photoId);
  if (error) console.error('[supabase-error] lib/photo-taken-at.server.ts · from:papic_photos.update(taken_at)', error);
  return !error;
}

/**
 * 🛟 THE SERVER FALLBACK: read the EXIF date out of the stored original's first bytes (a ranged GET, never the whole
 * file). Run BEFORE the event's fidelity step re-encodes the original (which drops its metadata). null on anything.
 */
export async function takenAtFromStoredOriginal(r2Ref: string, nowMs: number = Date.now()): Promise<TakenAtClaim | null> {
  try {
    const { bucket, key } = parseR2Ref(r2Ref);
    if (!bucket || !(Object.values(R2_BUCKETS) as string[]).includes(bucket)) return null;
    const out = await requireR2Client().send(
      new GetObjectCommand({ Bucket: bucket, Key: key, Range: `bytes=0-${ORIGINAL_HEAD_BYTES - 1}` }),
    );
    const body = out.Body as { transformToByteArray?: () => Promise<Uint8Array> } | undefined;
    if (!body?.transformToByteArray) return null;
    return takenAtFromOriginalBytes(await body.transformToByteArray(), nowMs);
  } catch {
    return null;
  }
}
