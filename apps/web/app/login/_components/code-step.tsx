'use client';

/**
 * 🔐 THE SIGN-IN'S CODE STEP — "Enter your code", in the same sign-in card (drawing `auth_mfa_biometric_2026-12-08.html`
 * P4 · P4e · P5; plan § 3.5 and § 4). Shown after a first step (password, Google, Apple, an email link) to someone who
 * turned two-step sign-in on, on the /login/code page (the same sign-in card, `SignInCard` `secondStep`). Everyone else
 * never sees it.
 *
 * Runs on the browser Supabase client (no server action): `challengeAndVerify` makes the session `aal2`; a backup code
 * goes through `lib/auth/recovery-codes.ts` (REST) and the session it returns is set here. Then the person goes where
 * they were going (`next`, already `safeNext`-checked by the page).
 *
 * Honest (🛡 `app/login/the-code-step-is-honest.test.ts`): a wrong code, too many tries and a failed check each say their
 * own words (`lib/auth/two-step-words.ts`); the boxes keep the digits; nothing here ever reads as signed in until
 * Supabase said so. Five wrong codes in a row → "Too many tries", and Continue waits a minute.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronRight, KeyRound, LifeBuoy, RotateCw } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Sheet } from '@/app/_components/sheet';
import { afterLayerBack } from '@/lib/use-back-closes';
import { Field } from '@/app/_components/forms/field';
import { useToast } from '@/app/_components/toast/toast-provider';
import { CodeBoxes } from '@/app/_components/auth/code-boxes';
import { FormingMark } from '@/app/_components/auth/forming-mark';
import { createClient } from '@/lib/supabase/client';
import { readRecoveryCodes, redeemRecoveryCode } from '@/lib/auth/recovery-codes';
import { routes } from '@/lib/routes';
import type { SecondStep } from '@/lib/auth/assurance';
import {
  TWO_STEP_WORDS as W,
  WAIT_AFTER_TOO_MANY_MS,
  WRONG_TRIES_BEFORE_WAIT,
  codeTroubleOf,
  codeTroubleWords,
  type CodeTrouble,
} from '@/lib/auth/two-step-words';

type Props = SecondStep & {
  /** Where to go once the code is right. */
  next: string;
};

type BackupTrouble = 'wrong' | 'limit' | 'off' | 'failed';
const BACKUP_WORDS: Record<BackupTrouble, string> = {
  wrong: W.errors.wrongBackup,
  limit: W.errors.limit,
  off: W.errors.backupOff,
  failed: W.errors.failed,
};

