'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { askToTakeMyPhotoDown } from '../actions';

/**
 * 🗑 DELETE ONE OF THE GUEST'S OWN SHOTS: asked first, then gone for everyone. One button, one set of words, in both
 * places a guest meets their shots: "Your shots" (`your-shot-tile.tsx`) and the camera's "My shots"
 * (`app/papic/guest/_components/my-shots-sheet.tsx`). Drawn only where the guest's session is known; the server decides
 * whose shot it is (`lib/guest-deletes-own-shot.server.ts`).
 */
export function DeleteMyShot({
  eventId,
  sourceTable,
  sourceId,
  video,
  onPaper = false,
  onDeleted,
}: {
  eventId: string;
  sourceTable: 'papic_photos' | 'papic_guest_captures';
  sourceId: string;
  video: boolean;
  /** A viewer on the page's own paper: the gallery's white-on-dark button is unreadable there. */
  onPaper?: boolean;
  onDeleted: () => void;
}) {
  const { confirm, dialog } = useConfirm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const word = video ? 'video' : 'photo';

  async function press() {
    const yes = await confirm({
      title: `Delete this ${word}?`,
      body: `It will be gone for everyone at the event, and you can’t get it back. It still counts as one of your shots. Copies people already saved or printed stay with them.`,
      confirmLabel: `Delete ${word}`,
      cancelLabel: 'Keep it',
      destructive: true,
    });
    if (!yes) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.set('mine', 'delete');
    const res = await askToTakeMyPhotoDown(eventId, sourceTable, sourceId, form).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setError(res ? res.message : 'We couldn’t delete that just now. Please try again.');
      return;
    }
    // The action's own answer carries the page again, with the shot out of the list.
    onDeleted();
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      {dialog}
      <button
        data-needs-internet=""
        data-delete-my-shot=""
        type="button"
        onClick={press}
        disabled={busy}
        className={`${onPaper ? 'bg-raised text-sm font-medium text-ink' : 'sn-gal-btn text-xs font-semibold'} inline-flex min-h-[44px] items-center gap-1.5 rounded-md px-3 py-1.5 disabled:opacity-60`}
      >
        <Trash2 aria-hidden className={onPaper ? 'h-4 w-4' : 'h-3.5 w-3.5'} strokeWidth={2} />
        {busy ? 'Deleting…' : 'Delete'}
      </button>
      {error ? (
        <span role="alert" className={`text-xs font-semibold ${onPaper ? 'text-ink' : 'text-[var(--sn-ob-text)]'}`}>
          {error}
        </span>
      ) : null}
    </span>
  );
}
