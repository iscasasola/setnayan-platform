'use client';

import { useState } from 'react';
import { CalendarX2 } from 'lucide-react';

import { ActionButton } from '@/components/action-button';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { carryConfirmWords } from '@/lib/booking-fee-carry';
import { confirmBookingIsOff, type CarryFeeState } from './actions';

const NOT_REACHED: CarryFeeState = {
  ok: false,
  message: 'We couldn’t reach Setnayan. Reload to see whether it went through.',
};

/**
 * "Booking is off" on one paid fee. It asks first, because it moves money and cannot be undone here, and the question
 * says which open bills the credit comes off (read from the database at the press, so it is never a stale figure).
 */
export function BookingOffButton({ chargeId, supplier }: { chargeId: string; supplier: string }) {
  const [pending, setPending] = useState(false);
  const [said, setSaid] = useState<CarryFeeState | null>(null);
  const { confirm, dialog } = useConfirm();

  async function ask(look: boolean): Promise<CarryFeeState> {
    setPending(true);
    try {
      return await confirmBookingIsOff(chargeId, look);
    } catch {
      return NOT_REACHED;
    } finally {
      setPending(false);
    }
  }

  async function press() {
    const look = await ask(true);
    if (!look.ask) return setSaid(look);
    if (!(await confirm(carryConfirmWords(supplier, look.ask)))) return;
    setSaid(await ask(false));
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
          label={pending ? 'One moment…' : 'Booking is off'}
          disabled={pending}
          onClick={press}
          data-booking-off=""
        />
      )}
    </>
  );
}
