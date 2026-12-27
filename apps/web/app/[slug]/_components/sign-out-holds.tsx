'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useToast } from '@/app/_components/toast/toast-provider';
import { endPassHere, signsOutNow } from '@/lib/guest-pass-here';
import { answeredJustNow, onSignalBack, ourServerAnswers } from '@/lib/signal-back';

/** How long a press waits for our server before it is finished here. */
const WAITS_MS = 3_000;
const ERASES_WITHIN_MS = 2_000;

export const SIGNED_OUT_HERE = { head: 'Signed out on this phone.', line: 'We’ll finish it when there is signal.' };
export const SIGN_OUT_NEEDS_INTERNET = 'Signing out needs internet. Try again when there is signal.';

/**
 * 🔖 A SIGN-OUT HOLDS FROM THE PRESS (27 Dec 2026). Every guest sign-out on this page (the forms to `/{slug}/sign-out`)
 * first ends this phone's pass (`endPassHere`), then goes to our server as always. With no signal the page itself does
 * the rest: the saved pages are erased, this page is put away, and the next request that reaches our server finishes it,
 * whichever address that is. When the pass could not be ended here it says so and claims nothing.
 */
export function SignOutHolds({ eventId }: { eventId: string }) {
  const toast = useToast();
  const [out, setOut] = useState<string | null>(null);

  useEffect(() => {
    let busy = false;
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;
      if (e.defaultPrevented || !signsOutNow(form)) return;
      const ended = endPassHere(eventId);
      if (answeredJustNow() && !busy) return;
      e.preventDefault();
      if (busy) return;
      busy = true;
      const path = form.getAttribute('action') ?? '';
      const button = e.submitter;
      button?.setAttribute('aria-busy', 'true');
      void (navigator.onLine === false ? Promise.resolve(false) : ourServerAnswers(WAITS_MS)).then(async (ours) => {
        if (ours) return HTMLFormElement.prototype.submit.call(form);
        button?.removeAttribute('aria-busy');
        busy = false;
        if (!ended) return toast.info(SIGN_OUT_NEEDS_INTERNET);
        setOut(path.replace(/\/sign-out$/, ''));
        await eraseSavedPages(path);
      });
    };
    document.addEventListener('submit', onSubmit, true);
    return () => document.removeEventListener('submit', onSubmit, true);
  }, [eventId, toast]);

  useEffect(() => (out === null ? undefined : onSignalBack(() => window.location.replace(out))), [out]);

  if (out === null) return null;
  return createPortal(
    <div data-signed-out-here="" className="flex min-h-dvh flex-col items-center justify-center bg-paper px-6 text-center text-ink">
      {/* Nothing of the page behind it stays readable. */}
      <style>{'body > :not([data-signed-out-here]) { display: none !important; }'}</style>
      <p role="alert" className="text-lg">
        {SIGNED_OUT_HERE.head}
        <span className="mt-2 block text-base">{SIGNED_OUT_HERE.line}</span>
      </p>
    </div>,
    document.body,
  );
}

/** The worker erases this event's saved pages, as it does when a sign-out goes by. Bounded: an old worker never answers. */
function eraseSavedPages(path: string): Promise<void> {
  const worker = navigator.serviceWorker?.controller;
  if (!worker) return Promise.resolve();
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => resolve();
    window.setTimeout(resolve, ERASES_WITHIN_MS);
    worker.postMessage({ type: 'GUEST_SIGNED_OUT', path }, [port2]);
  });
}
