'use client';

/**
 * 🔐 TWO-STEP SIGN-IN — the row on Profile › Sign-in & security (drawing P1 off, P1b on; plan § 3.4, § 3.6).
 *
 * It belongs to the ACCOUNT, not the role (owner 8 Dec 2026: "users have the same email address as suppliers and
 * admin"): this one row, on the one security pane every signed-in account sees, covers the person as a host, a
 * supplier and a Setnayan admin at once. PR 1 enforces nothing — it is offered to everyone, required of no one yet.
 *
 *   Off → "Turn on" (the pane's one main button) opens the enrol sheet.
 *   On  → the authenticator (Remove) and the backup codes ("9 of 10 left", New codes). Both ask for a code first:
 *         Supabase needs a two-step session to remove a factor or make new codes.
 *
 * The state comes from the ONE reader (`lib/auth/assurance.ts`) through the page. A read that failed says so and
 * offers nothing to press — never "Off" (Hard rule 4).
 */
import { useEffect, useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, RotateCw, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Sheet } from '@/app/_components/sheet';
import { useToast } from '@/app/_components/toast/toast-provider';
import { CodeBoxes, CODE_LENGTH } from '@/app/_components/auth/code-boxes';
import { Sk } from '@/components/skeletons';
import { createClient } from '@/lib/supabase/client';
import { makeBackupCodes, readBackupCodes, type BackupCodeStatus } from '@/lib/auth/recovery-codes';
import type { TwoStepFactor } from '@/lib/auth/assurance-shape';
import { CODE_REFUSAL_WORDS, TWO_STEP_WORDS, codeRefusal, type CodeRefusal } from '@/lib/auth/code-step-words';
import { dayMonth } from '@/lib/format-date';
import { TwoStepEnrolSheet } from './two-step-enrol-sheet';
import { TwoStepBackupCodes } from './two-step-backup-codes';

/** A `timestamptz` as the day it was in Manila ("8 Dec") — the same on the server and in the browser. */
function addedOn(iso: string): string | null {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return dayMonth(new Date(t + 8 * 3_600_000).toISOString().slice(0, 10));
}

type Confirming = 'remove' | 'codes' | null;

/** How long to wait for the sheet's own Back before reading the page anyway (a sheet that pushed no entry). */
const SHEET_BACK_WAIT_MS = 600;

/**
 * Read the page again once the sheet that made the change has stepped back through its history entry
 * (`useBackCloses`). Next restores the page as it was on that entry when the Back lands, so a refresh sent before it
 * is drawn over by the old page — walked 8 Dec: the row stayed "Off" after turning two-step on.
 */
function afterTheSheetsBack(run: () => void) {
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    window.removeEventListener('popstate', go);
    window.setTimeout(run, 0);
  };
  window.addEventListener('popstate', go);
  window.setTimeout(go, SHEET_BACK_WAIT_MS);
}

