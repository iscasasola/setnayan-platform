'use client';

import { useState } from 'react';
import { Check, Trash2, X } from 'lucide-react';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { StayForm } from '@/app/_components/stay-form';
import { SubmitButton } from '@/app/_components/submit-button';
import { ActionButton, actionButtonClass } from '@/components/action-button';
import { deletePaymentMethod } from '../actions';

const DELETE_CLASS =
  'inline-flex items-center gap-1.5 rounded-md border border-transparent px-3 py-1.5 text-xs font-medium text-ink/55 transition-colors hover:border-danger-200 hover:bg-danger-50 hover:text-danger-700';

/**
 * Deleting the PRIMARY option while clients can see another one: ask which one takes its place. The delete and the move
 * are one step in the database (`vendor_remove_payment_method`), so the shop never stands without a primary option.
 */
export function RemovePrimaryOption({
  methodId,
  others,
  returnTo = null,
}: {
  methodId: string;
  /** The other options clients can see now. Never empty here. */
  others: { id: string; title: string }[];
  returnTo?: { to: 'customers'; seg: string } | null;
}) {
  const [asking, setAsking] = useState(false);
  const [next, setNext] = useState('');

  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={`ml-auto ${DELETE_CLASS}`}>
        <Trash2 aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
        Delete
      </button>
    );
  }

  return (
    <StayForm door="supPayments.deletePaymentMethod" action={deletePaymentMethod} className="w-full space-y-3 border-t border-ink/10 pt-3">
      {returnTo ? (
        <>
          <input type="hidden" name="return_to" value={returnTo.to} />
          <input type="hidden" name="return_seg" value={returnTo.seg} />
        </>
      ) : null}
      <input type="hidden" name="payment_method_id" value={methodId} />
      <input type="hidden" name="next_payment_method_id" value={next} />
      <p className="text-sm text-ink">This is your primary option. Which one takes its place?</p>
      <PickMenu
        label="Which one takes its place"
        value={next}
        buttonText={next ? undefined : 'Pick an option'}
        options={others.map((o) => ({ key: o.id, label: o.title }))}
        onPick={setNext}
        dataAttr="data-next-primary"
      />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <ActionButton
          tone="neutral"
          icon={X}
          label="Keep it"
          onClick={() => {
            setAsking(false);
            setNext('');
          }}
        />
        <SubmitButton pendingLabel="Removing…" disabled={!next} className={actionButtonClass('danger', { main: true })}>
          <Check aria-hidden strokeWidth={1.75} />
          <span className="lbl">Remove and switch</span>
        </SubmitButton>
      </div>
    </StayForm>
  );
}
