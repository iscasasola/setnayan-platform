'use client';

import { useState, useTransition } from 'react';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { deletePayment } from '@/app/dashboard/[eventId]/budget/actions';
import { pesoFromCentavos } from '@/lib/accepted-quote-terms';
import { removePaymentWords } from '@/lib/first-payment-once';
import type { PaymentHistory } from '@/lib/payment-history';

/**
 * 🖼 "Something wrong? Remove it and record again." (30 Dec 2026) — under a payment the supplier has not answered. A picture
 * is not swapped: the payment is removed, as by its swipe, and recorded again. A confirmed or refused one has no line.
 */
export function WrongPicture({ eventId, vendorName, history, onRemoved }: { eventId: string; vendorName: string; history: PaymentHistory | null; onRemoved?: () => void }) {
  const { confirm, dialog } = useConfirm();
  const [pending, start] = useTransition();
  const [refused, setRefused] = useState<string | null>(null);
  const waiting = history?.state === 'rows' ? history.rows.filter((r) => !r.confirmed && !r.refused) : [];
  if (waiting.length === 0) return null;
  return (
    <div data-wrong-picture="">
      {dialog}
      {waiting.map((r) => (
        <div key={r.id} className="text-sn-md leading-snug text-[color:var(--m-slate-2)]">
          {waiting.length > 1 ? `${pesoFromCentavos(r.amountCentavos)}: something` : 'Something'} wrong?{' '}
          <button
            type="button"
            disabled={pending}
            className="sn-press -my-3 inline-flex min-h-11 items-center font-semibold text-sn-accent"
            onClick={async () => {
              const words = removePaymentWords(r.isFirstPayment, vendorName);
              if (!(await confirm({ title: words.title, body: words.body, confirmLabel: 'Remove', cancelLabel: 'Keep it', destructive: true }))) return;
              setRefused(null);
              start(async () => {
                const form = new FormData();
                form.set('event_id', eventId);
                form.set('payment_id', r.id);
                const answer = await deletePayment(form).catch(() => ({ ok: false as const, error: 'We couldn’t check that payment. Try again.' }));
                if (answer.ok) onRemoved?.();
                else setRefused(answer.error);
              });
            }}
          >
            {pending ? 'Removing…' : 'Remove it'}
          </button>{' '}
          and record again.
        </div>
      ))}
      {refused ? (
        <p role="alert" className="text-sn-md font-medium text-danger-700">
          {refused}
        </p>
      ) : null}
    </div>
  );
}
