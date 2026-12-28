'use client';

/**
 * A7-27 (final check 25 Nov): "Save costs" and "Save crew" were bare `<form action={updateVendorCosts}>`. The action
 * throws on a refused write or quote read, and with no error boundary under the event the whole screen was replaced by
 * the root error page. This form calls the SAME action (no new server action) from `onSubmit` with `preventDefault` and
 * a transition — never as a form `action`, which React resets as "done" even after a caught failure — so on a failure
 * the typed values stay in the fields and the house line says so (HOUSE F4). A redirect (signed out) still goes
 * through: `unstable_rethrow` re-throws Next's own control errors, as the guest reply form does. The pending state is
 * handed to the form's button through `CostsFormPending` (SubmitButton's `pending`), and so is a save that landed
 * (`saveLanded`, the one rule): the button then says "Saved" for a moment.
 */
import { createContext, useContext, useState, useTransition, type FormEvent, type ReactNode } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { useChatReadOnly } from '@/app/_components/chat/chat-read-only';
import { SubmitButton } from '@/app/_components/submit-button';
import { refusalWords } from '@/lib/safe-form';
import { saveLanded } from '@/lib/saved-or-refused';
import { updateVendorCosts } from '../../../actions';

export const COSTS_NOT_SAVED = 'That did not save. Nothing changed — please try again.';

/** This form's save, running or landed — read by its SubmitButton, since `useFormStatus` sees no action. */
export const CostsFormPending = createContext({ pending: false, done: false });

export function CostsForm({ className, children }: { className?: string; children: ReactNode }) {
  const [failed, setFailed] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const readOnly = useChatReadOnly();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setFailed(null);
    setDone(false);
    start(async () => {
      try {
        // ⚡ No refresh: `updateVendorCosts` revalidates the workspace, and an action that revalidates answers WITH the
        // page's new render (lib/a-save-renders-once.test.ts). A refresh here would draw the page twice.
        const answer = await updateVendorCosts(formData);
        setFailed(refusalWords(answer));
        setDone(saveLanded(answer));
      } catch (err) {
        unstable_rethrow(err);
        setFailed(COSTS_NOT_SAVED);
      }
    });
  };
  // 👀 Suppliers is View for this person: the same figures, not to be typed over.
  if (readOnly) return <fieldset disabled className={className}>{children}</fieldset>;
  return (
    <form className={className} onSubmit={onSubmit} aria-busy={pending}>
      <CostsFormPending.Provider value={{ pending, done }}>{children}</CostsFormPending.Provider>
      {failed ? (
        <p role="alert" className="text-sm font-medium text-ink" data-costs-not-saved="">
          {failed}
        </p>
      ) : null}
    </form>
  );
}

/** The form's save button: the shared SubmitButton, told it is pending by the form (no form action to read). */
export function CostsSubmit({ className, children }: { className?: string; children: ReactNode }) {
  const { pending, done } = useContext(CostsFormPending);
  if (useChatReadOnly()) return null;
  return (
    <SubmitButton pendingLabel="Saving…" pending={pending} done={done} className={className}>
      {children}
    </SubmitButton>
  );
}
