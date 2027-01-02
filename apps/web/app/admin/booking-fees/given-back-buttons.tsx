'use client';

import { useState } from 'react';
import { HandCoins, ReceiptText } from 'lucide-react';

import { ActionButton } from '@/components/action-button';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { answerWords, FEE_CHOICE_LABEL, type FeeChoice } from '@/lib/booking-fee-given-back';
import { confirmBookingIsOff, type CarryFeeState } from './actions';

/** The answers on a refunded fee. `now` = the one it has: only the other one can still be pressed. */
export function GivenBackButtons({ chargeId, supplier, now }: { chargeId: string; supplier: string; now: FeeChoice | null }) {
  const [pending, setPending] = useState(false);
  const [said, setSaid] = useState<CarryFeeState | null>(null);
  const { confirm, dialog } = useConfirm();

  async function press(choice: FeeChoice) {
    if (!(await confirm(answerWords(supplier, choice)))) return;
    setPending(true);
    try {
      setSaid(await confirmBookingIsOff(chargeId, false, choice));
    } catch {
      setSaid({ ok: false, message: 'We couldn’t reach Setnayan. Reload to see whether it went through.' });
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {dialog}
      {said ? (
        <span role={said.ok ? 'status' : 'alert'} className="whitespace-normal text-sn-md" style={{ color: `rgb(var(--color-${said.ok ? 'ok' : 'danger'}))` }}>
          {said.message}
        </span>
      ) : null}
      {said?.ok ? null : (
        <span className="flex flex-wrap gap-2">
          {now === 'forgiven' ? null : (
            <ActionButton type="button" tone="neutral" icon={HandCoins} label={pending ? 'One moment…' : FEE_CHOICE_LABEL.forgiven} disabled={pending} onClick={() => press('forgiven')} data-fee-answer="forgiven" />
          )}
          {now === 'billed_again' ? null : (
            <ActionButton type="button" tone="neutral" icon={ReceiptText} label={FEE_CHOICE_LABEL.billed_again} disabled={pending} onClick={() => press('billed_again')} data-fee-answer="billed_again" />
          )}
        </span>
      )}
    </>
  );
}
