'use client';

/**
 * 💾 SAVE PHOTO (drawing approved by the owner 30 Dec 2026, `prototypes/save_photo_2026-12-30`): the finished photo in its
 * frame, to this device — the share menu on a phone, Downloads on a computer (`saveFileToDevice`, the one saver).
 * The Share mark is the file-button rule (owner 28 Oct 2026). It never sends and spends no credit: only Send does. The photo is already in hand, so the share runs inside the tap.
 */
import { useEffect, useState } from 'react';
import { Share } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { saveFileToDevice, type SaveFileResult } from '@/lib/save-to-device';

/** "photo-0107.jpg"; a second photo of the same number is "photo-0107-2.jpg". */
export function shotFileName(number: number, nth = 1): string {
  return `photo-${String(number).padStart(4, '0')}${nth > 1 ? `-${nth}` : ''}.jpg`;
}

/** What the button says after a tap. The phone's own menu speaks for itself, so nothing is claimed there. */
export function savedPhotoWords(r: SaveFileResult): string | null {
  if (r === 'downloaded') return 'Saved to your downloads.';
  if (r === 'expired') return 'Tap Save photo once more.';
  if (r === 'failed') return 'Couldn’t save the photo. Try again.';
  return null;
}

export function SavePhoto({ photo, number, nth, quiet = false, disabled = false }: { photo: Blob | null; number: number; nth?: number; quiet?: boolean; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<string | null>(null);
  // Another photo: what was said was about the last one.
  useEffect(() => setLine(null), [photo]);
  const save = async () => {
    if (!photo || busy) return;
    setBusy(true);
    setLine(null);
    const r = await saveFileToDevice(new File([photo], shotFileName(number, nth), { type: 'image/jpeg' }));
    setLine(savedPhotoWords(r));
    setBusy(false);
  };
  return (
    <div className="grid gap-2">
      <ActionButton tone="neutral" quiet={quiet} icon={Share} label="Save photo" disabled={disabled || busy || !photo} onClick={() => void save()} data-shot-save="" />
      {line ? (
        <p role="status" className="text-center text-sm text-ink" data-shot-saved="">
          {line}
        </p>
      ) : null}
    </div>
  );
}
