'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { SIGNING_OUT, SIGN_OUT_NEEDS_INTERNET, changesWaitQuestion, endAlertsThenSend, signOutPressed } from '@/lib/account-sign-out-press';
import { supplierChangesWaiting } from '@/lib/offline/waiting-here';
import { ourServerAnswers } from '@/lib/signal-back';

/** Only when there is something to ask, and our server has just answered by then. */
const ConfirmDialog = dynamic(() => import('@/app/_components/confirm-dialog').then((m) => m.ConfirmDialog), { ssr: false });

/**
 * 🚪 What every "Sign out" of an account puts on its form (`lib/account-sign-out-press.ts`): `onSubmit`, the button's words
 * for now, and the question to draw. `othersStay`: another account stays on this device after it. The form stays a plain POST
 * to its route — with script off it signs out as it did.
 */
export function useSignOutPress({ othersStay = false }: { othersStay?: boolean } = {}): { onSubmit: (e: FormEvent<HTMLFormElement>) => void; words: (idle: string) => ReactNode; question: ReactNode } {
  const [now, setNow] = useState<'idle' | 'asking' | 'needs'>('idle');
  const [leaving, setLeaving] = useState<{ form: HTMLFormElement; waiting: number } | null>(null);
  const busy = useRef(false);

  // Back to a page the browser had kept, after a sign-out that never arrived.
  useEffect(() => {
    const again = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      busy.current = false;
      setNow('idle');
    };
    window.addEventListener('pageshow', again);
    return () => window.removeEventListener('pageshow', again);
  }, []);

  const send = (form: HTMLFormElement) =>
    void endAlertsThenSend({
      endAlerts: () => import('@/lib/account-alerts-end').then((m) => m.endAccountAlertsHere(form, othersStay)),
      send: () => HTMLFormElement.prototype.submit.call(form),
    });
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setNow('asking');
    const form = e.currentTarget;
    void signOutPressed({ answers: ourServerAnswers, waiting: () => supplierChangesWaiting() }).then((press) => {
      if (press === 'go') return send(form);
      busy.current = false;
      setNow(press === 'needs' ? 'needs' : 'idle');
      if (press !== 'needs') setLeaving({ form, waiting: press.waiting });
    });
  };

  const ask = leaving ? changesWaitQuestion(leaving.waiting) : null;
  return {
    onSubmit,
    words: (idle) => (now === 'idle' ? idle : <span role="status">{now === 'asking' ? SIGNING_OUT : SIGN_OUT_NEEDS_INTERNET}</span>),
    question:
      leaving && ask ? (
        <ConfirmDialog
          open
          title={ask.title}
          body={ask.body}
          confirmLabel="Sign out"
          cancelLabel="Keep"
          onConfirm={() => {
            setLeaving(null);
            busy.current = true;
            setNow('asking');
            send(leaving.form);
          }}
          onCancel={() => setLeaving(null)}
        />
      ) : null,
  };
}
