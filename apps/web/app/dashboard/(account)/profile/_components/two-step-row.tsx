'use client';

/**
 * 🔐 PROFILE › SIGN-IN & SECURITY › TWO-STEP SIGN-IN (drawing `auth_mfa_biometric_2026-12-08.html` P1 · P2 · P2k · P3 ·
 * P1b; plan `build-sessions/auth-mfa-biometric-2026-12-08/PLAN.md` § 3.4 and § 3.6). Open to every account that signs in.
 *
 *   Off → "Turn on" → the enrol sheet (P2): Open authenticator app · the key in fours · the QR · the six code boxes
 *   ("Your other devices will sign out.") → the code makes it real → Save your backup codes (P3, only when Supabase
 *   made some: the project setting is checked first, `lib/auth/recovery-codes.ts`) → toast "Two-step sign-in is on."
 *   On → the authenticator (Remove) and the backup codes left (New codes). Both ask for a code first: Supabase needs
 *   an `aal2` session to remove a factor or make new codes.
 *
 * Everything runs on the browser Supabase client — no server action (the action budget is untouched). The page reads
 * the state on the server (`readAssurance`, `readBackupCodes`) and passes it in; after a change `router.refresh()`
 * reads it again. A read that failed says so (`readFailed`), never "Off".
 */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy, KeyRound, RefreshCw, Share, ShieldCheck, ShieldOff, Smartphone, TriangleAlert } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Sheet } from '@/app/_components/sheet';
import { afterLayerBack } from '@/lib/use-back-closes';
import { saveFileToDevice } from '@/lib/save-to-device';
import { useToast } from '@/app/_components/toast/toast-provider';
import { CodeBoxes } from '@/app/_components/auth/code-boxes';
import { createClient } from '@/lib/supabase/client';
import { makeRecoveryCodes, remakeRecoveryCodes } from '@/lib/auth/recovery-codes';
import {
  TWO_STEP_WORDS as W,
  backupCodeShown,
  codeTroubleOf,
  codeTroubleWords,
  keyInFours,
  type CodeTrouble,
} from '@/lib/auth/two-step-words';

export type TwoStepRowProps =
  | { state: 'failed' }
  | { state: 'off'; email: string; openOnLoad: boolean }
  | {
      state: 'on';
      email: string;
      /** "8 Dec" — when the first authenticator was added. */
      since: string;
      factors: { id: string; name: string; added: string }[];
      /** Backup codes left, when the person has some. */
      backup: { remaining: number; total: number } | null;
    };

type Enrolment = { factorId: string; qr: string; secret: string; uri: string };
type Stage =
  | { kind: 'closed' }
  | { kind: 'enrol' }
  | { kind: 'confirm'; what: 'remove' | 'codes'; factorId: string }
  | { kind: 'codes'; codes: string[]; doneWords: string };

/** A phone (a coarse pointer): the app link leads; on a computer the QR leads and the link is not drawn. */
function usePhone(): boolean {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia?.('(pointer: coarse)');
    setPhone(Boolean(mq?.matches));
  }, []);
  return phone;
}

