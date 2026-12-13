'use client';

/**
 * 🫆 SIGN IN WITH FACE ID — the top of the sign-in card (plan #8879 § 5.3; drawing P6, P6s).
 *
 * Drawn ONLY where it can work (never a button with nothing behind it): the switch is on (`passkeysOn`, checked by the
 * card before this file is even fetched) and this phone or computer has Face ID / a fingerprint the browser can use
 * (`available()`). The word follows the device: Face ID · Touch ID · fingerprint · Windows Hello, or "Face ID or
 * fingerprint" when we can't tell. The desktop app's card never fetches this (its web view has no passkey entitlement).
 *
 * The phone's own sheet (P6s) asks which passkey; iOS / Android draws it, not us. A passkey sign-in is the whole
 * sign-in: no password, and it counts as the second step for an account with two-step sign-in (owner Q4), so the
 * code step is never shown after it.
 *
 * WHERE IT GOES AFTER. The same one rule as every other door (`landingForAccount`): a real `next` exactly as given
 * (a business door's `/auth/door?door=…` included), and a bare `/` → Home. In place (the card over a page) the
 * caller decides, as with a password; on the `/login` page it is a full navigation, so the server reads the new
 * session's cookies.
 *
 * 🔒 HONEST: a cancelled sheet and a failure each say their own words, and neither looks like success
 * (`lib/auth/passkey-words.ts`). 🛡 lib/auth/passkey-sign-in-is-honest.test.ts.
 */
import { useEffect, useState } from 'react';
import { Fingerprint, ScanFace } from 'lucide-react';
import { lastPasskeyDetail, supabasePasskeys, type PasskeyApi } from '@/lib/auth/passkey';
import { deviceCheckOf, PASSKEY_WORDS as W, type DeviceCheck } from '@/lib/auth/passkey-words';
import { landingForAccount } from '@/lib/auth-confirm-link';
import { safeNext } from '@/lib/safe-next';

export function FaceIdSignIn({
  next,
  api = supabasePasskeys,
}: {
  next: string;
  api?: PasskeyApi;
}) {
  const [check, setCheck] = useState<DeviceCheck | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void api.available().then((ok) => {
      if (live && ok) setCheck(deviceCheckOf(navigator.userAgent, navigator.maxTouchPoints ?? 0));
    });
    return () => {
      live = false;
    };
  }, [api]);

  if (!check) return null;

  async function signIn() {
    if (busy || !check) return;
    setBusy(true);
    setSaid(null);
    const r = await api.signIn();
    if (r !== 'ok') {
      setBusy(false);
      setSaid(r === 'cancelled' ? W.signInCancelled(check) : W.failed);
      setDetail(lastPasskeyDetail());
      return;
    }
    // 🔁 ALWAYS A WHOLE-PAGE LOAD, in place too (owner's iPhone test, 13 Dec 2026: the in-place sheet closed on the new
    // session while the middleware's two-step gate redirected, and the two fought). The passkey client wrote the new
    // session's cookies; the next request carries them, and the server (the gate, then the page) decides where it lands:
    // a Face ID sign-in counts as the second step (Q4), and anything still owed goes to the code step, never a race.
    // Busy stays on: the page is leaving.
    window.location.assign(landingForAccount(safeNext(next), null));
  }

  const Icon = check === 'Face ID' || check === 'Face ID or fingerprint' ? ScanFace : Fingerprint;
  return (
    <div className="hr-si-oauth" data-face-id-sign-in={said ? 'said' : 'ready'}>
      {said ? (
        <p role="alert" className="hr-si-banner hr-si-banner--error" data-face-id-says="">
          {said}
          {detail ? (
            <small className="mt-sn-1 block opacity-70" data-face-id-detail="">
              {W.details(detail)}
            </small>
          ) : null}
        </p>
      ) : null}
      <button type="button" className="hr-si-submit" onClick={() => void signIn()} disabled={busy} aria-busy={busy || undefined}>
        <Icon aria-hidden className="mr-2 inline h-4 w-4" strokeWidth={1.9} />
        {busy ? W.checking : W.signInWith(check)}
      </button>
    </div>
  );
}
