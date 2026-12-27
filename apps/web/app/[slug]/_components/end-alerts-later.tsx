'use client';

import { useEffect } from 'react';
import { signsOutNow } from '@/lib/guest-pass-here';
import { onSignalBack } from '@/lib/signal-back';
import { saveGuestPushSubscription } from '../seat/actions/guest-push-actions';

/**
 * 🔕 A SIGN-OUT PRESSED WITH NO SIGNAL STILL ENDS THIS PHONE'S ALERTS — at the next visit that has one. The server ends
 * them with the sign-out itself (`lib/guest-alerts-here.server.ts`); this only remembers that a sign-out was pressed, and
 * asks once more. A phone that never allowed notifications has none to end: nothing is kept and nothing is asked.
 */
export const ALERTS_END_KEY = 'setnayan.alerts.end.';

export function EndAlertsLater({ eventId }: { eventId: string }) {
  useEffect(() => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const key = ALERTS_END_KEY + eventId;
    const finish = async () => {
      try {
        if (window.localStorage.getItem(key) === null) return;
        if ((await saveGuestPushSubscription({ end: eventId })).ok) window.localStorage.removeItem(key);
      } catch {
        /* no signal, or storage refused: the next visit asks again */
      }
    };
    // Asked again only while something is owed: a page with nothing to end never asks for the signal.
    let off = () => {};
    let here = true;
    void finish().then(() => {
      try {
        if (here && window.localStorage.getItem(key) !== null) off = onSignalBack(() => void finish());
      } catch {
        /* storage refused */
      }
    });
    const onSubmit = (e: Event) => {
      const form = e.target as HTMLFormElement;
      if (!signsOutNow(form)) return;
      try {
        window.localStorage.setItem(key, '1');
      } catch {
        /* storage refused */
      }
    };
    document.addEventListener('submit', onSubmit, true);
    return () => {
      here = false;
      off();
      document.removeEventListener('submit', onSubmit, true);
    };
  }, [eventId]);
  return null;
}
