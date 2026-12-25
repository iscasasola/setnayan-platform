'use client';

/**
 * 📲 SAVE TO PHOTOS — My shots' one save for all of this guest's shots (owner 14 Dec 2026: "Papic photos don't land
 * in the guest's own phone Photos app"). A website cannot write to Photos silently; the phone's share sheet can, so
 * one tap here hands the shots to it and "Save Images" puts them in the camera roll. Where the browser cannot share
 * files (a computer, an old browser) each one downloads instead.
 *
 * ⏱ THE SHARE MUST RUN INSIDE THE TAP. iOS refuses `navigator.share` once the tap's moment has passed, so the files
 * are made BEFORE it — as the sheet opens, the first batch is gathered (the shot as taken while the phone holds it,
 * else its served copy) — and the tap only hands them over. If the tap still ran out (`expired`), the files are kept
 * and the line asks for one more tap. Batches: `SAVE_BATCH_FILES` / `SAVE_BATCH_BYTES`, then "Save next N".
 *
 * Honest states: a closed share sheet is silent; a failure says why with Try again (toast + the button's word);
 * "Saved" only once the share resolved. Rules: lib/papic-save-to-photos.ts (🔒 its test).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { useToast } from '@/app/_components/toast/toast-provider';
import { papicUploader } from '@/lib/papic-upload/browser';
import { shareFilesOrDownload } from '@/lib/save-to-device';
import {
  SAVE_BATCH_FILES,
  eventFileSlug,
  fitsInBatch,
  saveButtonLabel,
  saveFileName,
  savedWords,
  servedSourceOf,
  shotNumber,
} from '@/lib/papic-save-to-photos';
import type { MyShot } from './my-shots-sheet';

type Batch = { ids: string[]; files: File[]; missed: number };
type Served = Map<string, string>;

/** Venue Wi-Fi: a read that hangs gives up, so the button never sits on "Saving…" for good. */
const SERVED_READ_MS = 8000;
const COPY_FETCH_MS = 30000;

/** Fetch and read the body within `ms` (the body too: a stalled download is given up), else null. */
async function fetchWithin<T>(url: string, ms: number, read: (res: Response) => Promise<T | null>, init?: RequestInit): Promise<T | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { ...init, signal: ctl.signal });
    return res.ok ? await read(res) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** The served copies of this guest's shots, by the phone's id and the server's. Null when they could not be read. */
async function readServed(eventId: string): Promise<Served | null> {
  const body = await fetchWithin(
    `/api/papic/my-shots-save?event=${encodeURIComponent(eventId)}`,
    SERVED_READ_MS,
    (res) => res.json() as Promise<{ copies?: Array<{ id: string; clientId: string | null; url: string }> }>,
    { cache: 'no-store' },
  );
  if (!body) return null;
  const map: Served = new Map();
  for (const c of body.copies ?? []) {
    map.set(c.id, c.url);
    if (c.clientId) map.set(c.clientId, c.url);
  }
  return map;
}

async function fetchBlob(url: string): Promise<Blob | null> {
  return fetchWithin(url, COPY_FETCH_MS, async (res) => {
    const blob = await res.blob();
    return blob.size > 0 ? blob : null;
  });
}

/** The next batch: the shots not yet saved, oldest-numbered names, best copy each, within the batch caps. */
async function gatherBatch(pending: readonly MyShot[], all: readonly MyShot[], slug: string, served: () => Promise<Served | null>): Promise<Batch> {
  const ids: string[] = [];
  const files: File[] = [];
  let bytes = 0;
  let missed = 0;
  for (const shot of pending) {
    if (files.length > 0 && !fitsInBatch(files.length, bytes, 0)) break;
    const local = await papicUploader().localOriginal(shot.id);
    // A video's `url` is its still: the copy to save is the one it plays.
    const src = local ? null : servedSourceOf((await served())?.get(shot.id), shot.media === 'clip' ? shot.playUrl : shot.url);
    const blob = local ?? (src ? await fetchBlob(src) : null);
    if (!blob) {
      // Counted, never pretended: no copy of this one is in reach right now.
      ids.push(shot.id);
      missed += 1;
      continue;
    }
    if (!fitsInBatch(files.length, bytes, blob.size)) break;
    const n = shotNumber(all.findIndex((s) => s.id === shot.id), all.length);
    const type = blob.type || (shot.media === 'clip' ? 'video/mp4' : 'image/jpeg');
    files.push(new File([blob], saveFileName(slug, n, type, shot.media), { type }));
    ids.push(shot.id);
    bytes += blob.size;
  }
  return { ids, files, missed };
}

