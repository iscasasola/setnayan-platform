'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Share } from 'lucide-react';
import { shareFilesOrDownload } from '@/lib/save-to-device';
import { fitsInBatch, saveFileName } from '@/lib/papic-save-to-photos';
import { NEW_ROUND, afterBatch, nextToSave, saveAllAtATime, saveAllLabel, savedSoFar, type OwnSave } from '@/lib/guest-save-all';

type Batch = { files: File[]; ids: string[]; missed: string[]; gone: string[] };
const COPY_FETCH_MS = 60_000;

/** One file, `'gone'` when it is no longer theirs to have, null when it did not load. */
async function readFile(url: string): Promise<Blob | 'gone' | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), COPY_FETCH_MS);
  try {
    const res = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
    if (res.status === 404) return 'gone';
    if (!res.ok) return null;
    const blob = await res.blob();
    return blob.size > 0 ? blob : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/**
 * 📸 SAVE ALL — on a guest's OWN "Were you there?" screen (owner 2026-11-13, DECISION_LOG "POST EVENT = A STORY (ONE
 * SCENE PER SCREEN) — SIX CALLS SETTLED" (4)). It saves exactly the list it counts (`readOwnSaveAll`: their own photos and
 * videos only, resolved from their signed Papic session), a photo in full size (owner 16 July 2026). A phone gets one share
 * sheet per batch ("Save Images"), a computer a download each. No email.
 * ⚠ IT NEVER PRETENDS: what did not load is counted and offered again, and "Saved" is said once the sheet has them.
 * The files are fetched on the press, never before it (full-size photos on a guest's own data). If the phone's moment for
 * the press ran out meanwhile, they are kept and one more tap hands them over.
 */
export function SaveAllOwnPhotos({ items, baseName }: { items: readonly OwnSave[]; baseName: string }) {
  const [round, setRound] = useState(NEW_ROUND);
  const [state, setState] = useState<'idle' | 'saving' | 'ready' | 'failed'>('idle');
  const [loaded, setLoaded] = useState(0);
  const kept = useRef<Batch | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  if (items.length === 0) return null;

  const next = nextToSave(items, round);
  const allSaved = next.length === 0;

  async function gather(from: readonly OwnSave[]): Promise<Batch> {
    const batch: Batch = { files: [], ids: [], missed: [], gone: [] };
    let bytes = 0;
    for (const item of from) {
      if (!live.current || (batch.files.length > 0 && !fitsInBatch(batch.files.length, bytes, 0))) break;
      const blob = await readFile(item.url);
      if (blob === 'gone') batch.gone.push(item.key);
      else if (!blob) batch.missed.push(item.key);
      else {
        if (!fitsInBatch(batch.files.length, bytes, blob.size)) break;
        const type = blob.type || (item.media === 'clip' ? 'video/mp4' : 'image/jpeg');
        // Numbered from the oldest, so a new shot never renames the ones before it.
        const n = items.length - items.indexOf(item);
        batch.files.push(new File([blob], saveFileName(baseName, n, type, item.media), { type }));
        batch.ids.push(item.key);
        bytes += blob.size;
      }
      setLoaded(batch.files.length);
    }
    return batch;
  }

  async function press() {
    if (state === 'saving') return;
    // Everything is on the phone: another press saves all of it again.
    const from = allSaved ? { round: NEW_ROUND, list: nextToSave(items, NEW_ROUND) } : { round, list: next };
    setState('saving');
    setLoaded(0);
    const batch = (kept.current ??= await gather(from.list));
    if (batch.files.length === 0) {
      kept.current = null;
      setRound(afterBatch(from.round, { saved: [], missed: batch.missed, gone: batch.gone }));
      setState(batch.missed.length > 0 ? 'failed' : 'idle');
      return;
    }
    const r = await shareFilesOrDownload(batch.files);
    if (r === 'expired' || r === 'dismissed' || r === 'failed') {
      // Still in hand: the next tap opens the sheet at once.
      setState(r === 'expired' ? 'ready' : r === 'failed' ? 'failed' : 'idle');
      return;
    }
    kept.current = null;
    setRound(afterBatch(from.round, { saved: batch.ids, missed: batch.missed, gone: batch.gone }));
    setState('idle');
  }

  const said = savedSoFar(items, round);
  const atATime = state === 'idle' ? saveAllAtATime(items, round) : null;
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        data-save-all-own={items.length}
        disabled={state === 'saving'}
        onClick={() => void press()}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-ink/25 bg-white px-5 text-[14px] font-semibold text-ink disabled:opacity-60"
      >
        {state === 'saving' ? (
          <Loader2 aria-hidden className="h-4 w-4 animate-spin" strokeWidth={2} />
        ) : allSaved ? (
          <Check aria-hidden className="h-4 w-4" strokeWidth={2.5} />
        ) : (
          <Share aria-hidden className="h-4 w-4" strokeWidth={2} />
        )}
        {state === 'saving' ? (loaded > 0 ? `Saving… ${loaded}` : 'Saving…') : saveAllLabel(items, round)}
      </button>
      {atATime ? <span className="text-xs text-ink/70">{atATime}</span> : null}
      {state === 'ready' ? (
        <span role="status" className="text-xs text-ink/70">
          They&rsquo;re ready. Tap once more to save them.
        </span>
      ) : null}
      {state === 'failed' ? (
        <span role="alert" className="text-xs text-ink/70">
          We couldn&rsquo;t save them just now. Check your connection, then try again.
        </span>
      ) : null}
      {said ? (
        <span role="status" className="text-xs text-ink/70" data-saved-so-far="">
          {said}
        </span>
      ) : null}
    </span>
  );
}
