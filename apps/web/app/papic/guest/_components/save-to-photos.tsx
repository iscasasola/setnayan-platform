'use client';

/**
 * 📲 SAVE TO PHOTOS — My shots' one save for all of this guest's shots (owner 14 Dec 2026: "Papic photos don't land
 * in the guest's own phone Photos app"). A website cannot write to Photos silently; the phone's share sheet can, so
 * one tap here hands the shots to it and "Save Images" puts them in the camera roll. Where the browser cannot share
 * files (a computer, an old browser) each one downloads instead.
 *
 * ⏱ THE SHARE MUST RUN INSIDE THE TAP. iOS refuses `navigator.share` once the tap's moment has passed, so the files
 * are made BEFORE it where that costs nothing — as the sheet opens, a batch this phone still holds is gathered — and the
 * tap only hands them over. A shot the phone no longer holds is fetched in full size (owner 16 July 2026), so only on the
 * press: looking at My shots never spends a guest's data on it. If the tap ran out meanwhile (`expired`), the files are
 * kept and the line asks for one more tap. Where only the smaller copy is left, the line says so before the press, in the
 * words of the story's "Save all" (`saveSizeWords`). Batches: `SAVE_BATCH_FILES` / `SAVE_BATCH_BYTES`, then "Save next N".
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
import { saveSizeWords } from '@/lib/guest-save-all';
import {
  SAVE_BATCH_FILES,
  eventFileSlug,
  fillBatch,
  saveButtonLabel,
  saveFileName,
  savedWords,
  servedSourceOf,
  shotNumber,
} from '@/lib/papic-save-to-photos';
import type { MyShot } from './my-shots-sheet';

type Batch = { ids: string[]; files: File[]; missed: number };
type Served = Map<string, { url: string; full: boolean }>;

/** Venue Wi-Fi: a read that hangs gives up, so the button never sits on "Saving…" for good. */
const SERVED_READ_MS = 8000;
const COPY_FETCH_MS = 60000;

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
    (res) => res.json() as Promise<{ copies?: Array<{ id: string; clientId: string | null; full?: boolean; url: string }> }>,
    { cache: 'no-store' },
  );
  if (!body) return null;
  const map: Served = new Map();
  for (const c of body.copies ?? []) {
    const copy = { url: c.url, full: c.full === true };
    map.set(c.id, copy);
    if (c.clientId) map.set(c.clientId, copy);
  }
  return map;
}

async function fetchBlob(url: string): Promise<Blob | null> {
  return fetchWithin(url, COPY_FETCH_MS, async (res) => {
    const blob = await res.blob();
    return blob.size > 0 ? blob : null;
  });
}

/** Which size a press saves, said before it: only where a smaller copy is among them. Null when there is nothing to say. */
async function sizeWordsOf(pending: readonly MyShot[], served: Served): Promise<string | null> {
  const photos = await Promise.all(
    pending
      .filter((s) => s.media === 'photo')
      .map(async (s) => ({ key: s.id, media: s.media, mine: true, url: '', full: served.get(s.id)?.full || Boolean(await papicUploader().localOriginal(s.id)) })),
  );
  return photos.some((p) => !p.full) ? saveSizeWords(photos, null) : null;
}

/** The next batch: the shots not yet saved, oldest-numbered names, best copy each, within the batch caps. `served` null:
 *  only what this phone holds, and no batch at all when one of them would have to be fetched. */
