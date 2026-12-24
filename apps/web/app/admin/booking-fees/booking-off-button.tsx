'use client';

import { useState, useTransition } from 'react';
import { CalendarX2 } from 'lucide-react';

import { ActionButton } from '@/components/action-button';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { carryConfirmWords } from '@/lib/booking-fee-carry';
import { confirmBookingIsOff, type CarryFeeState } from './actions';

/** "Booking is off" on one paid fee. It asks first, because it moves money and cannot be undone here. */
export function BookingOffButton({ chargeId, supplier, paidCentavos }: { chargeId: string; supplier: string; paidCentavos: number }) {
  const [pending, start] = useTransition();
  const [said, setSaid] = useState<CarryFeeState | null>(null);
  const { confirm, dialog } = useConfirm();

  async function press() {
    if (!(await confirm(carryConfirmWords(supplier, paidCentavos)))) return;
    start(async () => {
      setSaid(
        await confirmBookingIsOff(chargeId).catch(() => ({
          ok: false,
          message: 'We couldn’t reach Setnayan. Reload to see whether it went through.',
        })),
      );
    });
  }

  return (
    <>
      {dialog}
      {said ? (
        <span role={said.ok ? 'status' : 'alert'} className="text-sn-md" style={{ color: `rgb(var(--color-${said.ok ? 'ok' : 'danger'}))` }}>
          {said.message}
        </span>
      ) : null}
      {said?.ok ? null : (
        <ActionButton
          type="button"
          tone="neutral"
          icon={CalendarX2}
          label={pending ? 'Saving…' : 'Booking is off'}
          disabled={pending}
          onClick={press}
          data-booking-off=""
        />
      )}
    </>
  );
}
