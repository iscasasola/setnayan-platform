'use client';

/**
 * 🔐 THE SIGN-IN CODE STEP (two-step sign-in, plan #8879 § 3.5; drawing frames P4 · P4e · P5).
 *
 * After a password sign-in on an account with an authenticator, the sign-in card turns into "Enter your code" IN
 * PLACE (the in-place card), and a whole-page sign-in lands on `/login/code`, which draws this same step in the same
 * card. Six boxes, sent at the sixth digit; under them "Use a backup code" (only when this account has backup codes)
 * and "Lost your phone?" (P5).
 *
 * P5 IS A STEP OF THE CARD, NOT A SHEET: the sign-in card is its own overlay (`.home-reskin-ov`, z 200) and the house
 * `Sheet` always portals to <body> at z 50, so a sheet opened from here painted UNDER the card (found walking the lab,
 * 8 Dec). The drawing's content is kept; it takes the card's place, with "Back to the code" to return.
 *
 * 🔒 HONEST (`app/login/the-code-step-is-honest.test.ts`): a wrong code, too many tries and a failed check each say
 * their own words (`lib/auth/two-step-words.ts`); a factor list that could not be read says "Couldn't check your
 * sign-in" with Try again, never "you have no authenticator", and success is only ever the next screen.
 *
 * Runs on the browser Supabase client (`supabaseTwoStep`); `api` is the dev lab's stand-in.
 */
import { clearCodeStepMark, markCodeStepShown } from '@/lib/auth/code-step-trail';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ChevronLeft, KeyRound, LifeBuoy, RotateCw } from 'lucide-react';
import { CodeBoxes } from '@/app/_components/auth/code-boxes';
import { FormingMark } from '@/app/_components/auth/forming-mark';
import { ActionButton } from '@/components/action-button';
import { useToast } from '@/app/_components/toast/toast-provider';
import { supabaseTwoStep, type TwoStepApi } from '@/lib/auth/two-step-client';
import { codeWords, isSixDigits, TWO_STEP_WORDS as W, type CodeOutcome } from '@/lib/auth/two-step-words';
import { routes } from '@/lib/routes';
import dynamic from 'next/dynamic';
import { passkeysOn } from '@/lib/auth/passkey-flag';

/** Talk to Setnayan with the topic and the subject filled in (plan § 4.3: nothing new to build for the asking). */
export const LOST_PHONE_HELP_HREF = `${routes.help.index()}?topic=other&subject=${encodeURIComponent('Lost my phone: two-step sign-in')}#contact`;

/** 🫆 "Use Face ID instead" (P4): behind the passkey switch, fetched only when it is on (plan #8879 § 5.3). */
const PASSKEYS_ON = passkeysOn();
const UseFaceIdInstead = dynamic(() => import('./use-face-id-instead').then((m) => m.UseFaceIdInstead), { ssr: false });

type Load = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; factorIds: string[] };
type Backups = 'unknown' | 'some' | 'none';

