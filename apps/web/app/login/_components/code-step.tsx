'use client';

/**
 * 🔐 THE CODE STEP — "Enter your code", in the sign-in card (drawing `auth_mfa_biometric_2026-12-08.html` P4, P4e,
 * P5; plan § 3.5 and § 4).
 *
 * Shown after a first step (password, Google, Apple, an email link, the phone and desktop apps) when the ACCOUNT has
 * two-step sign-in on and this session has not taken it yet. The same component draws it in place (the card over a
 * page: `SignInCard` swaps to it) and on `/login/code` (a first step that arrived by redirect).
 *
 * Everything runs on the browser's own Supabase session: the code goes straight to Supabase (`challengeAndVerify`),
 * which turns this session into a two-step one. No server action (the action budget is untouched).
 *
 * "Lost your phone?" and "Use a backup code" swap the card's content in place (the drawing's P5 as a pane, not a
 * Sheet): the sign-in overlay sits at z 200 and the shared Sheet portals to <body> at z 50, so a Sheet opened here was
 * drawn UNDER the card — pressable, invisible (walked 8 Dec). The same card, the same words, one "Back to the code".
 *
 * Honest states (Hard rule 4, `app/login/the-code-step-is-honest.test.ts`): a wrong code, too many tries, a read that
 * failed and a lost connection each say their own words (`lib/auth/code-step-words.ts`); none reads as success, and
 * success is only ever Supabase's answer, never the press.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, KeyRound, LifeBuoy, RotateCw } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { CodeBoxes, CODE_LENGTH } from '@/app/_components/auth/code-boxes';
import { FormingMark } from '@/app/_components/auth/forming-mark';
import { createClient } from '@/lib/supabase/client';
import { readBackupCodes, signInWithBackupCode } from '@/lib/auth/recovery-codes';
import {
  CODE_REFUSAL_WORDS,
  CODE_STEP_WORDS,
  WAIT_AFTER_TOO_MANY_MS,
  WRONG_TRIES_BEFORE_WAIT,
  backupRefusal,
  codeRefusal,
  lostPhoneHelpHref,
  type CodeRefusal,
} from '@/lib/auth/code-step-words';
import { secondStepFromFactors, type SecondStep } from '@/lib/auth/assurance-shape';

/**
 * The sign-in card's whole content while a code is owed: the heading, the code step, then the line to read before going
 * on ("You have 9 backup codes left."). `SignInCard` loads this with `next/dynamic`, so a page that never owes a code
 * never downloads any of it.
 */
export function CodeStepCard({ step, onGoOn }: { step: SecondStep; onGoOn: () => void }) {
  const [codeNote, setCodeNote] = useState<string | null>(null);
  return (
    <>
      <div className="hr-si-head">
        <FormingMark />
        <h2 className="hr-ov-title">{CODE_STEP_WORDS.title}</h2>
      </div>
      {codeNote ? (
        <div className="hr-si-form">
          <p role="status" className="hr-si-banner">
            {codeNote}
          </p>
          <ActionButton tone="brand" main icon={ChevronRight} label={CODE_STEP_WORDS.continue} onClick={onGoOn} className="w-full" />
        </div>
      ) : (
        <CodeStep
          step={step}
          onDone={(note) => {
            if (note) setCodeNote(note);
            else onGoOn();
          }}
        />
      )}
    </>
  );
}

