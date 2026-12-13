/**
 * apps/web/lib/countdown-video-photos.ts — ⏳ THE COUNTDOWN VIDEO'S PHOTO LIST (owner, planning session 7 Dec 2026):
 *
 *   · the couple is asked for 60 photos (`COUNTDOWN_PHOTOS_ASKED`); a render is allowed from 30 (`COUNTDOWN_PHOTOS_MIN`,
 *     the builder's call, lib/countdown-video.ts);
 *   · the grid STARTS pre-filled from photos already on Setnayan — the Event Hub's own photos (`events.our_photos`) and
 *     the Story gallery's uploads (`event_editorial.draft_json.galleryUploads`), the same two sources the Event Hub
 *     gallery reads (app/[slug]/_components/editorial/data.ts `manualGalleryPhotos` · `galleryUploadRefs`);
 *   · order = date taken, oldest first; the couple can drag to reorder. Once they drag, the list is theirs
 *     (`ordered_by_hand`): a new photo goes to the end instead of being sorted in. A photo with no date taken (the
 *     Hub's photos carry none) sorts after every dated one, in the order it came.
 *
 * Pure: the page, the server action and the tests read the same rules.
 */
import { cleanCaption, COUNTDOWN_CAPTION_MAX, COUNTDOWN_PHOTOS_ASKED } from './countdown-video';

export type CountdownPhoto = {
  /** `r2://setnayan-media/<key>` — the public media bucket only (the canvas must be able to read it). */
  ref: string;
  /** When it was taken (EXIF, read on the device before the photo is shrunk), ISO; null = not known. */
  takenAt: string | null;
};

const MEDIA_REF = /^r2:\/\/setnayan-media\/[^\s]+$/;

/**
 * The event's own Papic library — where a photo uploaded for the countdown lands (owner 8 Dec 2026: it costs 1 Papic
 * credit and is kept like any Papic photo, never in a countdown-only folder that dies with the video).
 */
export function countdownLibraryPrefix(eventId: string): string {
  return `papic/event-${eventId}/`;
}

/** A ref is one of the media bucket's, and one this event may use: a photo in its own Papic library (uploaded here or
 * anywhere else in the event), its Story gallery uploads, or a photo the Event Hub already shows (`ourPhotos`).
 * Anything else is refused. */
export function countdownRefAllowed(ref: string, eventId: string, ourPhotos: readonly string[]): boolean {
  if (!MEDIA_REF.test(ref)) return false;
  const key = ref.slice('r2://setnayan-media/'.length);
  if (key.includes('..')) return false;
  if (key.startsWith(countdownLibraryPrefix(eventId))) return true;
  if (key.startsWith(`editorial/${eventId}/`)) return true;
  return ourPhotos.includes(ref);
}

function takenMs(p: CountdownPhoto): number {
  const ms = p.takenAt ? Date.parse(p.takenAt) : NaN;
  return Number.isFinite(ms) ? ms : Infinity;
}

/** Date taken, oldest first; undated photos after, in their current order (a stable sort). */
export function sortByTakenAt(photos: readonly CountdownPhoto[]): CountdownPhoto[] {
  return photos
    .map((p, i) => ({ p, i }))
    .sort((a, b) => takenMs(a.p) - takenMs(b.p) || a.i - b.i)
    .map(({ p }) => p);
}

/** Add photos: never twice, never past 60; sorted by date taken unless the couple ordered the list by hand. */
export function addCountdownPhotos(
  list: readonly CountdownPhoto[],
  added: readonly CountdownPhoto[],
  orderedByHand: boolean,
): CountdownPhoto[] {
  const seen = new Set(list.map((p) => p.ref));
  const fresh: CountdownPhoto[] = [];
  for (const p of added) {
    if (seen.has(p.ref)) continue;
    seen.add(p.ref);
    fresh.push(p);
  }
  const room = Math.max(0, COUNTDOWN_PHOTOS_ASKED - list.length);
  const next = [...list, ...fresh.slice(0, room)];
  return orderedByHand ? next : sortByTakenAt(next);
}

