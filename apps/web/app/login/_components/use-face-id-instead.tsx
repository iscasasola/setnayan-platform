'use client';

/**
 * 🫆 "USE FACE ID INSTEAD" on the code step (plan #8879 § 3.5; drawing P4).
 *
 * Shown only when it can work: the switch is on (the code step checks `passkeysOn` before fetching this file), this
 * device has Face ID / a fingerprint, and the account has at least one passkey (Supabase lists them for a session that
 * has not typed its code yet). A passkey sign-in counts as the second step (owner Q4), so a success here is the code
 * step's success: `onDone`, exactly as six right digits would be.
 *
 * 🔒 A cancelled sheet and a failure each say their own words under the button; neither looks like success.
 */
import { useEffect, useState } from 'react';
import { Fingerprint, ScanFace } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { lastPasskeyDetail, supabasePasskeys, type PasskeyApi } from '@/lib/auth/passkey';
import { deviceCheckOf, PASSKEY_WORDS as W, type DeviceCheck } from '@/lib/auth/passkey-words';

export function UseFaceIdInstead({ onDone, api = supabasePasskeys }: { onDone: () => void; api?: PasskeyApi }) {
  const [check, setCheck] = useState<DeviceCheck | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      if (!(await api.available())) return;
      const mine = await api.list();
      if (live && mine.ok && mine.items.length > 0) setCheck(deviceCheckOf(navigator.userAgent, navigator.maxTouchPoints ?? 0));
    })();
    return () => {
      live = false;
    };
  }, [api]);

  if (!check) return null;

  async function go() {
    if (busy || !check) return;
    setBusy(true);
    setSaid(null);
    const r = await api.signIn();
    setBusy(false);
    if (r === 'ok') onDone();
    else {
      setSaid(r === 'cancelled' ? W.cancelled(check) : W.failed);
      setDetail(lastPasskeyDetail());
    }
  }

  return (
    <div className="mt-sn-3 space-y-sn-2" data-use-face-id="">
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
      <ActionButton
        type="button"
        tone="neutral"
        icon={check === 'Face ID' || check === 'Face ID or fingerprint' ? ScanFace : Fingerprint}
        label={W.insteadLabel(check)}
        busy={busy ? W.checking : null}
        onClick={() => void go()}
        className="w-full"
      />
    </div>
  );
}
