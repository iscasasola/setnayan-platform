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
import { createContext, useContext, useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { useChatReadOnly } from '@/app/_components/chat/chat-read-only';
import { SubmitButton } from '@/app/_components/submit-button';
import { refusalWords } from '@/lib/safe-form';
import { saveLanded } from '@/lib/saved-or-refused';
import { COSTS_START_FIELD } from '@/lib/costs-from-base';
import { boxesOf, type Boxes } from '@/lib/card-merge-fields';
import { updateVendorCosts } from '../../../actions';

export const COSTS_NOT_SAVED = 'That did not save. Nothing changed — please try again.';

/** This form's save, running or landed — read by its SubmitButton, since `useFormStatus` sees no action. */
export const CostsFormPending = createContext({ pending: false, done: false });

export function CostsForm({ className, children }: { className?: string; children: ReactNode }) {
  const [failed, setFailed] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  /* 🔀 What each cost read when this form was opened, and after a save what was saved: the save writes only what differs.
     Kept here, not read off the page again: a page drawn anew would call another host's figure this form's start. */
  const formRef = useRef<HTMLFormElement>(null);
  const started = useRef<Boxes>({});
  const drawn = useRef(new Map<string, string>());
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const fd = new FormData(form);
    // Typed before the page was ready: that is a change, so it counts from what the box was drawn with.
    for (const el of Array.from(form.elements)) {
      if (!(el instanceof HTMLInputElement) || !el.name || el.type === 'hidden') continue;
      if (el.type === 'checkbox') {
        fd.delete(el.name);
        if (el.defaultChecked) fd.append(el.name, el.value);
      } else fd.set(el.name, el.defaultValue);
    }
    started.current = boxesOf(fd);
  }, []);
  // The page drawn anew with another host's figure: a box nobody typed in here shows it, beside the total that counts it.
  useEffect(() => {
    for (const el of Array.from(formRef.current?.elements ?? [])) {
      if (!(el instanceof HTMLInputElement) || !el.name || el.type === 'hidden' || el.type === 'checkbox') continue;
      const before = drawn.current.get(el.name);
      drawn.current.set(el.name, el.defaultValue);
      if (before === undefined || before === el.defaultValue || el.value !== (started.current[el.name]?.[0] ?? '')) continue;
      el.value = el.defaultValue;
      started.current[el.name] = [el.defaultValue];
    }
  });
  const [pending, start] = useTransition();
  const readOnly = useChatReadOnly();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const sent = boxesOf(formData);
    formData.set(COSTS_START_FIELD, JSON.stringify(started.current));
    setNote(null);
    setFailed(null);
    setDone(false);
    start(async () => {
      try {
        // ⚡ No refresh: `updateVendorCosts` revalidates the workspace, and an action that revalidates answers WITH the
        // page's new render (lib/a-save-renders-once.test.ts). A refresh here would draw the page twice.
        const answer = await updateVendorCosts(formData);
        setFailed(refusalWords(answer));
        setDone(saveLanded(answer));
        if (saveLanded(answer)) started.current = sent;
        if (answer?.status === 'ok') setNote(answer.note);
      } catch (err) {
        unstable_rethrow(err);
        setFailed(COSTS_NOT_SAVED);
      }
    });
  };
  // 👀 Suppliers is View for this person: the same figures, not to be typed over.
  if (readOnly) return <fieldset disabled className={className}>{children}</fieldset>;
  return (
    <form className={className} onSubmit={onSubmit} ref={formRef} aria-busy={pending}>
      <CostsFormPending.Provider value={{ pending, done }}>{children}</CostsFormPending.Provider>
      {note ? (
        <p role="status" className="text-sm text-ink/75" data-costs-note="">
          {note}
        </p>
      ) : null}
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