/** Move the photo at `from` to `to` (a drag). Out-of-range indices change nothing. */
export function moveCountdownPhoto(list: readonly CountdownPhoto[], from: number, to: number): CountdownPhoto[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list];
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved!);
  return next;
}

/** The stored list, cleaned: well-formed entries only, allowed refs only, no repeats, at most 60. */
export function cleanCountdownPhotos(raw: unknown, eventId: string, ourPhotos: readonly string[]): CountdownPhoto[] {
  if (!Array.isArray(raw)) return [];
  const out: CountdownPhoto[] = [];
  const seen = new Set<string>();
  for (const v of raw) {
    if (!v || typeof v !== 'object') continue;
    const ref = (v as { ref?: unknown }).ref;
    const takenAt = (v as { takenAt?: unknown }).takenAt;
    if (typeof ref !== 'string' || seen.has(ref) || !countdownRefAllowed(ref, eventId, ourPhotos)) continue;
    const ms = typeof takenAt === 'string' ? Date.parse(takenAt) : NaN;
    seen.add(ref);
    out.push({ ref, takenAt: Number.isFinite(ms) ? new Date(ms).toISOString() : null });
    if (out.length >= COUNTDOWN_PHOTOS_ASKED) break;
  }
  return out;
}

/**
 * The first grid, before the couple saved anything: the photos already on Setnayan — the Event Hub's photos, then the
 * Story gallery's — media refs only, no repeats, at most 60. They carry no date taken, so they keep this order.
 */
export function prefillCountdownPhotos(ourPhotos: readonly string[], galleryUploads: readonly string[]): CountdownPhoto[] {
  const out: CountdownPhoto[] = [];
  const seen = new Set<string>();
  for (const ref of [...ourPhotos, ...galleryUploads]) {
    if (typeof ref !== 'string' || !MEDIA_REF.test(ref) || seen.has(ref)) continue;
    seen.add(ref);
    out.push({ ref, takenAt: null });
    if (out.length >= COUNTDOWN_PHOTOS_ASKED) break;
  }
  return out;
}

/**
 * The save's body (`POST /api/countdown-video/[eventId]`, op `save`), checked field by field. Null = malformed: a list
 * longer than 60, a repeat, a non-string ref or a missing shape is REFUSED, never trimmed into something the couple
 * did not send. Whether each ref may be used is the save's own check (`countdownRefAllowed`).
 */
export function parseCountdownSetup(raw: unknown): {
  photos: CountdownPhoto[];
  orderedByHand: boolean;
  caption: string | null;
  captionTooLong: boolean;
  shape: string;
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Record<string, unknown>;
  if (!Array.isArray(b.photos) || b.photos.length > COUNTDOWN_PHOTOS_ASKED) return null;
  const photos: CountdownPhoto[] = [];
  const seen = new Set<string>();
  for (const p of b.photos) {
    if (!p || typeof p !== 'object') return null;
    const ref = (p as { ref?: unknown }).ref;
    const takenAt = (p as { takenAt?: unknown }).takenAt;
    if (typeof ref !== 'string' || seen.has(ref)) return null;
    const ms = typeof takenAt === 'string' ? Date.parse(takenAt) : NaN;
    seen.add(ref);
    photos.push({ ref, takenAt: Number.isFinite(ms) ? new Date(ms).toISOString() : null });
  }
  if (typeof b.shape !== 'string') return null;
  const rawCaption = typeof b.caption === 'string' ? b.caption : '';
  return {
    photos,
    orderedByHand: b.orderedByHand === true,
    caption: cleanCaption(rawCaption),
    captionTooLong: rawCaption.trim().length > COUNTDOWN_CAPTION_MAX,
    shape: b.shape,
  };
}