export function TwoStepRow(props: TwoStepRowProps) {
  const router = useRouter();
  const toast = useToast();
  const [stage, setStage] = useState<Stage>({ kind: 'closed' });
  // `?two_step=on` opens the set-up sheet once, on the load it came with — not again when a Remove turns the row off.
  const openOnLoad = props.state === 'off' && props.openOnLoad;
  const openedOnLoad = useRef(false);
  useEffect(() => {
    if (!openOnLoad || openedOnLoad.current) return;
    openedOnLoad.current = true;
    setStage({ kind: 'enrol' });
  }, [openOnLoad]);

  const close = useCallback(() => setStage({ kind: 'closed' }), []);
  // Done: the row reads the server again (On · since …, the codes left), and the toast says so. The read waits for the
  // closing sheet's Back (`useBackCloses` steps back through its own entry): a refresh started first is undone by that
  // Back's restore, and the row would still say Off.
  const done = useCallback(
    (words: string) => {
      setStage({ kind: 'closed' });
      toast.success(words);
      // one-render: keep (auth) — it follows a change made by the browser's Supabase auth client (a factor, its codes); no server action answered with a render.
      afterLayerBack(() => router.refresh());
    },
    [router, toast],
  );

  if (props.state === 'failed') {
    return (
      <div className="sn-frame" data-two-step="failed">
        <p className="text-sm font-medium text-ink">{W.row.title}</p>
        <p role="alert" className="text-sm text-danger-700">
          {W.row.readFailed}
        </p>
      </div>
    );
  }

  return (
    <>
      {props.state === 'off' ? (
        <div className="sn-frame flex items-center gap-3" data-two-step="off">
          <RowIcon />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-ink">{W.row.title}</p>
            <p className="text-xs text-ink/60">{W.row.off}</p>
          </div>
          <ActionButton tone="brand" main icon={ShieldCheck} label={W.row.turnOn} onClick={() => setStage({ kind: 'enrol' })} />
        </div>
      ) : (
        <div className="sn-frame" data-two-step="on">
          <div className="flex items-center gap-3">
            <RowIcon on />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink">{W.row.title}</p>
              <p className="text-xs text-ink/60">
                <span className="font-semibold text-success-700">{W.row.on}</span> · since {props.since}
              </p>
            </div>
          </div>
          <div className="mt-3 divide-y divide-ink/10 border-t border-ink/10">
            {props.factors.map((f) => (
              <div key={f.id} className="flex items-center gap-3 py-2.5">
                <Smartphone aria-hidden className="h-5 w-5 shrink-0 text-ink/70" strokeWidth={1.75} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink">{W.row.authenticator}</p>
                  <p className="break-words text-xs text-ink/60">
                    {f.name} · added {f.added}
                  </p>
                </div>
                <ActionButton
                  tone="danger"
                  quiet
                  icon={ShieldOff}
                  label={W.row.remove}
                  name={`${W.row.remove} ${W.row.authenticator}`}
                  onClick={() => setStage({ kind: 'confirm', what: 'remove', factorId: f.id })}
                />
              </div>
            ))}
            {props.backup && props.factors[0] ? (
              <div className="flex items-center gap-3 py-2.5">
                <KeyRound aria-hidden className="h-5 w-5 shrink-0 text-ink/70" strokeWidth={1.75} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink">{W.row.backupCodes}</p>
                  <p className="text-xs text-ink/60">
                    {W.row.codesLeft(props.backup.remaining, props.backup.total)}
                  </p>
                </div>
                <ActionButton
                  tone="neutral"
                  quiet
                  icon={RefreshCw}
                  label={W.row.newCodes}
                  onClick={() => setStage({ kind: 'confirm', what: 'codes', factorId: props.factors[0]!.id })}
                />
              </div>
            ) : null}
          </div>
        </div>
      )}

      {stage.kind === 'enrol' && props.state === 'off' ? (
        <EnrolSheet email={props.email} onClose={close} onCodes={(codes) => setStage({ kind: 'codes', codes, doneWords: W.enrol.done })} onDone={() => done(W.enrol.done)} />
      ) : null}
      {stage.kind === 'confirm' ? (
        <ConfirmSheet
          what={stage.what}
          factorId={stage.factorId}
          onClose={close}
          onRemoved={() => done(W.confirm.removed)}
          onCodes={(codes) => setStage({ kind: 'codes', codes, doneWords: W.codes.made })}
        />
      ) : null}
      {stage.kind === 'codes' ? <CodesSheet codes={stage.codes} onDone={() => done(stage.doneWords)} /> : null}
    </>
  );
}

