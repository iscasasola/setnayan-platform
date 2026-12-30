'use client';

import { useId, useState, useTransition } from 'react';
import { CalendarCheck2, CalendarX2 } from 'lucide-react';

import { ActionButton } from '@/components/action-button';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { resolveFlag } from './actions';

/** Setnayan's two answers on an ask to end a booking, with the reason both sides read. */
export function EndAskAnswer({ askId, eventName, shop }: { askId: string; eventName: string; shop: string }) {
  const id = useId();
  const [why, setWhy] = useState('');
  const [pending, start] = useTransition();
  const { confirm, dialog } = useConfirm();
  const waiting = why.trim().length < 3;

  async function answer(ended: boolean) {
    const sure = await confirm(
      ended
        ? { title: 'End this booking?', body: `The booking of ${eventName} with ${shop} ends and its day is no longer held. What was paid is settled between the two of them. This can’t be undone.`, confirmLabel: 'Booking ended', confirmIcon: CalendarX2, destructive: true }
        : { title: 'Does this booking stand?', body: `The booking of ${eventName} with ${shop} goes on as before. They can ask again only with a new reason.`, confirmLabel: 'Booking stands', confirmIcon: CalendarCheck2 },
    );
    if (!sure) return;
    const form = new FormData();
    form.set('ask_id', askId);
    form.set('booking_end', ended ? 'ended' : 'stands');
    form.set('reason', why.trim());
    start(() => resolveFlag(form));
  }

  return (
    <div className="space-y-2" data-end-ask-answer="">
      {dialog}
      <label htmlFor={id} className="block font-semibold text-ink">Why? Both sides read this.</label>
      <textarea id={id} rows={3} maxLength={1000} required value={why} onChange={(e) => setWhy(e.target.value)} disabled={pending} className="input-field min-h-[72px] w-full py-2 text-base" />
      <div className="flex flex-wrap gap-2">
        <ActionButton type="button" tone="danger" icon={CalendarX2} label="Booking ended" waiting={waiting} disabled={pending} onClick={() => void answer(true)} />
        <ActionButton type="button" tone="neutral" icon={CalendarCheck2} label="Booking stands" waiting={waiting} disabled={pending} onClick={() => void answer(false)} />
      </div>
    </div>
  );
}
