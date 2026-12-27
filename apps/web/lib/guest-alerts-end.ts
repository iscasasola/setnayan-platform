import { signsOutNow } from './guest-pass-here';
import { onSignalBack } from './signal-back';

/** Set in this browser when a guest's alerts were saved here: the cookie that remembers them is closed to scripts. */
export const ALERTS_ON_KEY = 'setnayan.alerts.on';
/** Set per event when a sign-out was pressed here and the alerts may still be there. */
export const ALERTS_END_KEY = 'setnayan.alerts.end.';

const has = (key: string) => {
  try {
    return window.localStorage.getItem(key) !== null;
  } catch {
    return false; // storage refused
  }
};
const put = (key: string, on: boolean) => {
  try {
    if (on) window.localStorage.setItem(key, '1');
    else window.localStorage.removeItem(key);
  } catch {
    /* storage refused */
  }
};

export const alertsAreOnHere = () => put(ALERTS_ON_KEY, true);

/**
 * 🔕 THIS PHONE'S ALERTS END WHEN THEY SHOULD, AND THE COOKIE THAT REMEMBERS THEM GOES TOO (27 Dec 2026).
 *
 *   · A sign-out pressed with no signal: the server ends them with the sign-out itself (`lib/guest-alerts-here.server.ts`);
 *     this only remembers that one was pressed, and asks once more when there is a signal.
 *   · Alerts turned off in the browser (the only place a guest can): the browser tells no server, so the page does — at
 *     once while it is open, else at the next visit. That is every event's, so `end` is asked with no event.
 *
 * A phone that never turned alerts on here has none to end: nothing is kept and nothing is asked. Returns the way to stop.
 */
export function watchAlertsEnd(eventId: string, endAlerts: (eventId: string) => Promise<{ ok: boolean }>): () => void {
  if (typeof Notification === 'undefined') return () => {};
  const key = ALERTS_END_KEY + eventId;
  const turnedOff = () => Notification.permission !== 'granted' && has(ALERTS_ON_KEY);
  let here = true;
  let stopWaiting = () => {};
  const end = async (): Promise<void> => {
    const off = turnedOff();
    if (!here || (!off && !has(key))) return;
    const done = await endAlerts(off ? '' : eventId).then((r) => r.ok, () => false);
    if (done) {
      put(key, false);
      if (off) put(ALERTS_ON_KEY, false);
      return;
    }
    // Asked again only while something is owed: a page with nothing to end never asks for the signal.
    stopWaiting();
    if (here) stopWaiting = onSignalBack(() => void end());
  };
  void end();

  let permission: PermissionStatus | null = null;
  const changed = () => void end();
  if (has(ALERTS_ON_KEY)) {
    void navigator.permissions
      ?.query({ name: 'notifications' })
      .then((p) => {
        if (!here) return;
        permission = p;
        p.addEventListener('change', changed);
      })
      .catch(() => {});
  }
  const onSubmit = (e: Event) => {
    if (Notification.permission === 'granted' && signsOutNow(e.target as HTMLFormElement)) put(key, true);
  };
  document.addEventListener('submit', onSubmit, true);
  return () => {
    here = false;
    stopWaiting();
    permission?.removeEventListener('change', changed);
    document.removeEventListener('submit', onSubmit, true);
  };
}
