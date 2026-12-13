'use client';

import { useRef } from 'react';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { RefreshCcw } from 'lucide-react';
import { SubmitButton } from '@/app/_components/submit-button';
import { actionButtonClass } from '@/components/action-button-class';

/**
 * 🔁 REGENERATE THE CREW PAIRING CODE — IT ASKS FIRST (Phase 8 · Host 1, board `layout-qr-share-card.html`, owner
 * question 46, 8 Dec: "Regenerate the crew pairing code: ask first, the same way the invite does? … Yes, add the same
 * confirm. A crew that paired this morning would be cut off by one stray tap.") It sits under the rows, never in the card's button
 * row (the board), on the one button piece. The press asks with the house confirm (`useConfirm`, the one Invite's
 * Regenerate uses); only a yes submits the page's own server action, which answers `?qr=new` or `?qr=failed`.
 * 🔒 app/dashboard/[eventId]/event-qr/the-crew-code-asks-before-it-changes.test.ts
 */
export function RegenerateCrewQr({ eventId, action }: { eventId: string; action: (data: FormData) => Promise<void> }) {
  const form = useRef<HTMLFormElement>(null);
  const asked = useRef(false);
  const { confirm, dialog } = useConfirm();

  return (
    <>
      {dialog}
      <form
        ref={form}
        action={action}
        data-event-qr-regenerate=""
        onSubmit={async (e) => {
          if (asked.current) {
            asked.current = false;
            return;
          }
          e.preventDefault();
          const ok = await confirm({
            title: 'Make a new crew code?',
            body: 'This makes a new pairing code. Devices already paired stay paired; a device that has not paired yet needs the new code.',
            confirmLabel: 'Make a new code',
            cancelLabel: 'Keep this one',
            destructive: true,
          });
          if (!ok) return;
          asked.current = true;
          form.current?.requestSubmit();
        }}
      >
        <input type="hidden" name="event_id" value={eventId} />
        <SubmitButton pendingLabel="Making a new code…" className={actionButtonClass('neutral')}>
          <RefreshCcw aria-hidden strokeWidth={1.9} />
          <span className="lbl">Make a new code</span>
        </SubmitButton>
      </form>
    </>
  );
}
