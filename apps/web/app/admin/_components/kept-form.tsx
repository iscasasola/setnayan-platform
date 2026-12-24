'use client';

import { useEffect, useRef, useState, useTransition, type FormEvent, type FormHTMLAttributes, type ReactNode } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { areaRefusalFrom } from '@/lib/admin/area-refusal';
import { didNotSendWords, redirectSaysNo, refusalIn } from '@/lib/admin/kept-form';

/**
 * ✍ AN ADMIN FORM THAT NEVER LOSES WHAT YOU TYPED (admin phone walk, 24 Dec 2026).
 *
 * A reply sent from a phone with no signal threw the whole page away: "This surface crashed", the reply gone. A send-back
 * with no paper ticked came back with the reason wiped. This is the same form and the same action; the press is sent
 * from here, so a failed send is said under the form and the words stay in their boxes. A press that lands clears them,
 * as a plain form does. Where the action goes elsewhere, the browser still goes there.
 *
 * A refusal that sends the browser back to the page ("Pick the paper that needs a new copy.") redraws the page, so the
 * words are held in this tab for that one redraw and put back in the same form, with the reason under it.
 *
 * `StayForm` does this for the people's screens through a shared list of named doors; the admin's actions stay out of
 * that list on purpose, so this takes the action itself.
 */
type Held = { fields: [string, string][]; said: string | null };
/** This tab's memory only: never stored, taken once. */
const held = new Map<string, Held>();

/** Which form this is: its hidden ids and its own words (Reject and Escalate on one appeal share an id). */
function formKey(form: HTMLFormElement): string {
  const ids = [...form.querySelectorAll<HTMLInputElement>('input[type="hidden"]')]
    .filter((i) => i.name && !i.name.startsWith('$'))
    .map((i) => `${i.name}=${i.value}`);
  return `${ids.join('&')}|${form.textContent ?? ''}`;
}

function putBack(form: HTMLFormElement, fields: Held['fields']) {
  for (const el of form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('textarea, input:not([type="hidden"])')) {
    if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
      el.checked = fields.some(([n, v]) => n === el.name && v === el.value);
    } else {
      const was = fields.find(([n]) => n === el.name);
      if (was) el.value = was[1];
    }
  }
  const fold = form.closest('details');
  if (fold) fold.open = true;
  form.scrollIntoView({ block: 'center' });
}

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
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const form = formRef.current;
    if (!form || held.size === 0) return;
    const key = formKey(form);
    const was = held.get(key);
    if (!was) return;
    held.delete(key);
    putBack(form, was.fields);
    setError(was.said);
  }, []);

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    const form = e.currentTarget;
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const fd = new FormData(form, submitter ?? undefined);
    const key = formKey(form);
    setError(null);
    start(async () => {
      try {
        await action(fd);
        form.reset();
      } catch (err) {
        // The action went somewhere: Next takes it there. Only an answer that says no keeps the words.
        const no = redirectSaysNo(err);
        if (no === false) form.reset();
        if (no) {
          held.clear();
          held.set(key, {
            fields: [...fd.entries()].filter((f): f is [string, string] => typeof f[1] === 'string'),
            said: refusalIn(err),
          });
        }
        unstable_rethrow(err);
        setError(areaRefusalFrom(err as { digest?: string }) ?? didNotSendWords(err));
      } finally {
        inFlight.current = false;
      }
    });
  };

  return (
    <>
      <form {...rest} ref={formRef} action={action as (fd: FormData) => void} aria-busy={pending || undefined} onSubmit={onSubmit} data-kept-form="">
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
