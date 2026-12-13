'use client';

/**
 * 🫆 "Sign in faster next time with Face ID?" (owner, 13 Dec 2026; plan #8879 § 5.3, drawing P6o). Fetched only by
 * `face-id-offer-gate.tsx`, right after a sign-in.
 *
 * Asked only when it can work: the device has Face ID / a fingerprint / Windows Hello the browser can use, AND the
 * account has no passkey on Setnayan yet. A list that can't be read asks nothing (never a guess).
 *  · Turn on → the SAME enrolment as Profile › Quick sign-in (`supabasePasskeys.add`). Success or failure, the person
 *    stays on the page they landed on; a failure is one plain toast.
 *  · Not now (or closing the sheet) → not asked again on this device for 30 days.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { ScanFace, X } from 'lucide-react';
import { Sheet } from './sheet';
import { useToast } from './toast/toast-provider';
import { ActionButton } from '@/components/action-button';
import { supabasePasskeys, type PasskeyApi } from '@/lib/auth/passkey';
import { deviceCheckOf, PASSKEY_WORDS as W, type DeviceCheck } from '@/lib/auth/passkey-words';
import { FACE_ID_OFFER_SNOOZE_KEY, offerFits, snoozedUntil } from '@/lib/auth/face-id-offer';
import { isTauri } from '@/lib/desktop-oauth';

export function FaceIdOfferSheet({ onDone, api = supabasePasskeys }: { onDone: () => void; api?: PasskeyApi }) {
  const toast = useToast();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [check, setCheck] = useState<DeviceCheck>('Face ID or fingerprint');
  const [busy, setBusy] = useState(false);
  // The parent's `onDone` may be a new function every render; the check below runs once per sheet, not per render.
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    let live = true;
    // The desktop app's web view has no passkey entitlement (plan § 5.3): never asked there.
    if (isTauri()) {
      done.current();
      return;
    }
    setCheck(deviceCheckOf(navigator.userAgent, navigator.maxTouchPoints ?? 0));
    void Promise.all([api.available(), api.list()]).then(([can, list]) => {
      if (!live) return;
      if (offerFits(can, list.ok ? { ok: true, count: list.items.length } : { ok: false })) setOpen(true);
      else done.current();
    });
    return () => {
      live = false;
    };
  }, [api]);

  function notNow() {
    try {
      window.localStorage.setItem(FACE_ID_OFFER_SNOOZE_KEY, String(snoozedUntil(Date.now())));
    } catch {
      /* No storage (a private window): it is asked again after the next sign-in, never more than once per sign-in. */
    }
    setOpen(false);
    done.current();
  }

  async function turnOn() {
    setBusy(true);
    const r = await api.add();
    setBusy(false);
    setOpen(false);
    done.current();
    if (r === 'ok') toast.success(W.added(check));
    else if (r === 'exists') toast.info(W.exists);
    else if (r === 'cancelled') toast.info(W.addCancelled(check));
    else toast.error(W.addFailed(check));
  }

  return (
    <Sheet open={open} onClose={notNow} labelledById={titleId}>
      <div className="space-y-sn-4 p-sn-4" data-face-id-offer="">
        <div>
          <h2 id={titleId} className="pr-12 text-sn-xl font-semibold text-ink">
            {W.offerTitle(check)}
          </h2>
          <p className="mt-sn-1 text-sn-md text-ink/70">{W.offerLead(check)}</p>
        </div>
        <ActionButton
          type="button"
          tone="brand"
          main
          icon={ScanFace}
          label={W.turnOn(check)}
          busy={busy ? W.checking : null}
          onClick={() => void turnOn()}
          className="w-full"
        />
        <ActionButton type="button" tone="neutral" quiet icon={X} label={W.notNow} onClick={notNow} className="w-full" />
      </div>
    </Sheet>
  );
}
