'use client';

import { useRef, useState, useTransition, type FormEvent, type FormHTMLAttributes, type ReactNode } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { areaRefusalFrom } from '@/lib/admin/area-refusal';
import { didNotSendWords, redirectSaysNo } from '@/lib/admin/kept-form';

/**
 * ✍ AN ADMIN FORM THAT NEVER LOSES WHAT YOU TYPED (admin phone walk, 24 Dec 2026).
 *
 * A reply sent from a phone with no signal threw the whole page away: "This surface crashed", the reply gone. A send-back
 * with no paper ticked came back with the reason wiped. This is the same form and the same action; the press is sent
 * from here, so a failed send is said under the form and the words stay in their boxes. A press that lands clears them,
 * as a plain form does. Where the action goes elsewhere, the browser still goes there.
 *
 * `StayForm` does this for the people's screens through a shared list of named doors; the admin's actions stay out of
 * that list on purpose, so this takes the action itself.
 */
export function KeptForm({
  action,
  children,
  ...rest
}: {
  action: (fd: FormData) => unknown;
  children: ReactNode;
} & Omit<FormHTMLAttributes<HTMLFormElement>, 'action' | 'onSubmit' | 'children'>) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const inFlight = useRef(false);

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    const form = e.currentTarget;
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const fd = new FormData(form, submitter ?? undefined);
    setError(null);
    start(async () => {
      try {
        await action(fd);
        form.reset();
      } catch (err) {
        // The action went somewhere: Next takes it there. Only an answer that says no keeps the words.
        if (redirectSaysNo(err) === false) form.reset();
        unstable_rethrow(err);
        setError(areaRefusalFrom(err as { digest?: string }) ?? didNotSendWords(err));
      } finally {
        inFlight.current = false;
      }
    });
  };

  return (
    <>
      <form {...rest} action={action as (fd: FormData) => void} aria-busy={pending || undefined} onSubmit={onSubmit} data-kept-form="">
        {children}
      </form>
      {error ? (
        <p role="alert" className="mt-2 w-full text-sn-base text-terracotta-700" data-kept-form-error="">
          {error}
        </p>
      ) : null}
    </>
  );
}
