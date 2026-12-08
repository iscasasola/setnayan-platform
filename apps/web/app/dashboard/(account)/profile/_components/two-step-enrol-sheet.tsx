'use client';

/**
 * 🔐 TURN ON TWO-STEP SIGN-IN — one sheet, phone first (drawing P2, P2k, P3; plan § 3.4).
 *
 *   1. "Add Setnayan to your authenticator": Open authenticator app (the `otpauth://` link) · the key in groups of
 *      four with Copy · the QR for scanning from another device.
 *   2. "Enter the 6-digit code" — sends itself at the sixth digit. One line above the button: "Your other devices
 *      will sign out." (Supabase signs every other session out when a factor is verified.)
 *   3. "Save your backup codes" when the project has them on; when it does not (`off`), the step is skipped and the
 *      Setnayan reset is the way back in.
 *
 * Everything runs on the browser's own Supabase session (`auth.mfa.enroll` → `challengeAndVerify`); no server
 * action. Belongs to the ACCOUNT: the same sheet for a host, a supplier and an admin.
 */
import { useEffect, useId, useState } from 'react';
import { Check, Copy, ShieldCheck, Smartphone, TriangleAlert } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Sheet } from '@/app/_components/sheet';
import { CodeBoxes, CODE_LENGTH } from '@/app/_components/auth/code-boxes';
import { createClient } from '@/lib/supabase/client';
import { makeBackupCodes } from '@/lib/auth/recovery-codes';
import { twoStepFactorName } from '@/lib/auth/assurance-shape';
import { CODE_REFUSAL_WORDS, CODE_STEP_WORDS, TWO_STEP_WORDS, codeRefusal, type CodeRefusal } from '@/lib/auth/code-step-words';
import { CopyBlocked, TwoStepBackupCodes, copyText, type CopyState } from './two-step-backup-codes';

type Started = { factorId: string; secret: string; uri: string };

/** The key as the drawing shows it: groups of four. */
export function keyInFours(secret: string): string {
  return (secret.replace(/\s/g, '').match(/.{1,4}/g) ?? [secret]).join(' ');
}