export function CodeStep({ factorId, backupCodes, next }: Props) {
  const router = useRouter();
  const toast = useToast();
  const errId = useId();
  const lostTitleId = useId();
  const backupId = useId();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<CodeTrouble | null>(null);
  const [wrongInARow, setWrongInARow] = useState(0);
  const [waitUntil, setWaitUntil] = useState(0);
  const [lostOpen, setLostOpen] = useState(false);
  const [backup, setBackup] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupTrouble, setBackupTrouble] = useState<BackupTrouble | null>(null);
  const boxes = useRef<HTMLInputElement>(null);

  // The minute is over → Continue works again (the words stay until the next try).
  useEffect(() => {
    if (!waitUntil) return;
    const t = window.setTimeout(() => setWaitUntil(0), Math.max(0, waitUntil - Date.now()));
    return () => window.clearTimeout(t);
  }, [waitUntil]);

  const finish = () => {
    router.replace(next);
    // one-render: keep (auth) — it follows a session the browser's Supabase auth client just made stronger; no server action answered with a render.
    router.refresh();
  };

  const check = async (digits: string) => {
    if (busy || !factorId || digits.length !== 6) return;
    if (waitUntil > Date.now()) {
      setTrouble('limit');
      return;
    }
    setBusy(true);
    setTrouble(null);
    try {
      const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId, code: digits });
      if (!error) {
        finish();
        return;
      }
      const t = codeTroubleOf(error);
      if (t === 'wrong') {
        const n = wrongInARow + 1;
        setWrongInARow(n);
        if (n >= WRONG_TRIES_BEFORE_WAIT) {
          setWrongInARow(0);
          setWaitUntil(Date.now() + WAIT_AFTER_TOO_MANY_MS);
          setTrouble('limit');
        } else {
          setTrouble('wrong');
        }
      } else {
        if (t === 'limit') setWaitUntil(Date.now() + WAIT_AFTER_TOO_MANY_MS);
        setTrouble(t);
      }
      setBusy(false);
      boxes.current?.focus();
    } catch {
      setTrouble('failed');
      setBusy(false);
    }
  };

  const redeemBackup = async () => {
    if (backupBusy || !backup.trim()) return;
    setBackupBusy(true);
    setBackupTrouble(null);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.getSession();
      // A session that could not be read is our failure ("Couldn't check"), never a wrong code.
      const token = error ? null : data.session?.access_token;
      const r = token ? await redeemRecoveryCode(token, backup) : ({ state: 'failed' } as const);
      if (r.state !== 'ok') {
        setBackupTrouble(r.state);
        setBackupBusy(false);
        return;
      }
      const set = await supabase.auth.setSession({ access_token: r.accessToken, refresh_token: r.refreshToken });
      if (set.error) {
        setBackupTrouble('failed');
        setBackupBusy(false);
        return;
      }
      // "You have 9 backup codes left." — only when the count was read; a failed count says nothing rather than a guess.
      const left = await readRecoveryCodes(r.accessToken);
      if (left.state === 'some') toast.info(W.lost.codesLeft(left.remaining));
      // The sheet's own Back lands first, or it would undo the move on to `next`.
      setLostOpen(false);
      afterLayerBack(() => {
        finish();
      });
    } catch {
      setBackupTrouble('failed');
      setBackupBusy(false);
    }
  };

  const waiting = waitUntil > Date.now();

  return (
    <div data-code-step="">
      <div className="hr-si-head">
        <FormingMark />
        <h2 className="hr-ov-title">{W.step.title}</h2>
        <p className="text-center text-sn-base text-ink/70">{W.step.sub}</p>
      </div>

      {!factorId ? (
        // The factor list could not be read: say so, offer Try again — never "no code needed", never signed in.
        <div className="hr-si-form">
          <p role="alert" className="hr-si-banner hr-si-banner--error">
            {W.errors.readFailed}
          </p>
          <ActionButton tone="brand" main icon={RotateCw} label="Try again" className="w-full" onClick={() => window.location.assign(routes.loginCode(next))} />
        </div>
      ) : (
        <form
          className="hr-si-form"
          onSubmit={(e) => {
            e.preventDefault();
            void check(code);
          }}
        >
          {trouble ? (
            <p role="alert" id={errId} className="hr-si-banner hr-si-banner--error">
              {codeTroubleWords(trouble)}
            </p>
          ) : null}
          <CodeBoxes
            ref={boxes}
            value={code}
            onChange={(d) => {
              setCode(d);
              if (trouble === 'wrong') setTrouble(null);
            }}
            onFull={(d) => void check(d)}
            label={W.enrol.codeLabel}
            bad={trouble === 'wrong'}
            disabled={busy}
            autoFocus
            describedBy={trouble ? errId : undefined}
          />
          <ActionButton
            tone="brand"
            main
            type="submit"
            icon={ChevronRight}
            label={W.step.continue}
            className="w-full"
            waiting={code.length !== 6 || waiting}
            busy={busy ? W.step.checking : null}
          />
        </form>
      )}

      <div className="hr-si-row">
        {backupCodes ? (
          <button type="button" className="hr-si-link" onClick={() => setLostOpen(true)}>
            {W.step.useBackup}
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="hr-si-link" onClick={() => setLostOpen(true)}>
          {W.step.lostPhone}
        </button>
      </div>

      <Sheet open={lostOpen} onClose={() => setLostOpen(false)} labelledById={lostTitleId} overSignIn>
        <div className="space-y-4 px-5 pb-6 pt-5" data-lost-phone="">
          <div>
            <h2 id={lostTitleId} className="pr-12 text-sn-2xl font-bold text-ink">
              {W.lost.title}
            </h2>
            <p className="text-sn-base text-ink/70">{backupCodes ? W.lost.sub : W.lost.subNoCodes}</p>
          </div>
          {backupCodes ? (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void redeemBackup();
              }}
            >
              {backupTrouble ? (
                <p role="alert" className="text-sn-base text-danger-700">
                  {BACKUP_WORDS[backupTrouble]}
                </p>
              ) : null}
              <Field label={W.lost.backupLabel} htmlFor={backupId}>
                <input
                  // field-ok: a sign-in credential typed once (like the sign-in card's own email and password boxes), not a saved answer
                  id={backupId}
                  name="backup_code"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder={W.lost.backupPlaceholder}
                  value={backup}
                  onChange={(e) => setBackup(e.target.value)}
                  className="input-field"
                />
              </Field>
              <ActionButton
                tone="brand"
                main
                type="submit"
                icon={KeyRound}
                label={W.lost.signIn}
                className="w-full"
                waiting={!backup.trim()}
                busy={backupBusy ? W.step.checking : null}
              />
            </form>
          ) : null}
          {backupCodes ? <hr className="border-ink/10" /> : null}
          <p className="text-sn-base text-ink">
            <b>{W.lost.noCodeLead}</b> {W.lost.noCodeBody}
          </p>
          <ActionButton tone="neutral" icon={LifeBuoy} label={W.lost.message} href={routes.help.lostPhone()} className="w-full" />
        </div>
      </Sheet>
    </div>
  );
}
