'use client';

import { useActionState, useState } from 'react';
import { Check } from 'lucide-react';
import { FormRows, TypedRow } from '@/app/_components/form-row';
import { ActionButton } from '@/components/action-button';
import { saveFeeReviewMin, type ReviewMinState } from './actions';

/** The price Setnayan sets when a shop says its quote is not the price. The shop's fee follows from it at the yes. */
export function CreditPriceForm({ creditId, pesos }: { creditId: string; pesos: string }) {
  const [price, setPrice] = useState(pesos);
  const [state, act, pending] = useActionState<ReviewMinState, FormData>(saveFeeReviewMin, { ok: false, message: null });
  return (
    <form action={act} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="price_credit_id" value={creditId} />
      <FormRows width="short">
        <TypedRow name="Price" value={price} amount centavos required fieldName="price" onKeep={(t) => setPrice(t)} data="credit-price" />
      </FormRows>
      <ActionButton tone="ok" icon={Check} label="Set the price" type="submit" disabled={pending} />
      {state.message && !state.ok ? (
        <span role="alert" className="text-sn-md text-[rgb(var(--color-danger))]">
          {state.message}
        </span>
      ) : null}
    </form>
  );
}
