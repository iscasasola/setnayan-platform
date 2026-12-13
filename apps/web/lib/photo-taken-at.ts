/**
 * lib/photo-taken-at.ts — 📅 THE DATE A PHOTO WAS TAKEN, for a file a person ADDS BY HAND (owner 13 Dec 2026, verbatim:
 * *"Can we still detect the dates, so they are albumed together?"*).
 *
 * Every photo carries `taken_at` + `taken_at_source` (migration 20271386614890). A camera's shot is dated by its
 * shutter (the insert trigger copies `captured_at`). A file added from a device is dated, in this order:
 *
 *   1 · 'exif'           its own EXIF DateTimeOriginal (a video: its `mvhd` creation time), read ON THE PHONE before it
 *                        goes up (`readTakenAt`), or by the server from the stored original when the phone sent none
 *   2 · 'file_modified'  the file's lastModified, when it carries no EXIF, and only when that is not simply "now" (a
 *                        phone's picker stamps a copy it makes with the pick time, which says nothing)
 *   3 · 'uploaded'       the upload minute: nothing better was known
 *
 * Pure. The EXIF readers are the shared ones in `lib/papic-phone-uploads.ts` (one parser, never a second).
 * Held by `photo-taken-at.test.ts`.
 */
import { exifTakenWall, takenAtFromExif, type TakenAt } from './papic-phone-uploads';

export type TakenAtSource = 'shutter' | 'exif' | 'file_modified' | 'uploaded';

/** What a phone may claim for a hand-added file. Never 'shutter' (that is a camera's) or 'uploaded' (the default). */
export type TakenAtClaim = { atMs: number; source: 'exif' | 'file_modified' };

/** A lastModified this close to the pick says only "the phone copied it just now". */
export const LAST_MODIFIED_IS_NOW_MS = 2 * 60 * 1000;
/** A phone clock may run a little fast — the same two minutes the shutter resolver allows (`papic_capture_minute`). */
export const TAKEN_AT_FUTURE_TOLERANCE_MS = 2 * 60 * 1000;
/** Before this, a date is a camera that was never set (1970, 1904), not a photograph. */
export const TAKEN_AT_EARLIEST_MS = Date.UTC(1990, 0, 1);

function believable(atMs: number, nowMs: number): boolean {
  return Number.isFinite(atMs) && atMs >= TAKEN_AT_EARLIEST_MS && atMs <= nowMs + TAKEN_AT_FUTURE_TOLERANCE_MS;
}

/** The phone's claim for one picked file: its EXIF date, else its lastModified (when that is not "now"), else null. */
export function takenAtClaim(exif: TakenAt | null, lastModifiedMs: number | null | undefined, nowMs: number): TakenAtClaim | null {
  if (exif && believable(exif.atMs, nowMs)) return { atMs: exif.atMs, source: 'exif' };
  const lm = typeof lastModifiedMs === 'number' ? lastModifiedMs : NaN;
  if (believable(lm, nowMs) && Math.abs(nowMs - lm) > LAST_MODIFIED_IS_NOW_MS) return { atMs: lm, source: 'file_modified' };
  return null;
}

/** Server: the claim a browser sent, believed only when it is well formed and possible. Anything else → null. */
export function judgedTakenAtClaim(raw: unknown, nowMs: number): TakenAtClaim | null {
  if (!raw || typeof raw !== 'object') return null;
  const { atMs, source } = raw as { atMs?: unknown; source?: unknown };
  if (typeof atMs !== 'number' || (source !== 'exif' && source !== 'file_modified')) return null;
  return believable(atMs, nowMs) ? { atMs: Math.round(atMs), source } : null;
}

/** Server fallback: the EXIF date inside the stored original's first bytes (the phone sent none). */
export function takenAtFromOriginalBytes(bytes: Uint8Array, nowMs: number): TakenAtClaim | null {
  const found = exifTakenWall(bytes);
  const exif = found ? takenAtFromExif(found) : null;
  return exif && believable(exif.atMs, nowMs) ? { atMs: exif.atMs, source: 'exif' } : null;
}
