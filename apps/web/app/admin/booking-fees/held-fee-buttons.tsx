'use client';

import { useState } from 'react';
import { CalendarCheck2, CalendarX2 } from 'lucide-react';

import { ActionButton } from '@/components/action-button';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { carryConfirmWords, notOffWords } from '@/lib/booking-fee-carry';
import { confirmBookingIsOff, type CarryFeeState } from './actions';

const NOT_REACHED: CarryFeeState = { ok: false, message: 'We couldn’t reach Setnayan. Reload to see whether it went through.' };

/** The two answers on a fee on hold. Each says what it does to the fee, with the amount, before it is given. */
export function HeldFeeButtons({ chargeId, supplier, centavos }: { chargeId: string; supplier: string; centavos: number }) {
  const [pending, setPending] = useState(false);
  const [said, setSaid] = useState<CarryFeeState | null>(null);
  const { confirm, dialog } = useConfirm();

  async function send(...args: Parameters<typeof confirmBookingIsOff>): Promise<CarryFeeState> {
    setPending(true);
    try {
      return await confirmBookingIsOff(...args);
    } catch {
      return NOT_REACHED;
    } finally {
      setPending(false);
    }
  }

  async function isOff() {
    const look = await send(chargeId, true);
    if (!look.ask) return setSaid(look);
    if (!(await confirm(carryConfirmWords(supplier, look.ask)))) return;
    setSaid(await send(chargeId, false));
  }

  async function isNotOff() {
    if (!(await confirm(notOffWords(supplier, centavos)))) return;
    const first = await send(chargeId, false, 'not_off');
    // The old bill can't be paid any more: nothing changed yet, and a new one is a second yes.
    if (!first.needsNewBill) return setSaid(first);
    if (!(await confirm(notOffWords(supplier, centavos, true)))) return;
    setSaid(await send(chargeId, false, 'not_off_new_bill'));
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
        <span className="flex flex-wrap gap-2">
          <ActionButton type="button" tone="neutral" icon={CalendarX2} label={pending ? 'One moment…' : 'Booking is off'} disabled={pending} onClick={isOff} data-booking-off="" />
          <ActionButton type="button" tone="neutral" icon={CalendarCheck2} label="It isn’t off" disabled={pending} onClick={isNotOff} data-booking-not-off="" />
        </span>
      )}
    </>
  );
}
