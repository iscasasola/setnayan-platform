'use client';

import { useActionState } from 'react';
import { Check } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { saveFeeReviewMin, type ReviewMinState } from './actions';

/** Takes one line off "Credits to look at". The line goes with the page's own refresh; only a refusal is said here. */
export function LookedAtButton({ creditId }: { creditId: string }) {
  const [state, act, pending] = useActionState<ReviewMinState, FormData>(saveFeeReviewMin, { ok: false, message: null });
  return (
    <form action={act} className="flex items-center gap-2">
      <input type="hidden" name="looked_credit_id" value={creditId} />
      {state.message && !state.ok ? (
        <span role="alert" className="text-[13px] text-[rgb(var(--color-danger))]">
          {state.message}
        </span>
      ) : null}
      <ActionButton tone="neutral" icon={Check} label="Looked at" type="submit" disabled={pending} />
    </form>
  );
}