export function TwoStepRow({
  read,
  factors,
  hasBackupCodes,
  email,
}: {
  read: boolean;
  factors: TwoStepFactor[];
  hasBackupCodes: boolean;
  email: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [enrolling, setEnrolling] = useState(false);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [backup, setBackup] = useState<BackupCodeStatus | null>(null);
  const on = factors.length > 0;
  const first = factors[0] ?? null;

  useEffect(() => {
    if (!on) return;
    let cancelled = false;
    void readBackupCodes(createClient()).then((s) => {
      if (!cancelled) setBackup(s);
    });
    return () => {
      cancelled = true;
    };
  }, [on, hasBackupCodes]);

  if (!read) {
    return (
      <div className="sn-frame flex items-center gap-3" id="two-step" data-two-step="unread">
        <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-mulberry/10 text-sn-accent">
          <ShieldCheck className="h-5 w-5" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sn-base font-medium text-ink">{TWO_STEP_WORDS.rowTitle}</p>
          <p role="alert" className="text-sn-sm text-[rgb(var(--color-danger))]">
            {TWO_STEP_WORDS.rowUnread}
          </p>
        </div>
        <ActionButton
          tone="neutral"
          icon={RotateCw}
          label="Reload"
          // one-render: keep (retry) — the factor read failed; Reload asks for the page once more.
          onClick={() => router.refresh()}
        />
      </div>
    );
  }

  const since = first ? addedOn(first.addedAt) : null;
  const backupLine =
    backup === null ? null : backup.state === 'on'
      ? TWO_STEP_WORDS.backupLeft(backup.remaining, backup.total)
      : backup.state === 'none'
        ? TWO_STEP_WORDS.backupNone
        : TWO_STEP_WORDS.backupUnread;

  return (
    <div className="sn-frame space-y-3" id="two-step" data-two-step={on ? 'on' : 'off'}>
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-md ${on ? 'bg-[rgb(var(--color-ok)/0.12)] text-[rgb(var(--color-ok))]' : 'bg-mulberry/10 text-sn-accent'}`}
        >
          <ShieldCheck className="h-5 w-5" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sn-base font-medium text-ink">{TWO_STEP_WORDS.rowTitle}</p>
          <p className="text-sn-sm text-ink/70">
            {on ? (
              <>
                <em className="font-semibold not-italic text-[rgb(var(--color-ok))]">On</em>
                {since ? ` · since ${since}` : null}
              </>
            ) : (
              TWO_STEP_WORDS.rowOff
            )}
          </p>
        </div>
        {on ? null : (
          <ActionButton tone="brand" main icon={ShieldCheck} label={TWO_STEP_WORDS.turnOn} onClick={() => setEnrolling(true)} aria-haspopup="dialog" />
        )}
      </div>

      {on ? (
        <div className="divide-y divide-ink/10 border-t border-ink/10" data-two-step-rows="">
          <div className="flex items-center gap-3 pt-3 pb-3">
            <Smartphone aria-hidden className="h-5 w-5 shrink-0 text-ink/60" strokeWidth={1.75} />
            <div className="min-w-0 flex-1">
              <p className="text-sn-base font-medium text-ink">{TWO_STEP_WORDS.authenticator}</p>
              <p className="break-words text-sn-sm text-ink/70">
                {[first?.name, since ? `added ${since}` : null].filter(Boolean).join(' · ')}
              </p>
            </div>
            <ActionButton tone="neutral" icon={Trash2} label={TWO_STEP_WORDS.remove} onClick={() => setConfirming('remove')} aria-haspopup="dialog" />
          </div>
          <div className="flex items-center gap-3 pt-3">
            <KeyRound aria-hidden className="h-5 w-5 shrink-0 text-ink/60" strokeWidth={1.75} />
            <div className="min-w-0 flex-1">
              <p className="text-sn-base font-medium text-ink">{TWO_STEP_WORDS.backupRow}</p>
              {backupLine === null ? (
                <Sk className="mt-1 h-3 w-24" />
              ) : (
                <p className="text-sn-sm text-ink/70" data-backup-left={backup?.state}>
                  {backupLine}
                </p>
              )}
            </div>
            <ActionButton tone="neutral" icon={RotateCw} label={TWO_STEP_WORDS.newCodes} onClick={() => setConfirming('codes')} aria-haspopup="dialog" />
          </div>
        </div>
      ) : null}

      <TwoStepEnrolSheet
        open={enrolling}
        email={email}
        onClose={() => setEnrolling(false)}
        onTurnedOn={() => {
          setEnrolling(false);
          toast.success(TWO_STEP_WORDS.turnedOn);
          afterTheSheetsBack(() => {
            // one-render: keep (client-write) — the browser's Supabase client verified the authenticator; no action ran.
            router.refresh();
          });
        }}
      />
      {first ? (
        <TwoStepConfirmSheet
          mode={confirming}
          factorId={first.id}
          allFactorIds={factors.map((f) => f.id)}
          replaceCodes={backup?.state === 'on' || hasBackupCodes}
          onClose={() => setConfirming(null)}
          onRemoved={() => {
            setConfirming(null);
            toast.success(TWO_STEP_WORDS.removed);
            afterTheSheetsBack(() => {
              // one-render: keep (client-write) — the browser's Supabase client removed the authenticator; no action ran.
              router.refresh();
            });
          }}
          onCodesSaved={() => {
            setConfirming(null);
            setBackup(null);
            void readBackupCodes(createClient()).then(setBackup);
            afterTheSheetsBack(() => {
              // one-render: keep (client-write) — the browser's Supabase client made the new backup codes; no action ran.
              router.refresh();
            });
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * Remove, or New codes: a code first (Supabase needs a two-step session for both), then the change. New codes ends on
 * "Save your backup codes" (P3) in the same sheet.
 */
function TwoStepConfirmSheet({
  mode,
  factorId,
  allFactorIds,
  replaceCodes,
  onClose,
  onRemoved,
  onCodesSaved,
}: {
  mode: Confirming;
  factorId: string;
  allFactorIds: string[];
  replaceCodes: boolean;
  onClose: () => void;
  onRemoved: () => void;
  onCodesSaved: () => void;
}) {
  const headingId = useId();
  const boxId = useId();
  const [code, setCode] = useState('');
  const [refusal, setRefusal] = useState<CodeRefusal | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);

  useEffect(() => {
    if (mode) return;
    setCode('');
    setRefusal(null);
    setNote(null);
    setCodes(null);
  }, [mode]);

  const go = async (digits: string) => {
    if (!mode || busy || digits.length !== CODE_LENGTH) return;
    setBusy(true);
    setNote(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: digits });
      if (error) {
        setRefusal(codeRefusal(error));
        return;
      }
      setRefusal(null);
      if (mode === 'remove') {
        for (const id of allFactorIds) {
          const { error: gone } = await supabase.auth.mfa.unenroll({ factorId: id });
          if (gone) {
            setRefusal(codeRefusal(gone));
            return;
          }
        }
        // The session still says two-step until it is refreshed; refresh it so every page reads the change.
        await supabase.auth.refreshSession().catch(() => undefined);
        onRemoved();
        return;
      }
      const made = await makeBackupCodes(supabase, { replace: replaceCodes });
      if (made.ok) setCodes(made.codes);
      else if (made.reason === 'off') setNote(TWO_STEP_WORDS.backupOff);
      else setRefusal(made.reason === 'busy' || made.reason === 'locked' ? 'too_many' : 'failed');
    } catch {
      setRefusal('failed');
    } finally {
      setBusy(false);
    }
  };

  const removing = mode === 'remove';
  return (
    <Sheet open={mode !== null} onClose={onClose} labelledById={headingId}>
      <div className="space-y-4 px-5 pb-5 pt-5" data-two-step-confirm={mode ?? ''}>
        {codes ? (
          <TwoStepBackupCodes codes={codes} headingId={headingId} onSaved={onCodesSaved} />
        ) : (
          <>
            <div className="pr-12">
              <h2 id={headingId} className="text-sn-2xl font-semibold text-ink">
                {removing ? TWO_STEP_WORDS.removeTitle : TWO_STEP_WORDS.newCodesTitle}
              </h2>
              <p className="text-sn-md text-ink/70">{removing ? TWO_STEP_WORDS.removeLine : TWO_STEP_WORDS.newCodesLine}</p>
            </div>
            <CodeBoxes
              id={boxId}
              label={TWO_STEP_WORDS.codeLabel}
              value={code}
              onChange={(d) => {
                setCode(d);
                if (refusal) setRefusal(null);
              }}
              onComplete={(d) => void go(d)}
              bad={refusal === 'wrong'}
              disabled={busy}
              autoFocus
            />
            {refusal ? (
              <p role="alert" className="text-sn-md text-[rgb(var(--color-danger))]" data-code-refusal={refusal}>
                {CODE_REFUSAL_WORDS[refusal]}
              </p>
            ) : null}
            {note ? (
              <p role="status" className="text-sn-md text-ink/80" data-backup-off="">
                {note}
              </p>
            ) : null}
            <ActionButton
              tone={removing ? 'danger' : 'brand'}
              main
              icon={removing ? Trash2 : ShieldCheck}
              label={removing ? TWO_STEP_WORDS.remove : TWO_STEP_WORDS.confirm}
              busy={busy ? 'Checking…' : null}
              waiting={code.length !== CODE_LENGTH}
              onClick={() => void go(code)}
              className="w-full"
            />
          </>
        )}
      </div>
    </Sheet>
  );
}