export function TwoStepEnrolSheet({
  open,
  email,
  onClose,
  onTurnedOn,
}: {
  open: boolean;
  email: string | null;
  onClose: () => void;
  /** Called once two-step sign-in is on and the backup codes (if any) were seen. */
  onTurnedOn: () => void;
}) {
  const headingId = useId();
  const boxId = useId();
  const [started, setStarted] = useState<Started | null>(null);
  const [startFailed, setStartFailed] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [refusal, setRefusal] = useState<CodeRefusal | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<CopyState>('idle');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [verified, setVerified] = useState(false);
  const [tries, setTries] = useState(0);

  // Start an enrolment each time the sheet opens. A half-finished one from before (never verified) is removed first,
  // so its name never collides with the new one.
  useEffect(() => {
    if (!open || started || verified) return;
    let cancelled = false;
    void (async () => {
      setStartFailed(false);
      try {
        const supabase = createClient();
        const listed = await supabase.auth.mfa.listFactors();
        for (const f of listed.data?.all ?? []) {
          if (f.factor_type === 'totp' && f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id });
        }
        const { data, error } = await supabase.auth.mfa.enroll({
          factorType: 'totp',
          friendlyName: twoStepFactorName(email),
          issuer: 'Setnayan',
        });
        if (cancelled) return;
        if (error || !data || data.type !== 'totp') {
          setStartFailed(true);
          return;
        }
        setStarted({ factorId: data.id, secret: data.totp.secret, uri: data.totp.uri });
      } catch {
        if (!cancelled) setStartFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, started, verified, email, tries]);

  // The QR, drawn here from the same `otpauth://` address (dark modules on a light square, readable in dark mode).
  useEffect(() => {
    if (!started) return;
    let cancelled = false;
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(started.uri, { errorCorrectionLevel: 'M', margin: 2, width: 320 }))
      .then((url) => {
        if (!cancelled) setQr(url);
      })
      .catch(() => {
        if (!cancelled) setQr(null);
      });
    return () => {
      cancelled = true;
    };
  }, [started]);

  const reset = () => {
    setStarted(null);
    setQr(null);
    setCode('');
    setRefusal(null);
    setCodes(null);
    setVerified(false);
    setCopied('idle');
  };

  const close = () => {
    const wasOn = verified;
    reset();
    if (wasOn) onTurnedOn();
    else onClose();
  };

  const verify = async (digits: string) => {
    if (!started || busy || digits.length !== CODE_LENGTH) return;
    setBusy(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: started.factorId, code: digits });
      if (error) {
        setRefusal(codeRefusal(error));
        return;
      }
      setRefusal(null);
      setVerified(true);
      // The session is two-step now: make the backup codes. Off on the project → skip the step, said nowhere as
      // "none"; a failure is not hidden either — the row offers "New codes" again.
      const made = await makeBackupCodes(supabase, { replace: false });
      if (made.ok) setCodes(made.codes);
      else {
        reset();
        onTurnedOn();
      }
    } catch {
      setRefusal('failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={close} labelledById={headingId}>
      <div className="space-y-4 px-5 pb-5 pt-5" data-two-step-enrol="">
        {codes ? (
          <TwoStepBackupCodes
            codes={codes}
            headingId={headingId}
            onSaved={() => {
              reset();
              onTurnedOn();
            }}
          />
        ) : (
          <>
            <div className="pr-12">
              <h2 id={headingId} className="text-sn-2xl font-semibold text-ink">
                {TWO_STEP_WORDS.enrolTitle}
              </h2>
              <p className="text-sn-md text-ink/70">{TWO_STEP_WORDS.enrolLine}</p>
            </div>

            {startFailed ? (
              <p role="alert" className="text-sn-md text-[rgb(var(--color-danger))]" data-enrol-failed="">
                {TWO_STEP_WORDS.enrolFailed}
              </p>
            ) : null}

            {started ? (
              <>
                <ActionButton tone="neutral" icon={Smartphone} label={TWO_STEP_WORDS.openApp} href={started.uri} className="w-full" />
                <div className="flex items-center justify-between gap-3 rounded-md bg-ink/5 px-4 py-3">
                  <span className="min-w-0">
                    <span className="block text-sn-sm text-ink/70">{TWO_STEP_WORDS.keyLabel}</span>
                    <code data-selectable="" className="block select-all break-all font-mono text-sn-lg font-semibold tracking-wide text-ink" data-two-step-key="">
                      {keyInFours(started.secret)}
                    </code>
                  </span>
                  <ActionButton
                    tone="neutral"
                    icon={copied === 'copied' ? Check : Copy}
                    label={copied === 'copied' ? TWO_STEP_WORDS.copied : TWO_STEP_WORDS.copy}
                    onClick={() => void copyText(started.secret).then(setCopied)}
                  />
                </div>
                {copied === 'blocked' ? <CopyBlocked /> : null}
                <div className="flex items-center gap-3">
                  {qr ? (
                    // A data URL drawn in the browser; next/image has nothing to optimise.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={qr} alt="QR code for your authenticator app" className="h-24 w-24 shrink-0 rounded-md" />
                  ) : (
                    <span aria-hidden className="skeleton h-24 w-24 shrink-0 rounded-md" />
                  )}
                  <span className="text-sn-md text-ink/70">{TWO_STEP_WORDS.qrLine}</span>
                </div>
              </>
            ) : startFailed ? (
              <ActionButton tone="brand" main icon={ShieldCheck} label={CODE_STEP_WORDS.tryAgain} onClick={() => setTries((n) => n + 1)} className="w-full" />
            ) : (
              <span aria-hidden className="skeleton block h-40 w-full rounded-md" />
            )}

            {started ? (
              <>
                <div className="space-y-2">
                  <label htmlFor={boxId} className="block text-sn-md font-medium text-ink">
                    {TWO_STEP_WORDS.codeLabel}
                  </label>
                  <CodeBoxes
                    id={boxId}
                    label={TWO_STEP_WORDS.codeLabel}
                    value={code}
                    onChange={(d) => {
                      setCode(d);
                      if (refusal) setRefusal(null);
                    }}
                    onComplete={(d) => void verify(d)}
                    bad={refusal === 'wrong'}
                    disabled={busy}
                  />
                </div>
                {refusal ? (
                  <p role="alert" className="text-sn-md text-[rgb(var(--color-danger))]" data-code-refusal={refusal}>
                    {CODE_REFUSAL_WORDS[refusal]}
                  </p>
                ) : null}
                <p className="flex items-center gap-2 text-sn-md text-[rgb(var(--color-warn))]">
                  <TriangleAlert aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                  {TWO_STEP_WORDS.othersSignOut}
                </p>
                <ActionButton
                  tone="brand"
                  main
                  icon={ShieldCheck}
                  label={TWO_STEP_WORDS.turnOn}
                  busy={busy ? 'Checking…' : null}
                  waiting={code.length !== CODE_LENGTH}
                  onClick={() => void verify(code)}
                  className="w-full"
                />
              </>
            ) : null}
          </>
        )}
      </div>
    </Sheet>
  );
}
