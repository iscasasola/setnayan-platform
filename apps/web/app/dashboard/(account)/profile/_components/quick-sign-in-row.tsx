'use client';

/**
 * 🫆 Profile › Sign-in & security › QUICK SIGN-IN (Face ID / fingerprint passkeys; plan #8879 § 5.3; drawing P1, P1b).
 *
 * The row sits under Two-step sign-in on the page every account sees (Q5: every account that signs in). Off → "Off ·
 * Face ID on this phone" with **Turn on**; on → one line per passkey (its name from Supabase: iCloud Keychain, Google
 * Password Manager, 1Password…, "Added 2 Dec · last used 5 Dec") with **Remove**, and **Add this device**.
 *
 * Shown only when the switch is on (the page checks `passkeysOn`). **Turn on** and **Add this device** show only on a
 * device with Face ID / a fingerprint the browser can use; elsewhere the row says where to add one. Remove is a button
 * on the row (the drawing's swipe is not built: a button reaches the same place for every hand and screen reader).
 *
 * Supabase asks for the two-step code before a passkey is added or removed when the account has two-step sign-in
 * (`insufficient_aal`, even right after a Face ID sign-in). Then the same "Enter your code" sheet as Remove on the
 * Two-step row opens, and the step runs again after the code.
 *
 * 🔒 HONEST STATES: a list that could not be read says so with Try again (never "Off"); every failure is a plain
 * reason; cancelling the phone's sheet adds nothing and says so.
 */
import { useCallback, useEffect, useId, useState } from 'react';
import { Fingerprint, Plus, RotateCw, ScanFace, Trash2 } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Sk } from '@/components/skeletons';
import { Sheet } from '@/app/_components/sheet';
import { useToast } from '@/app/_components/toast/toast-provider';
import { supabasePasskeys, type PasskeyApi, type PasskeyItem } from '@/lib/auth/passkey';
import { deviceCheckOf, passkeyLine, PASSKEY_WORDS as W, type DeviceCheck } from '@/lib/auth/passkey-words';
import { supabaseTwoStep, type TwoStepApi } from '@/lib/auth/two-step-client';
import type { CodeOutcome } from '@/lib/auth/two-step-words';
import { dayMonth } from '@/lib/format-date';
import { manilaDayOf } from '@/lib/not-available';
import { TwoStepConfirm } from './two-step-confirm';

type Listed = 'loading' | 'failed' | PasskeyItem[];
type Pending = null | { kind: 'add' } | { kind: 'remove'; id: string };

const day = (iso: string) => dayMonth(manilaDayOf(iso));

