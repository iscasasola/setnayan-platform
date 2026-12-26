'use client';

import { useState } from 'react';
import { Star } from 'lucide-react';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { StayForm } from '@/app/_components/stay-form';
import { SubmitButton } from '@/app/_components/submit-button';
import { actionButtonClass } from '@/components/action-button';
import { setPrimaryPaymentMethod } from '../actions';

/**
 * The primary option clients can no longer see (hidden, in review, on hold, removed, or a link without the plan): one
 * line that says so, and the switch beside it. Nothing is picked for the shop.
 */
export function SwitchPrimaryOption({
  others,
  returnTo = null,
}: {
  /** The options clients can see now. */
  others: { id: string; title: string }[];
  returnTo?: { to: 'customers'; seg: string } | null;
}) {
  const [next, setNext] = useState('');

  if (others.length === 0) {
    return (
      <p className="text-sm text-warn-800" data-primary-unseen="">
        Clients can&rsquo;t see this now, and no other option is showing. They have no way here to pay you.
      </p>
    );
  }

  return (
    <div className="space-y-2" data-primary-unseen="">
      <p className="text-sm text-warn-800">Clients can&rsquo;t see this now. Pick another primary option.</p>
      <StayForm
        door="supPayments.setPrimaryPaymentMethod"
        action={setPrimaryPaymentMethod}
        className="flex flex-wrap items-center gap-2"
      >
        {returnTo ? (
          <>
            <input type="hidden" name="return_to" value={returnTo.to} />
            <input type="hidden" name="return_seg" value={returnTo.seg} />
          </>
        ) : null}
        <input type="hidden" name="payment_method_id" value={next} />
        <PickMenu
          label="Another primary option"
          value={next}
          buttonText={next ? undefined : 'Pick an option'}
          options={others.map((o) => ({ key: o.id, label: o.title }))}
          onPick={setNext}
          dataAttr="data-switch-primary"
        />
        <SubmitButton pendingLabel="Saving…" disabled={!next} className={actionButtonClass('brand', { main: true })}>
          <Star aria-hidden strokeWidth={1.75} />
          <span className="lbl">Make primary</span>
        </SubmitButton>
      </StayForm>
    </div>
  );
}
