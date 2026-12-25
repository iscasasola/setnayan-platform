'use client';

import { useState } from 'react';
import { Check, Share, Loader2 } from 'lucide-react';
import { saveImageToDevice } from '@/lib/save-to-device';

/**
 * "Save" INSIDE the full-screen viewer — the photo goes to the phone and the guest stays on the page.
 *
 * It replaces "Open full size to save", an `<a target="_blank">` to the photo's raw presigned URL: in the app shell
 * and the installed PWA that opened a bare picture with no Setnayan around it and no way back (owner 2026-10-24, the
 * same report as the gift QR). The viewer already shows the photo full size; this is the save that was missing.
 *
 * The same `saveImageToDevice` the tile's own Save uses (`save-photo-button.tsx`): the native share sheet ("Save to
 * Photos") where the phone has one, a download elsewhere. ⚠ IT NEVER PRETENDS: a failed save says so. (It used to send
 * the guest to press and hold the photo — that is gone since 27 Nov 2026, R1: no long-press callout app-wide, so this
 * button IS the save; a failure asks for another try.)
 */
export function LightboxSaveButton({
  url,
  filename,
  onPaper = false,
}: {
  url: string;
  filename: string;
  /** A viewer on the page's own paper: the gallery's white-on-dark button is unreadable there. */
  onPaper?: boolean;
}) {
  const [state, setState] = useState<'idle' | 'saving' | 'done' | 'failed'>('idle');
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={state === 'saving'}
        onClick={async () => {
          setState('saving');
          const r = await saveImageToDevice(url, filename);
          setState(r === 'failed' ? 'failed' : 'done');
          if (r !== 'failed') window.setTimeout(() => setState('idle'), 1500);
        }}
        className={`${onPaper ? 'bg-raised text-ink' : 'sn-gal-btn'} inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium disabled:opacity-60`}
      >
        {state === 'saving' ? (
          <Loader2 aria-hidden className="h-4 w-4 animate-spin" strokeWidth={2} />
        ) : state === 'done' ? (
          <Check aria-hidden className="h-4 w-4" strokeWidth={2.5} />
        ) : (
          <Share aria-hidden className="h-4 w-4" strokeWidth={2} />
        )}
        {state === 'saving' ? 'Saving…' : state === 'done' ? 'Saved' : 'Save'}
      </button>
      {state === 'failed' ? (
        <span role="alert" className={`${onPaper ? 'text-ink/70' : 'sn-gal-soft'} text-xs`}>
          We couldn&rsquo;t save it just now — press Save to try again.
        </span>
      ) : null}
    </span>
  );
}