export function QuickSignInRow({
  factorIds,
  api = supabasePasskeys,
  twoStep = supabaseTwoStep,
}: {
  /** The account's verified authenticator, for the code Supabase asks before a change; null when it has none. */
  /** The account's authenticators: a code from any of them works. Empty = none. */
  factorIds: string[];
  api?: PasskeyApi;
  twoStep?: TwoStepApi;
}) {
  const toast = useToast();
  const titleId = useId();
  const [listed, setListed] = useState<Listed>('loading');
  const [check, setCheck] = useState<DeviceCheck>('Face ID or fingerprint');
  const [here, setHere] = useState<boolean | null>(null);
  const [working, setWorking] = useState<null | 'add' | string>(null);
  const [pending, setPending] = useState<Pending>(null);

  const read = useCallback(async () => {
    setListed('loading');
    const r = await api.list();
    setListed(r.ok ? r.items : 'failed');
  }, [api]);

  useEffect(() => {
    setCheck(deviceCheckOf(navigator.userAgent, navigator.maxTouchPoints ?? 0));
    void api.available().then(setHere);
    void read();
  }, [api, read]);

  async function add() {
    setWorking('add');
    const r = await api.add();
    setWorking(null);
    if (r === 'ok') {
      toast.success(W.added(check));
      void read();
    } else if (r === 'needs-code') askCode({ kind: 'add' });
    else if (r === 'exists') toast.info(W.exists);
    else if (r === 'cancelled') toast.info(W.addCancelled(check));
    else toast.error(W.addFailed(check));
  }

  async function remove(id: string) {
    setWorking(id);
    const r = await api.remove(id);
    setWorking(null);
    if (r === 'ok') {
      toast.success(W.removed);
      void read();
    } else if (r === 'needs-code') askCode({ kind: 'remove', id });
    else toast.error(W.removeFailed);
  }

  function askCode(p: Exclude<Pending, null>) {
    // `needs-code` comes only for an account with an authenticator; without one there is no code to ask for.
    if (factorIds.length === 0) {
      toast.error(p.kind === 'add' ? W.addFailed(check) : W.removeFailed);
      return;
    }
    setPending(p);
  }

  async function codeThen(code: string): Promise<CodeOutcome> {
    if (factorIds.length === 0 || !pending) return 'failed';
    const r = await twoStep.verifyAny(factorIds, code);
    if (r !== 'ok') return r;
    const was = pending;
    setPending(null);
    if (was.kind === 'add') await add();
    else await remove(was.id);
    return 'ok';
  }

  const items = Array.isArray(listed) ? listed : null;
  const on = Boolean(items && items.length > 0);
  const Icon = check === 'Face ID' || check === 'Face ID or fingerprint' ? ScanFace : Fingerprint;

  return (
    <div
      className="sn-row p-4"
      data-quick-sign-in={listed === 'loading' ? 'loading' : listed === 'failed' ? 'unread' : on ? 'on' : 'off'}
    >
      <div className="flex items-center gap-sn-3">
        <Icon aria-hidden className="h-5 w-5 shrink-0 text-ink/70" strokeWidth={1.9} />
        <span className="min-w-0 flex-1">
          <span className="block text-sn-base font-medium text-ink">{W.rowTitle}</span>
          <span className="block text-sn-sm text-ink/60">
            {listed === 'loading' ? (
              <Sk className="mt-sn-1 h-3 w-28 rounded-sm" />
            ) : listed === 'failed' ? (
              W.listCouldntRead
            ) : on ? (
              <>
                <em className="font-semibold not-italic text-success-700">{W.rowOn}</em> · {check}
              </>
            ) : here === false ? (
              W.notHere
            ) : (
              W.rowOff(check)
            )}
          </span>
        </span>
        {listed === 'failed' ? (
          <ActionButton type="button" tone="neutral" icon={RotateCw} label="Try again" onClick={() => void read()} />
        ) : listed !== 'loading' && !on && here ? (
          <ActionButton
            type="button"
            tone="neutral"
            icon={Icon}
            label={W.turnOn(check)}
            busy={working === 'add' ? W.checking : null}
            onClick={() => void add()}
          />
        ) : null}
      </div>

      {on && items ? (
        <ul className="mt-sn-3 divide-y divide-ink/10 border-t border-ink/10">
          {items.map((p) => (
            <li key={p.id} className="flex items-center gap-sn-3 py-sn-3" data-passkey={p.id}>
              <span className="min-w-0 flex-1">
                <span className="block text-sn-base font-medium text-ink">{p.name ?? W.unnamed}</span>
                <span className="block break-words text-sn-sm text-ink/60 tabular-nums">
                  {passkeyLine(p.createdAt, p.lastUsedAt, day)}
                </span>
              </span>
              <ActionButton
                type="button"
                tone="danger"
                quiet
                icon={Trash2}
                label={W.remove}
                name={`${W.remove} ${p.name ?? W.unnamed}`}
                busy={working === p.id ? 'Removing…' : null}
                onClick={() => void remove(p.id)}
              />
            </li>
          ))}
          {here ? (
            <li className="flex justify-end pt-sn-3">
              <ActionButton
                type="button"
                tone="neutral"
                quiet
                icon={Plus}
                label={W.addThis}
                busy={working === 'add' ? W.checking : null}
                onClick={() => void add()}
              />
            </li>
          ) : null}
        </ul>
      ) : null}

      <Sheet open={pending !== null} onClose={() => setPending(null)} labelledById={titleId}>
        {pending ? (
          <TwoStepConfirm
            titleId={titleId}
            lead={pending.kind === 'add' ? W.confirmAddLead : W.confirmRemoveLead}
            onVerify={codeThen}
          />
        ) : null}
      </Sheet>
    </div>
  );
}