function RowIcon({ on = false }: { on?: boolean }) {
  return (
    <span
      aria-hidden
      // no-card-ok: the row's icon chip, not a frame
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-surface-soft ${on ? 'text-success-700' : 'text-terracotta'}`}
    >
      <ShieldCheck className="h-5 w-5" strokeWidth={1.75} />
    </span>
  );
}

/** The access token of the session the browser holds right now (after a code: the `aal2` one). */
async function accessToken(): Promise<string | null> {
  const { data, error } = await createClient().auth.getSession();
  // A session that could not be read is no token — the callers say they could not check, never "no codes".
  if (error) return null;
  return data.session?.access_token ?? null;
}

/* ── P2 · P2k — ADD SETNAYAN TO YOUR AUTHENTICATOR ─────────────────────────────────────────────────────────────── */
function EnrolSheet({
  email,
  onClose,
  onCodes,
  onDone,
}: {
  email: string;
  onClose: () => void;
  onCodes: (codes: string[]) => void;
  onDone: () => void;
}) {
  const titleId = useId();
  const errId = useId();
  const toast = useToast();
  const phone = usePhone();
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [startFailed, setStartFailed] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<CodeTrouble | null>(null);
  const [typing, setTyping] = useState(false);
  const started = useRef(false);

  const start = useCallback(async () => {
    setStartFailed(false);
    try {
      const supabase = createClient();
      // A sheet closed before its code leaves an unverified factor behind; Supabase refuses a second one by the same
      // name, so those are cleared first (never a verified one).
      const listed = await supabase.auth.mfa.listFactors();
      for (const f of listed.data?.all ?? []) {
        if (f.factor_type === 'totp' && f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: `Setnayan · ${email}`,
        issuer: 'Setnayan',
      });
      if (error || !data || data.type !== 'totp') {
        setStartFailed(true);
        return;
      }
      setEnrolment({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri });
    } catch {
      setStartFailed(true);
    }
  }, [email]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void start();
  }, [start]);

  const turnOn = async (digits: string) => {
    if (!enrolment || busy || digits.length !== 6) return;
    setBusy(true);
    setTrouble(null);
    try {
      const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId: enrolment.factorId, code: digits });
      if (error) {
        setTrouble(codeTroubleOf(error));
        setBusy(false);
        return;
      }
      // It is on. Backup codes next — only if Supabase makes them (the project setting decides; off → no screen).
      const token = await accessToken();
      const made = token ? await makeRecoveryCodes(token) : ({ state: 'failed' } as const);
      if (made.state === 'made') onCodes(made.codes);
      else onDone();
    } catch {
      setTrouble('failed');
      setBusy(false);
    }
  };

  // P2k: on a phone, with the keyboard up for the code, the sheet slims to the code alone.
  const slim = phone && typing;
  const keyBox = enrolment ? (
    <div className="flex items-center gap-3 rounded-md bg-surface-soft px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-ink/60">{W.enrol.keyLabel}</p>
        <code className="break-all font-mono text-sn-lg font-semibold tracking-wide text-ink">{keyInFours(enrolment.secret)}</code>
      </div>
      <ActionButton
        tone="neutral"
        icon={Copy}
        label={W.enrol.copy}
        onClick={() => {
          void navigator.clipboard?.writeText(enrolment.secret).then(
            () => toast.success(W.enrol.keyCopied),
            () => toast.error(W.errors.failed),
          );
        }}
      />
    </div>
  ) : null;
  const qrRow = enrolment ? (
    <div className="flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- Supabase hands the QR over as an SVG data URL */}
      <img src={enrolment.qr} alt="QR code to add Setnayan to your authenticator" width={96} height={96} className="h-24 w-24 shrink-0 bg-cream" />
      <p className="text-sm text-ink/70">{W.enrol.qr}</p>
    </div>
  ) : null;

  return (
    <Sheet open onClose={onClose} labelledById={titleId}>
      <div className="space-y-4 px-5 pb-6 pt-5" data-two-step-enrol="" data-slim={slim ? '' : undefined}>
        <div>
          <h2 id={titleId} className="pr-12 text-sn-2xl font-bold text-ink">
            {slim ? W.enrol.codeLabel : W.enrol.title}
          </h2>
          <p className="text-sm text-ink/70">{slim ? W.enrol.codeSub : W.enrol.sub}</p>
        </div>

        {startFailed ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-danger-700">
              {W.enrol.startFailed}
            </p>
            <ActionButton tone="neutral" icon={ShieldCheck} label="Try again" onClick={() => void start()} />
          </div>
        ) : !enrolment ? (
          <p role="status" className="text-sm text-ink/70">
            {W.enrol.starting}
          </p>
        ) : (
          <>
            {slim ? null : phone ? (
              <>
                <ActionButton
                  tone="neutral"
                  icon={Smartphone}
                  label={W.enrol.openApp}
                  className="w-full"
                  onClick={() => window.location.assign(enrolment.uri)}
                />
                {keyBox}
                {qrRow}
              </>
            ) : (
              <>
                {qrRow}
                {keyBox}
              </>
            )}
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void turnOn(code);
              }}
            >
              {slim ? null : <p className="text-sm font-semibold text-ink">{W.enrol.codeLabel}</p>}
              {trouble ? (
                <p role="alert" id={errId} className="text-sm text-danger-700">
                  {codeTroubleWords(trouble)}
                </p>
              ) : null}
              <div onFocus={() => setTyping(true)} onBlur={() => setTyping(false)}>
                <CodeBoxes
                  value={code}
                  onChange={(d) => {
                    setCode(d);
                    if (trouble === 'wrong') setTrouble(null);
                  }}
                  onFull={(d) => void turnOn(d)}
                  label={W.enrol.codeLabel}
                  bad={trouble === 'wrong'}
                  disabled={busy}
                  describedBy={trouble ? errId : undefined}
                />
              </div>
              <p className="flex items-center gap-2 text-sm text-warn-800">
                <TriangleAlert aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                {W.enrol.othersSignOut}
              </p>
              <ActionButton
                tone="brand"
                main
                type="submit"
                icon={ShieldCheck}
                label={W.enrol.turnOn}
                className="w-full"
                waiting={code.length !== 6}
                busy={busy ? W.enrol.turningOn : null}
              />
            </form>
          </>
        )}
      </div>
    </Sheet>
  );
}

/* ── REMOVE · NEW CODES — a code first (Supabase needs `aal2` for both) ────────────────────────────────────────── */
function ConfirmSheet({
  what,
  factorId,
  onClose,
  onRemoved,
  onCodes,
}: {
  what: 'remove' | 'codes';
  factorId: string;
  onClose: () => void;
  onRemoved: () => void;
  onCodes: (codes: string[]) => void;
}) {
  const titleId = useId();
  const errId = useId();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<CodeTrouble | null>(null);
  const remove = what === 'remove';

  const go = async (digits: string) => {
    if (busy || digits.length !== 6) return;
    setBusy(true);
    setTrouble(null);
    try {
      const supabase = createClient();
      const verified = await supabase.auth.mfa.challengeAndVerify({ factorId, code: digits });
      if (verified.error) {
        setTrouble(codeTroubleOf(verified.error));
        setBusy(false);
        return;
      }
      if (remove) {
        const { error } = await supabase.auth.mfa.unenroll({ factorId });
        if (error) {
          setTrouble('failed');
          setBusy(false);
          return;
        }
        // The session drops back to one step (Supabase lowers it on the next token): take that token now.
        await supabase.auth.refreshSession();
        onRemoved();
        return;
      }
      const token = await accessToken();
      const made = token ? await remakeRecoveryCodes(token) : ({ state: 'failed' } as const);
      if (made.state !== 'made') {
        setTrouble('failed');
        setBusy(false);
        return;
      }
      onCodes(made.codes);
    } catch {
      setTrouble('failed');
      setBusy(false);
    }
  };

  return (
    <Sheet open onClose={onClose} labelledById={titleId}>
      <form
        className="space-y-4 px-5 pb-6 pt-5"
        data-two-step-confirm={what}
        onSubmit={(e) => {
          e.preventDefault();
          void go(code);
        }}
      >
        <div>
          <h2 id={titleId} className="pr-12 text-sn-2xl font-bold text-ink">
            {remove ? W.confirm.removeTitle : W.confirm.newCodesTitle}
          </h2>
          <p className="text-sm text-ink/70">{remove ? W.confirm.removeSub : W.confirm.newCodesSub}</p>
        </div>
        {trouble ? (
          <p role="alert" id={errId} className="text-sm text-danger-700">
            {codeTroubleWords(trouble)}
          </p>
        ) : null}
        <CodeBoxes
          value={code}
          onChange={(d) => {
            setCode(d);
            if (trouble === 'wrong') setTrouble(null);
          }}
          onFull={(d) => void go(d)}
          label={W.enrol.codeLabel}
          bad={trouble === 'wrong'}
          disabled={busy}
          autoFocus
          describedBy={trouble ? errId : undefined}
        />
        <ActionButton
          tone={remove ? 'danger' : 'brand'}
          main
          type="submit"
          icon={remove ? ShieldCheck : KeyRound}
          label={remove ? W.confirm.remove : W.confirm.newCodes}
          className="w-full"
          waiting={code.length !== 6}
          busy={busy ? (remove ? W.confirm.removing : W.confirm.making) : null}
        />
      </form>
    </Sheet>
  );
}

/* ── P3 · SAVE YOUR BACKUP CODES — shown once ──────────────────────────────────────────────────────────────────── */
function CodesSheet({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const titleId = useId();
  const toast = useToast();
  const shown = codes.map(backupCodeShown);
  const text = shown.join('\n');
  return (
    // Closing it any way is the same as "I saved them": the codes are on, and they are never shown again.
    <Sheet open onClose={onDone} labelledById={titleId}>
      <div className="space-y-4 px-5 pb-6 pt-5" data-two-step-codes="">
        <div>
          <h2 id={titleId} className="pr-12 text-sn-2xl font-bold text-ink">
            {W.codes.title}
          </h2>
          <p className="text-sm text-ink/70">{W.codes.sub}</p>
        </div>
        <ul className="grid grid-cols-2 gap-2">
          {shown.map((c) => (
            <li key={c} className="rounded-md bg-surface-soft px-2 py-2.5 text-center">
              <code className="whitespace-nowrap font-mono text-sn-sm font-semibold text-ink">{c}</code>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-2">
          <ActionButton
            tone="neutral"
            icon={Copy}
            label={W.codes.copy}
            className="w-full"
            onClick={() => {
              void navigator.clipboard?.writeText(text).then(
                () => toast.success(W.codes.copied),
                () => toast.error(W.errors.failed),
              );
            }}
          />
          <ActionButton
            tone="neutral"
            icon={Share}
            label={W.codes.download}
            className="w-full"
            onClick={() => {
              // The phone's share sheet (Save to Files) on a touch device, a plain download on a computer.
              const file = new File([`Setnayan backup codes\n\n${text}\n`], 'setnayan-backup-codes.txt', { type: 'text/plain' });
              void saveFileToDevice(file).then((r) => {
                if (r === 'failed') toast.error(W.errors.failed);
                else if (r === 'expired') toast.info(W.codes.tapAgain);
              });
            }}
          />
        </div>
        <ActionButton tone="brand" main icon={Check} label={W.codes.saved} className="w-full" onClick={onDone} />
      </div>
    </Sheet>
  );
}