export function CodeStep({
  step,
  onDone,
}: {
  step: SecondStep;
  /** Called once Supabase has accepted a code. `note` is a line to carry ("You have 9 backup codes left."). */
  onDone: (note: string | null) => void;
}) {
  const [factorId, setFactorId] = useState<string | null>(step.factorId);
  const [hasBackupCodes, setHasBackupCodes] = useState(step.hasBackupCodes);
  const [code, setCode] = useState('');
  const [refusal, setRefusal] = useState<CodeRefusal | null>(step.factorId ? null : 'unread');
  const [busy, setBusy] = useState(false);
  const [wrongs, setWrongs] = useState(0);
  const [waitUntil, setWaitUntil] = useState(0);
  const [lost, setLost] = useState(false);
  const [backup, setBackup] = useState('');
  const [backupRefused, setBackupRefused] = useState<CodeRefusal | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const boxId = useId();
  const lostHeading = useId();
  const backupId = useId();
  const done = useRef(false);

  // The wait after too many tries lifts by itself; the words stay until the next try.
  useEffect(() => {
    if (!waitUntil) return;
    const t = window.setTimeout(() => setWaitUntil(0), Math.max(0, waitUntil - Date.now()));
    return () => window.clearTimeout(t);
  }, [waitUntil]);

  /** Read the account's authenticator again — the server's read failed, or "Try again" was pressed. */
  const reread = async () => {
    setBusy(true);
    try {
      const { data, error } = await createClient().auth.mfa.listFactors();
      if (error || !data) {
        setRefusal(codeRefusal(error) === 'signed_out' ? 'signed_out' : 'unread');
        return;
      }
      const sorted = secondStepFromFactors(data.all);
      setHasBackupCodes(sorted.hasBackupCodes);
      const first = sorted.totp[0]?.id ?? null;
      if (!first) {
        // No authenticator on the account after all: there is no second step to take.
        finish(null);
        return;
      }
      setFactorId(first);
      setRefusal(null);
    } catch {
      setRefusal('unread');
    } finally {
      setBusy(false);
    }
  };

  const finish = (note: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(note);
  };

  const send = async (digits: string) => {
    if (!factorId || busy || digits.length !== CODE_LENGTH) return;
    if (waitUntil > Date.now()) {
      setRefusal('too_many');
      return;
    }
    setBusy(true);
    try {
      const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId, code: digits });
      if (!error) {
        setRefusal(null);
        finish(null);
        return;
      }
      const why = codeRefusal(error);
      if (why === 'wrong') {
        const n = wrongs + 1;
        setWrongs(n);
        if (n >= WRONG_TRIES_BEFORE_WAIT) {
          setWrongs(0);
          setWaitUntil(Date.now() + WAIT_AFTER_TOO_MANY_MS);
          setRefusal('too_many');
          return;
        }
      }
      if (why === 'too_many') setWaitUntil(Date.now() + WAIT_AFTER_TOO_MANY_MS);
      setRefusal(why);
    } catch {
      setRefusal('failed');
    } finally {
      setBusy(false);
    }
  };

  const sendBackup = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const supabase = createClient();
      const r = await signInWithBackupCode(supabase, backup);
      if (!r.ok) {
        setBackupRefused(backupRefusal(r.reason));
        return;
      }
      setBackupRefused(null);
      // "You have 9 backup codes left." — read after the code was spent; a failed read says nothing rather than a guess.
      const left = await readBackupCodes(supabase);
      finish(left.state === 'on' ? CODE_STEP_WORDS.backupsLeft(left.remaining) : null);
    } catch {
      setBackupRefused('failed');
    } finally {
      setBackupBusy(false);
    }
  };

  const unread = refusal === 'unread' || !factorId;
  const waiting = waitUntil > Date.now();

  if (lost) {
    return (
      <div data-code-step="" data-lost-phone="" className="hr-si-form" role="group" aria-labelledby={lostHeading}>
        <div className="text-center">
          <h2 id={lostHeading} className="text-sn-xl font-semibold text-ink">
            {CODE_STEP_WORDS.lostTitle}
          </h2>
          <p className="text-sn-base text-ink/70">{CODE_STEP_WORDS.lostLine}</p>
        </div>
        {hasBackupCodes ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void sendBackup();
            }}
          >
            <label htmlFor={backupId} className="block text-sn-md font-medium text-ink">
              {CODE_STEP_WORDS.backupLabel}
            </label>
            <input
              id={backupId}
              className="input-field font-mono"
              autoComplete="one-time-code"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              placeholder={CODE_STEP_WORDS.backupPlaceholder}
              value={backup}
              onChange={(e) => {
                setBackup(e.target.value);
                setBackupRefused(null);
              }}
            />
            {backupRefused ? (
              <p role="alert" className="text-sn-md text-[rgb(var(--color-danger))]" data-backup-refusal={backupRefused}>
                {CODE_REFUSAL_WORDS[backupRefused]}
              </p>
            ) : null}
            <ActionButton
              type="submit"
              tone="brand"
              main
              icon={KeyRound}
              label={CODE_STEP_WORDS.signIn}
              busy={backupBusy ? 'Checking…' : null}
              waiting={!backup.trim()}
              className="w-full"
            />
          </form>
        ) : null}
        {hasBackupCodes ? <hr className="border-ink/10" /> : null}
        <p className="text-sn-base text-ink/80">
          <b className="font-semibold text-ink">{CODE_STEP_WORDS.noBackupLead}</b> {CODE_STEP_WORDS.noBackupLine}
        </p>
        <ActionButton
          tone="neutral"
          icon={LifeBuoy}
          label={CODE_STEP_WORDS.messageSetnayan}
          href={lostPhoneHelpHref()}
          className="w-full"
        />
        <button type="button" className="hr-si-link inline-flex items-center gap-1 self-center" onClick={() => setLost(false)}>
          <ChevronLeft aria-hidden className="h-4 w-4" strokeWidth={2} />
          {CODE_STEP_WORDS.backToCode}
        </button>
      </div>
    );
  }

  return (
    <div data-code-step="" className="hr-si-form">
      <p className="text-center text-sn-base text-ink/70">{CODE_STEP_WORDS.sub}</p>

      {refusal ? (
        <p role="alert" className="hr-si-banner hr-si-banner--error" data-code-refusal={refusal}>
          {CODE_REFUSAL_WORDS[refusal]}
        </p>
      ) : null}

      {unread ? (
        <ActionButton
          tone="brand"
          main
          icon={RotateCw}
          label={CODE_STEP_WORDS.tryAgain}
          busy={busy ? 'Checking…' : null}
          onClick={reread}
          className="w-full"
        />
      ) : (
        <>
          <CodeBoxes
            id={boxId}
            label={CODE_STEP_WORDS.title}
            value={code}
            onChange={(d) => {
              setCode(d);
              if (refusal && refusal !== 'too_many') setRefusal(null);
            }}
            onComplete={(d) => void send(d)}
            bad={refusal === 'wrong'}
            disabled={busy}
            autoFocus
          />
          <ActionButton
            tone="brand"
            main
            icon={ChevronRight}
            label={CODE_STEP_WORDS.continue}
            busy={busy ? 'Checking…' : null}
            waiting={code.length !== CODE_LENGTH || waiting}
            onClick={() => void send(code)}
            className="w-full"
          />
        </>
      )}

      <div className="flex items-center justify-between gap-3" data-code-step-links="">
        {hasBackupCodes ? (
          <button type="button" className="hr-si-link" onClick={() => setLost(true)}>
            {CODE_STEP_WORDS.useBackup}
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="hr-si-link" onClick={() => setLost(true)}>
          {CODE_STEP_WORDS.lostPhone}
        </button>
      </div>
    </div>
  );
}
