'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '@/app/_components/confirm-dialog';
import {
  PEEK_TOAST_ACTION_PILL,
  PEEK_TOAST_MOTION,
  PEEK_TOAST_PILL,
  PEEK_TOAST_PLACE,
  PEEK_TOAST_TONE,
  PEEK_TOAST_WORDS_ALL,
} from '@/app/_components/toast/peek-toast';
import { eventFileSlug, fitsInBatch, saveFileName, savedWords } from '@/lib/papic-save-to-photos';
import { papicUploader, removeKeptShots } from '@/lib/papic-upload/browser';
import type { QueuedShot } from '@/lib/papic-upload/schedule';
import { notAddedTitle, notAddedWhy } from '@/lib/papic-upload/waiting';
import { shareFilesOrDownload } from '@/lib/save-to-device';

/**
 * 🖼 PHOTOS THE EVENT WOULD NOT TAKE (27 Dec 2026): how many, why, and the guest's two ways on — Save (the phone's own
 * Photos, by the share sheet, as My shots' "Save to Photos" does) and Remove (asked first: they are nowhere else). They
 * are never removed by saving, and should the hosts open the window again they still go up by themselves.
 *
 * ⏱ The files are made BEFORE the tap: iOS refuses a share whose tap has run out (`save-to-photos.tsx`).
 */
type Batch = { ids: string[]; files: File[]; missed: number };

async function gather(left: readonly QueuedShot[], all: readonly QueuedShot[]): Promise<Batch> {
  const out: Batch = { ids: [], files: [], missed: 0 };
  let bytes = 0;
  for (const s of left) {
    const blob = await papicUploader().localOriginal(s.id);
    if (blob && !fitsInBatch(out.files.length, bytes, blob.size)) break;
    out.ids.push(s.id);
    if (!blob) {
      out.missed += 1;
      continue;
    }
    const type = blob.type || (s.media === 'clip' ? 'video/mp4' : 'image/jpeg');
    out.files.push(new File([blob], saveFileName(eventFileSlug(null), all.findIndex((a) => a.id === s.id) + 1, type, s.media), { type }));
    bytes += blob.size;
  }
  return out;
}

export function PapicNotAdded({ shots }: { shots: readonly QueuedShot[] }) {
  const [saved, setSaved] = useState<ReadonlySet<string>>(() => new Set());
  const [said, setSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const batch = useRef<Promise<Batch> | null>(null);
  const left = shots.filter((s) => !saved.has(s.id));
  const key = left.map((s) => s.id).join();
  const now = useRef({ left, shots });
  now.current = { left, shots };

  const prepare = useCallback(() => (batch.current ??= gather(now.current.left, now.current.shots)), []);
  useEffect(() => {
    batch.current = null;
    if (key) void prepare();
  }, [key, prepare]);

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const b = await prepare();
      const r = await shareFilesOrDownload(b.files);
      if (r === 'dismissed') return;
      if (r === 'expired') return setSaid('Ready. Tap Save once more.');
      if (r === 'failed') {
        batch.current = null;
        return setSaid('Couldn’t save. Try again.');
      }
      setSaid(savedWords(r, b.missed));
      setSaved((was) => new Set([...was, ...b.ids]));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-papic-not-added="" className={PEEK_TOAST_PLACE}>
      <ConfirmDialog
        open={asking}
        title={`Remove ${shots.length === 1 ? 'it' : 'them'} from this phone?`}
        body={`${notAddedWhy(shots)} Removed here, ${shots.length === 1 ? 'it is' : 'they are'} gone unless you saved ${shots.length === 1 ? 'it' : 'them'}.`}
        confirmLabel="Remove"
        cancelLabel="Keep"
        destructive
        onConfirm={() => {
          setAsking(false);
          void removeKeptShots(shots.map((s) => s.id));
        }}
        onCancel={() => setAsking(false)}
      />
      <div role="status" aria-live="polite" className={`${PEEK_TOAST_MOTION} ${PEEK_TOAST_PILL} ${PEEK_TOAST_TONE.bad} pointer-events-auto !flex-col !rounded-3xl !px-5 !py-3`}>
        <span className={PEEK_TOAST_WORDS_ALL}>
          {notAddedTitle(shots)}
          <span className="block text-xs font-normal">{notAddedWhy(shots)}</span>
          {said ? <span className="block text-xs">{said}</span> : null}
        </span>
        <span className="flex gap-2">
          {left.length > 0 ? (
            <button type="button" onClick={() => void save()} disabled={busy} className={PEEK_TOAST_ACTION_PILL}>
              {busy ? 'Saving…' : saved.size > 0 ? 'Save the rest' : 'Save'}
            </button>
          ) : null}
          <button type="button" onClick={() => setAsking(true)} className={PEEK_TOAST_ACTION_PILL}>
            Remove
          </button>
        </span>
      </div>
    </div>
  );
}