export function CodeStep({
  onDone,
  api = supabaseTwoStep,
  unread = false,
  pageHeading = false,
  planWaits = false,
}: {
  /** The code (or a backup code) was accepted: the session is now `aal2`. The caller goes on. */
  onDone: () => void;
  api?: TwoStepApi;
  /** The server could not read this sign-in's level (`readAssurance` failed): start on "Couldn't check". */
  unread?: boolean;
  /** The step IS the page (/login, /login/code): its title is the page's one `<h1>`. In the pop-up it stays an `<h2>`. */
  pageHeading?: boolean;
  /** A plan came along with this sign-in: "Lost your phone?" says where it is. */
  planWaits?: boolean;
}) {
  const ids = useId();
  const Heading = pageHeading ? 'h1' : 'h2';
  const toast = useToast();
  const [load, setLoad] = useState<Load>(unread ? { state: 'failed' } : { state: 'loading' });
  const [backups, setBackups] = useState<Backups>('unknown');
  const [code, setCode] = useState('');
  const [outcome, setOutcome] = useState<Exclude<CodeOutcome, 'ok'> | null>(null);
  const [busy, setBusy] = useState(false);
  const [lostOpen, setLostOpen] = useState(false);
  // The caller's `onDone` may be a fresh function every render; the reads below must not re-run because of it.
  const done = useRef(onDone);
  done.current = () => {
    clearCodeStepMark();
    onDone();
  };

  const readFactors = useCallback(async () => {
    setLoad({ state: 'loading' });
    const [f, b] = await Promise.all([api.factors(), api.backupStatus()]);
    setBackups(b.kind === 'some' && b.remaining > 0 ? 'some' : b.kind === 'none' || b.kind === 'off' ? 'none' : 'unknown');
    if (!f.ok) {
      setLoad({ state: 'failed' });
      return;
    }
    // A list that WAS read and holds no authenticator: nothing is owed (the server's own check had failed, and this
    // one answered). Go on rather than hold a person at a code they could never type.
    if (f.totp.length === 0) {
      done.current();
      return;
    }
    // Every authenticator of the account: a code from the iPad works as well as one from the iPhone.
    setLoad({ state: 'ready', factorIds: f.totp.map((t) => t.id) });
  }, [api]);

  useEffect(() => {
    if (!unread) void readFactors();
  }, [readFactors, unread]);

  // 🔎 Leave a trail: if this step is ever left for /login before the code is accepted, /login reports it
  // (lib/auth/code-step-trail.ts; owner's iPhone test, 13 Dec 2026).
  useEffect(() => {
    markCodeStepShown(`${window.location.pathname}${window.location.search}`);
  }, []);

  const send = useCallback(
    async (digits: string) => {
      if (load.state !== 'ready' || busy || !isSixDigits(digits)) return;
      setBusy(true);
      setOutcome(null);
      const r = await api.verifyAny(load.factorIds, digits);
      setBusy(false);
      if (r === 'ok') done.current();
      else setOutcome(r);
    },
    [api, busy, load],
  );

  const errorId = `${ids}-code-error`;
  if (lostOpen)
    return (
      <LostPhoneStep
        onBack={() => setLostOpen(false)}
        planWaits={planWaits}
        withBackup={backups === 'some'}
        api={api}
        pageHeading={pageHeading}
        onSignedIn={async () => {
          const left = await api.backupStatus();
          if (left.kind === 'some') toast.info(`You have ${left.remaining} backup code${left.remaining === 1 ? '' : 's'} left.`);
          done.current();
        }}
      />
    );
  return (
    <div data-code-step={load.state === 'failed' ? 'unread' : outcome ?? 'ready'}>
      <div className="hr-si-head">
        <FormingMark />
        <Heading className="hr-ov-title" id={`${ids}-title`}>
          {W.codeTitle}
        </Heading>
      </div>
      <p className="hr-ov-sub text-center">{W.codeLead}</p>

      {load.state === 'failed' ? (
        <div className="hr-si-form">
          <p role="alert" className="hr-si-banner hr-si-banner--error" data-code-says="unread">
            {W.unread}
          </p>
          <button type="button" className="hr-si-submit" onClick={() => void readFactors()}>
            <RotateCw aria-hidden className="mr-2 inline h-4 w-4" strokeWidth={1.9} />
            Try again
          </button>
        </div>
      ) : (
        <form
          className="hr-si-form"
          onSubmit={(e) => {
            e.preventDefault();
            void send(code);
          }}
        >
          {outcome ? (
            <p role="alert" id={errorId} className="hr-si-banner hr-si-banner--error" data-code-says={outcome}>
              {codeWords(outcome)}
            </p>
          ) : null}
          <CodeBoxes
            id={`${ids}-code`}
            label={W.codeTitle}
            value={code}
            onChange={(v) => {
              setCode(v);
              if (outcome) setOutcome(null);
            }}
            onComplete={(v) => void send(v)}
            invalid={outcome === 'wrong'}
            disabled={load.state !== 'ready' || busy}
            autoFocus
            describedBy={outcome ? errorId : undefined}
          />
          <button
            type="submit"
            className="hr-si-submit mt-sn-4"
            disabled={load.state !== 'ready' || busy || !isSixDigits(code)}
            aria-busy={busy || undefined}
          >
            {busy ? W.checking : W.continue}
          </button>
        </form>
      )}

      {/* A Face ID sign-in counts as the second step (owner Q4): its success is this step's success. */}
      {PASSKEYS_ON ? <UseFaceIdInstead onDone={() => done.current()} /> : null}

      <div className="hr-si-foot flex flex-wrap justify-center gap-x-sn-4 gap-y-sn-2">
        {backups === 'some' ? (
          <button type="button" className="hr-si-link" onClick={() => setLostOpen(true)} data-code-door="backup">
            {W.useBackup}
          </button>
        ) : null}
        <button type="button" className="hr-si-link" onClick={() => setLostOpen(true)} data-code-door="lost">
          {W.lostPhone}
        </button>
      </div>
    </div>
  );
}

