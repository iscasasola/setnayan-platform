/**
 * 🔕 AN ACCOUNT'S ALERTS LEAVE THIS DEVICE WITH ITS SIGN-OUT (27 Dec 2026). They belong to a browser or an iPhone, not to
 * the session, so a signed-out phone went on showing them.
 *   · The device's own address for alerts travels WITH the sign-out, as a field of its form, and the route takes away the
 *     rows the leaving accounts hold for it (`lib/account-alerts-here.server.ts`): one request, so never one without the other.
 *   · A browser whose last account leaves also ends its subscription here, so nothing arrives even if our rows stayed.
 *     While another account stays parked on the device it is left alone: the address may be carrying that one's alerts.
 * Loaded only at the press.
 */
import { nativePushAddress, nativePushAvailable } from '@/lib/native-push';
import { ALERTS_HERE_FIELD } from '@/lib/account-sign-out-press';

export async function endAccountAlertsHere(form: HTMLFormElement, othersStay: boolean): Promise<void> {
  const carry = (address: string) => {
    const field = form.querySelector<HTMLInputElement>(`input[name="${ALERTS_HERE_FIELD}"]`) ?? form.appendChild(document.createElement('input'));
    Object.assign(field, { type: 'hidden', name: ALERTS_HERE_FIELD, value: address });
  };
  if (nativePushAvailable()) {
    const address = await nativePushAddress();
    if (address) carry(address);
    return;
  }
  // Never `ready`: it waits for ever in a browser with no worker, and that one has no alerts.
  const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();
  if (!sub) return;
  carry(sub.endpoint);
  if (!othersStay) await sub.unsubscribe();
}