export function SaveToPhotos({ open, shots, eventId, eventName }: { open: boolean; shots: readonly MyShot[]; eventId: string; eventName?: string }) {
  const toast = useToast();
  const slug = eventFileSlug(eventName);
  const [done, setDone] = useState<ReadonlySet<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(false);
  const batchRef = useRef<Promise<Batch> | null>(null);
  const servedRef = useRef<Promise<Served | null> | null>(null);
  const shotsRef = useRef(shots);
  shotsRef.current = shots;
  const doneRef = useRef(done);
  doneRef.current = done;

  const pendingOf = useCallback((list: readonly MyShot[], saved: ReadonlySet<string>) => list.filter((s) => !saved.has(s.id)), []);

  /** Start gathering the next batch (once); the tap awaits the same promise. */
  const prepare = useCallback(() => {
    if (batchRef.current) return batchRef.current;
    const all = shotsRef.current;
    const pending = pendingOf(all, doneRef.current);
    // The served copies are asked for only when a shot is no longer on the phone.
    const served = () => (servedRef.current ??= readServed(eventId));
    batchRef.current = gatherBatch(pending, all, slug, served);
    return batchRef.current;
  }, [eventId, pendingOf, slug]);

  // As the sheet opens, the first batch is made ready, so the tap only hands it over. Closed: let the files go.
  useEffect(() => {
    if (!open) {
      batchRef.current = null;
      servedRef.current = null;
      setAgain(false);
      return;
    }
    if (shotsRef.current.length > 0) void prepare();
  }, [open, prepare]);

  const pending = pendingOf(shots, done);
  if (shots.length === 0) return null;

  const onSave = async () => {
    if (busy) return;
    setBusy(true);
    setAgain(false);
    try {
      const batch = await prepare();
      if (batch.files.length === 0) {
        batchRef.current = null;
        servedRef.current = null;
        setFailed(true);
        toast.error('Couldn’t load your shots. Check your connection, then try again.');
        return;
      }
      const r = await shareFilesOrDownload(batch.files);
      if (r === 'dismissed') return; // closed the share sheet: silent, the files stay ready
      if (r === 'expired') {
        setAgain(true); // the tap ran out while the files were made: they are kept, one more tap shares them
        return;
      }
      if (r === 'failed') {
        setFailed(true);
        toast.error('Your phone couldn’t open Save to Photos. Try again.');
        return;
      }
      setFailed(false);
      toast.success(savedWords(r, batch.missed));
      const next = new Set(doneRef.current);
      for (const id of batch.ids) next.add(id);
      batchRef.current = null;
      // Every shot saved: the round is over, and the button saves all of them again next time.
      const left = pendingOf(shotsRef.current, next);
      const saved = left.length === 0 ? new Set<string>() : next;
      doneRef.current = saved;
      setDone(saved);
      if (left.length > 0) void prepare();
    } finally {
      setBusy(false);
    }
  };

  const label = saveButtonLabel({ failed, savedSome: done.size > 0, nextCount: Math.min(SAVE_BATCH_FILES, pending.length) });
  return (
    <span className="inline-flex flex-col items-start gap-1" data-save-to-photos="">
      <ActionButton tone="neutral" icon={Download} label={label} busy={busy ? 'Saving…' : null} onClick={() => void onSave()} />
      {again ? (
        <span role="status" className="text-sn-md text-ink/65">
          Your shots are ready. Tap {label} once more.
        </span>
      ) : null}
    </span>
  );
}