/** P5 · Lost your phone? A backup code (when the account has them), or ask Setnayan. Drawn in the card's place. */
function LostPhoneStep({
  onBack,
  withBackup,
  api,
  onSignedIn,
  pageHeading,
  planWaits,
}: {
  onBack: () => void;
  planWaits: boolean;
  withBackup: boolean;
  api: TwoStepApi;
  onSignedIn: () => void | Promise<void>;
  pageHeading: boolean;
}) {
  const ids = useId();
  const Heading = pageHeading ? 'h1' : 'h2';
  const [value, setValue] = useState('');
  const [said, setSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!value.trim() || busy) return;
    setBusy(true);
    setSaid(null);
    const r = await api.signInWithBackup(value.trim());
    setBusy(false);
    if (r === 'ok') {
      setValue('');
      await onSignedIn();
      return;
    }
    setSaid(r === 'wrong' ? W.backupWrong : r === 'locked' ? W.backupLocked : r === 'off' ? W.backupOff : W.failed);
  }

  return (
    <div data-lost-phone="">
      <div className="hr-si-head">
        <FormingMark />
        <Heading className="hr-ov-title" id={`${ids}-t`}>
          {W.lostPhone}
        </Heading>
      </div>
      <p className="hr-ov-sub text-center">{withBackup ? W.lostLead : W.lostLeadAskOnly}</p>
      {planWaits ? <p className="hr-si-hint text-center">{W.planWaits}</p> : null}

      {withBackup ? (
        <form
          className="hr-si-form"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          {said ? (
            <p role="alert" id={`${ids}-said`} className="hr-si-banner hr-si-banner--error">
              {said}
            </p>
          ) : null}
          <div className="hr-si-field">
            <label htmlFor={`${ids}-backup`} className="hr-si-label">
              {W.backupLabel}
            </label>
            <input
              // field-ok: the sign-in card's own box (hr-si-input, like its email box), not a form row
              id={`${ids}-backup`}
              name="backup_code"
              type="text"
              autoComplete="one-time-code"
              inputMode="text"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              placeholder="xxxx-xxxx"
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                if (said) setSaid(null);
              }}
              aria-invalid={said ? true : undefined}
              aria-describedby={said ? `${ids}-said` : undefined}
              className="hr-si-input font-mono"
            />
          </div>
          <button type="submit" className="hr-si-submit mt-sn-4" disabled={!value.trim() || busy} aria-busy={busy || undefined}>
            <KeyRound aria-hidden className="mr-2 inline h-4 w-4" strokeWidth={1.9} />
            {busy ? W.checking : W.backupSignIn}
          </button>
        </form>
      ) : null}

      <div className="mt-sn-4 space-y-sn-3">
        <p className="text-center text-sn-md text-ink/80">
          {withBackup ? <b className="font-semibold text-ink">{W.noBackupLead} </b> : null}
          {W.askUs}
        </p>
        <ActionButton href={LOST_PHONE_HELP_HREF} tone="neutral" icon={LifeBuoy} label={W.messageUs} className="w-full" />
      </div>

      <div className="hr-si-foot flex justify-center">
        <button type="button" className="hr-si-link inline-flex items-center gap-sn-1" onClick={onBack} data-code-door="back">
          <ChevronLeft aria-hidden className="h-4 w-4" strokeWidth={1.9} />
          {W.backToCode}
        </button>
      </div>
    </div>
  );
}
