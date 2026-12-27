/**
 * lib/papic-save-to-photos.ts — 📲 SAVE TO PHOTOS in the guest camera's My shots (owner 14 Dec 2026: "Papic photos
 * don't land in the guest's own phone Photos app"). A website cannot write to Photos by itself; the phone's share
 * sheet can ("Save Images"), one tap. This module is the pure half, so its rules are executed by a test:
 *
 *   • WHICH COPY — the shot as taken while this phone still holds it (the uploader's `localOriginal`), else the served
 *     copy (`/api/papic/my-shots-save`), else a served URL the sheet already shows. Never the sheet's own small
 *     `blob:` thumbnail: a shot with no real copy in reach is counted as missed, never saved small and called saved.
 *   • HOW MANY AT ONCE — the iPhone share sheet takes many files, but a very large hand-over can fail: at most
 *     `SAVE_BATCH_FILES` files and `SAVE_BATCH_BYTES` per tap; the rest wait for "Save next N".
 *   • THE NAMES — `setnayan-<event>-<n>.jpg` / `.mp4`, `n` counted from the OLDEST shot, so a new shot never renames
 *     the ones before it.
 *
 * The share itself is `shareFilesOrDownload` (lib/save-to-device.ts); the button is
 * `app/papic/guest/_components/save-to-photos.tsx`. 🔒 lib/papic-save-to-photos.test.ts.
 */

import { formatCount } from './format-number';

/** Files handed to the share sheet in one tap. */
export const SAVE_BATCH_FILES = 20;
/** Bytes handed to the share sheet in one tap (a single larger file still goes alone). */
export const SAVE_BATCH_BYTES = 100 * 1024 * 1024;

/** The event's name as a file-name word: lower case, letters and digits, hyphens; `papic` when nothing is left. */
export function eventFileSlug(name: string | null | undefined): string {
  const slug = (name ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return slug || 'papic';
}

/** The file's extension from its type — a photo `.jpg`, a clip `.mp4` unless the phone recorded another container. */
export function saveExtension(type: string, media: 'photo' | 'clip'): string {
  const t = type.toLowerCase();
  if (t.includes('webm')) return 'webm';
  if (t.includes('quicktime')) return 'mov';
  if (t.includes('mp4')) return 'mp4';
  if (t.includes('png')) return 'png';
  if (t.includes('webp')) return 'webp';
  if (t.includes('avif')) return 'avif';
  if (t.includes('jpeg') || t.includes('jpg')) return 'jpg';
  return media === 'clip' ? 'mp4' : 'jpg';
}

/** `setnayan-<event>-<n>.<ext>`. */
export function saveFileName(eventSlug: string, n: number, type: string, media: 'photo' | 'clip'): string {
  return `setnayan-${eventSlug}-${n}.${saveExtension(type, media)}`;
}

/** A shot's number in its file name: counted from the oldest, so `shots` (newest first) can grow without renaming. */
export function shotNumber(indexNewestFirst: number, total: number): number {
  return total - indexNewestFirst;
}

/**
 * Does one more file of `size` fit in a batch that already holds `count` files of `bytes`? The first file always
 * fits — a clip larger than the cap still goes, alone.
 */
export function fitsInBatch(count: number, bytes: number, size: number): boolean {
  if (count === 0) return true;
  return count < SAVE_BATCH_FILES && bytes + size <= SAVE_BATCH_BYTES;
}

/** Files fetched at the same time: on a phone's line most of the wait is the asking, not the bytes. */
export const SAVE_AT_ONCE = 3;

/**
 * The files of one hand-over, a few at a time, answered in the order asked. It stops where the batch is full: near the byte
 * cap fewer are asked for (by the largest seen), so little is fetched that the batch cannot take. `load` answers a file, or
 * anything else for one that is not to be had; `got` hears how many files are in so far.
 */
export async function fillBatch<T, A>(items: readonly T[], load: (item: T) => Promise<Blob | A>, got: (files: number) => void = () => {}): Promise<Array<{ item: T; answer: Blob | A }>> {
  const out: Array<{ item: T; answer: Blob | A }> = [];
  let files = 0;
  let bytes = 0;
  let largest = 0;
  while (out.length < items.length && fitsInBatch(files, bytes, 0)) {
    const room = largest > 0 ? Math.max(1, Math.floor((SAVE_BATCH_BYTES - bytes) / largest)) : SAVE_AT_ONCE;
    const next = items.slice(out.length, out.length + Math.min(SAVE_AT_ONCE, SAVE_BATCH_FILES - files, room));
    const answers = await Promise.all(next.map(load));
    for (const [i, answer] of answers.entries()) {
      if (answer instanceof Blob) {
        if (!fitsInBatch(files, bytes, answer.size)) return out;
        files += 1;
        bytes += answer.size;
        largest = Math.max(largest, answer.size);
      }
      out.push({ item: next[i]!, answer });
    }
    got(files);
  }
  return out;
}

/** Where a shot's bytes come from, best first. `blob:` URLs are the sheet's own small thumbnails: never a source. */
export function servedSourceOf(served: string | null | undefined, shown: string | null | undefined): string | null {
  if (served) return served;
  if (shown && !shown.startsWith('blob:') && !shown.startsWith('data:')) return shown;
  return null;
}

/** The button's word: the first batch, the next, or a retry after a failure. */
export function saveButtonLabel(state: { failed: boolean; savedSome: boolean; nextCount: number }): string {
  if (state.failed) return 'Try again';
  if (state.savedSome && state.nextCount > 0) return `Save next ${formatCount(state.nextCount)}`;
  return 'Save to Photos';
}

/** The toast once a batch is on the phone (or downloaded): "Saved", and what could not be reached, said plainly. */
export function savedWords(result: 'shared' | 'downloaded', missed: number): string {
  const head = result === 'shared' ? 'Saved' : 'Downloaded';
  if (missed <= 0) return head;
  return `${head} · ${missed} couldn’t load right now`;
}
