'use client';

import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { plainRefusal } from '../../_components/plain-refusal';
import { usePeekToast } from '../../_components/use-peek-toast';
import { ActionButton } from '@/components/action-button';
import { useSaveLoader } from '@/components/sd-loader';
import { regenerateInviteQr } from '../actions';

/**
 * RegenerateQrButton — couple control to rotate the guest-invite join token
 * (Data Flow Map audit gap #9). Confirms before rotating because it's
 * destructive to already-shared links: any printed QR or forwarded URL using
 * the old token stops working the instant the new one is minted.
 *
 * Local to the Invite stage (kept out of a shared module to avoid a
 * cross-feature import per [[project_setnayan_app_linking_contract]]); mirrors
 * the invite card co-location (the one QrCard since Phase 8 · Host 1). After a successful rotation the server component
 * re-renders the new QR + link from the rotated token — in the action's own
 * answer (`regenerateInviteQr` revalidates this page), so nothing refreshes here.
 */
export function RegenerateQrButton({ eventId }: { eventId: string }) {
  const [toast, toastNode] = usePeekToast();
  const { confirm, dialog } = useConfirm();
  const [busy, setBusy] = useState(false);
  const save = useSaveLoader();

  async function handleClick() {
    const ok = await confirm({
      title: 'Regenerate your invite QR?',
      body: (
        <>
          This creates a brand-new link and QR code. Any{' '}
          <span className="font-medium text-ink">printed QR codes or links you&rsquo;ve already shared</span>{' '}
          will stop working — you&rsquo;ll need to share the new one. Guests who already joined stay on your list.
        </>
      ),
      confirmLabel: 'Regenerate',
      cancelLabel: 'Keep current',
      destructive: true,
    });
    if (!ok) return;

    setBusy(true);
    // `save.run` re-throws when the action rejects (a dropped connection). Without the
    // catch/finally the icon spun forever, the button stayed disabled and nothing was said.
    let result: Awaited<ReturnType<typeof regenerateInviteQr>>;
    try {
      result = await save.run(() => regenerateInviteQr(eventId), {
        steps: ['Regenerating your QR'],
        hint: 'Saving',
      });
    } catch {
      toast.error('We couldn’t confirm a new QR — check your connection, then reload to see which QR is current.');
      return;
    } finally {
      setBusy(false);
    }

    if (!result.ok) {
      toast.error(plainRefusal(result.error, 'Couldn’t make a new QR. Try again.'));
      return;
    }
    toast.success('New invite QR ready. Share the fresh link with your guests.');
  }

  const working = busy;

  return (
    <>
      {dialog}
      {toastNode}
      <ActionButton
        tone="neutral"
        icon={<RefreshCw aria-hidden className={working ? 'animate-spin' : ''} strokeWidth={2} />}
        label={working ? 'Regenerating…' : 'Regenerate QR'}
        onClick={handleClick}
        disabled={working}
      />
    </>
  );
}