async function gatherBatch(pending: readonly MyShot[], all: readonly MyShot[], slug: string, served: (() => Promise<Served | null>) | null): Promise<Batch | null> {
  let mustFetch = false;
  const answers = await fillBatch(pending, async (shot): Promise<Blob | null> => {
    if (mustFetch) return null;
    const local = await papicUploader().localOriginal(shot.id);
    if (local) return local;
    if (!served) {
      mustFetch = true;
      return null;
    }
    // A video's `url` is its still: the copy to save is the one it plays. A list that did not load is no reason to save a
    // small picture unsaid: that shot is counted as missed and offered again.
    const copies = await served();
    const src = copies ? servedSourceOf(copies.get(shot.id)?.url, shot.media === 'clip' ? shot.playUrl : shot.url) : null;
    return src ? fetchBlob(src) : null;
  });
  if (mustFetch) return null;
  const ids: string[] = [];
  const files: File[] = [];
  let missed = 0;
  for (const { item: shot, answer: blob } of answers) {
    if (!blob) {
      // Counted, never pretended: no copy of this one is in reach right now. It stays for the next press.
      missed += 1;
      continue;
    }
    const n = shotNumber(all.findIndex((s) => s.id === shot.id), all.length);
    const type = blob.type || (shot.media === 'clip' ? 'video/mp4' : 'image/jpeg');
    files.push(new File([blob], saveFileName(slug, n, type, shot.media), { type }));
    ids.push(shot.id);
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
  const [size, setSize] = useState<string | null>(null);
  const openRef = useRef(open);
  openRef.current = open;
  const batchRef = useRef<Promise<Batch | null> | null>(null);
  const servedRef = useRef<Promise<Served | null> | null>(null);
  const shotsRef = useRef(shots);
  shotsRef.current = shots;
  const doneRef = useRef(done);
  doneRef.current = done;

  const pendingOf = useCallback((list: readonly MyShot[], saved: ReadonlySet<string>) => list.filter((s) => !saved.has(s.id)), []);

  // The copies' addresses are asked for only when a shot is no longer on the phone.
  const servedOnce = useCallback(() => (servedRef.current ??= readServed(eventId)), [eventId]);

  /** Gather the next batch (once); one more tap hands over the same promise. */
  const prepare = useCallback(() => {
    if (batchRef.current) return batchRef.current;
    const all = shotsRef.current;
    const pending = pendingOf(all, doneRef.current);
    batchRef.current = gatherBatch(pending, all, slug, servedOnce);
    return batchRef.current;
  }, [pendingOf, servedOnce, slug]);

  /** Before a press: the files this phone holds, ready; where one must be fetched, only which size it will be. */
  const warm = useCallback(async () => {
    const all = shotsRef.current;
    const pending = pendingOf(all, doneRef.current);
    const batch = await gatherBatch(pending, all, slug, null);
    if (!openRef.current || batchRef.current) return;
    if (batch) batchRef.current = Promise.resolve(batch);
    const held = batch !== null && batch.ids.length === pending.length;
    const copies = held ? null : await servedOnce();
    const words = copies ? await sizeWordsOf(pending, copies) : null;
    if (openRef.current) setSize(words);
  }, [pendingOf, servedOnce, slug]);

  // As the sheet opens, what the phone holds is made ready, so the tap only hands it over. Closed: let the files go.
  useEffect(() => {
    if (!open) {
      batchRef.current = null;
      servedRef.current = null;
      setAgain(false);
      return;
    }
    if (shotsRef.current.length > 0) void warm();
  }, [open, warm]);

  const pending = pendingOf(shots, done);
  if (shots.length === 0) return null;

  const onSave = async () => {
    if (busy) return;
    setBusy(true);
    setAgain(false);
    try {
      const batch = await prepare();
      if (!batch || batch.files.length === 0) {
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
      if (left.length > 0) void warm();
      else setSize(null);
    } finally {
      setBusy(false);
    }
  };

  const label = saveButtonLabel({ failed, savedSome: done.size > 0, nextCount: Math.min(SAVE_BATCH_FILES, pending.length) });
  return (
    <span className="inline-flex flex-col items-start gap-1" data-save-to-photos="">
      <ActionButton tone="neutral" icon={Download} label={label} busy={busy ? 'Saving…' : null} onClick={() => void onSave()} />
      {size && !again ? (
        <span className="text-sn-md text-ink/65" data-save-size="">
          {size}
        </span>
      ) : null}
      {again ? (
        <span role="status" className="text-sn-md text-ink/65">
          Your shots are ready. Tap {label} once more.
        </span>
      ) : null}
    </span>
  );
}
