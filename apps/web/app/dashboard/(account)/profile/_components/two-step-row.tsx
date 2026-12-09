'use client';

/**
 * 🔐 Profile › Sign-in & security › TWO-STEP SIGN-IN (plan #8879 § 3.4, § 3.6; drawing frames P1 · P2 · P2k · P3 · P1b).
 *
 * The same row on the page every account sees (hosts, suppliers, admins: owner, 8 Dec 2026, "it belongs to the
 * account, not the role"). Off → **Turn on** opens the enrol sheet (P2), the six digits turn it on (P2k), the backup
 * codes are shown once when the project has them switched on (P3), and a toast says "Two-step sign-in is on." (P1b).
 * On → the authenticator with **Remove**, and the backup codes with **New codes**. Supabase asks for a code before
 * either when this session signed in with a password only.
 *
 * Everything runs on the browser Supabase client (`supabaseTwoStep`): no server action. After a change the page is
 * refreshed so the server-read list (and the rest of the page) shows the new state.
 *
 * 🔒 HONEST STATES. A factor list that could not be read says so (never "Off"); backup codes that could not be read
 * say so (never "0 left"); every failure is a plain reason in a toast or a line.
 */
import { useCallback, useEffect, useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, RotateCw, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Sk } from '@/components/skeletons';
import { RISE_MS } from '@/lib/rise-motion';
import { Sheet } from '@/app/_components/sheet';
import { useToast } from '@/app/_components/toast/toast-provider';
import { supabaseTwoStep, type Enrolment, type TwoStepApi } from '@/lib/auth/two-step-client';
import type { RecoveryCodesStatus } from '@/lib/auth/recovery-codes';
import type { RemoveRule } from '@/lib/auth/two-step-remove';
import { backupsLeftWords, factorName, TWO_STEP_WORDS as W, type CodeOutcome } from '@/lib/auth/two-step-words';
import { TwoStepEnrol } from './two-step-enrol';
import { TwoStepBackupCodes } from './two-step-backup-codes';
import { TwoStepConfirm } from './two-step-confirm';

export type TwoStepFactorRow = { id: string; added: string };

type View = null | 'enrol' | 'codes' | 'confirm-remove' | 'confirm-codes';

export function TwoStepRow({
  email,
  factors,
  since,
  strong: strongAtLoad,
  removeRule,
  api = supabaseTwoStep,
}: {
  email: string | null;
  /** The account's verified authenticators, read on the server. `null` = the read failed. */
  factors: TwoStepFactorRow[] | null;
  /** "8 Dec" — when the first one was added. */
  since: string | null;
  /** This session already typed a code (`isStrongSession`): Remove and New codes ask for none. */
  strong: boolean;
  removeRule: RemoveRule;
  api?: TwoStepApi;
}) {
  const router = useRouter();
  const toast = useToast();
  const titleId = useId();
  const [view, setView] = useState<View>(null);
  // One sheet, several views: each new view opens at its top, not where the last one was scrolled to.
  // Once now, and once after the sheet has risen (its opening can nudge the scroll while it grows).
  useEffect(() => {
    if (!view) return;
    const toTop = () => {
      for (let el = document.getElementById(titleId)?.parentElement; el; el = el.parentElement) {
        if (el.scrollHeight > el.clientHeight && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) {
          el.scrollTop = 0;
          return;
        }
      }
    };
    toTop();
    const t = window.setTimeout(toTop, RISE_MS + 40);
    return () => window.clearTimeout(t);
  }, [view, titleId]);
  const [enrolment, setEnrolment] = useState<Enrolment | null | 'failed'>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [after, setAfter] = useState<'on' | 'new'>('on');
  const [strong, setStrong] = useState(strongAtLoad);
  const [backups, setBackups] = useState<RecoveryCodesStatus | 'loading'>('loading');
  const [working, setWorking] = useState<null | 'remove' | 'codes'>(null);
  const on = Boolean(factors && factors.length > 0);
  const first = factors?.[0] ?? null;

  const readBackups = useCallback(() => {
    setBackups('loading');
    void api.backupStatus().then(setBackups);
  }, [api]);
  useEffect(() => {
    if (on) readBackups();
  }, [on, readBackups]);

  const close = useCallback(() => {
    // A sheet closed before the six digits leaves a half-made authenticator: throw it away.
    if (view === 'enrol' && enrolment && enrolment !== 'failed') void api.abandon(enrolment.factorId);
    setView(null);
  }, [api, enrolment, view]);

  function startEnrol() {
    setEnrolment(null);
    setView('enrol');
    void api.enrol(email).then((r) => setEnrolment(r.ok ? r.enrolment : 'failed'));
  }

  function finish(toastWords: string) {
    setView(null);
    toast.success(toastWords);
    // one-render: keep (client-write) — the authenticator was changed by the browser's auth client, no server action rendered; re-read the row.
    router.refresh();
  }

  async function verifyNew(code: string): Promise<CodeOutcome> {
    if (!enrolment || enrolment === 'failed') return 'failed';
    const r = await api.verify(enrolment.factorId, code);
    if (r !== 'ok') return r;
    setStrong(true);
    const made = await api.makeBackups(false);
    if (made.kind === 'made') {
      setCodes(made.codes);
      setAfter('on');
      setView('codes');
    } else {
      // The project has backup codes switched off (or they could not be made): skip the screen, never fake codes.
      setView(null);
      toast.success(W.turnedOn);
      if (made.kind === 'failed') toast.error(W.backupMakeFailed);
      // one-render: keep (client-write) — the code was verified by the browser's auth client, no server action rendered; re-read the row.
      router.refresh();
    }
    return 'ok';
  }

  async function removeNow() {
    if (!first) return;
    setWorking('remove');
    const r = await api.remove(first.id);
    setWorking(null);
    if (r === 'ok') finish(W.turnedOff);
    else if (r === 'needs-code') setView('confirm-remove');
    else toast.error(W.removeFailed);
  }

  async function newCodesNow() {
    setWorking('codes');
    const made = await api.makeBackups(backups !== 'loading' && backups.kind === 'some');
    setWorking(null);
    if (made.kind === 'made') {
      setCodes(made.codes);
      setAfter('new');
      setView('codes');
    } else {
      setView(null);
      if (made.kind === 'off') toast.info(W.backupOff);
      else toast.error(W.backupMakeFailed);
    }
  }

  async function confirmThen(code: string, then: () => Promise<void>): Promise<CodeOutcome> {
    if (!first) return 'failed';
    const r = await api.verify(first.id, code);
    if (r !== 'ok') return r;
    setStrong(true);
    await then();
    return 'ok';
  }

  /* ── The row ─────────────────────────────────────────────────────────────── */
  const head = (
    <div className="flex items-center gap-sn-3">
      <span
        aria-hidden
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${on ? 'bg-success-50 text-success-700' : 'bg-ink/5 text-ink/70'}`}
      >
        <ShieldCheck className="h-5 w-5" strokeWidth={1.9} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sn-base font-medium text-ink">{W.rowTitle}</span>
        <span className="block text-sn-sm text-ink/60">
          {factors === null ? (
            W.factorsCouldntRead
          ) : on ? (
            <>
              <em className="font-semibold not-italic text-success-700">On</em>
              {since ? ` · since ${since}` : null}
            </>
          ) : (
            W.rowOff
          )}
        </span>
      </span>
      {factors === null ? (
        <ActionButton
          type="button"
          tone="neutral"
          icon={RotateCw}
          label="Try again"
          onClick={() => {
            // one-render: keep (retry) — nothing was written; the row could not read the authenticators, so it asks again.
            router.refresh();
          }}
        />
      ) : on ? null : (
        <ActionButton type="button" tone="brand" filled icon={ShieldCheck} label={W.turnOn} onClick={startEnrol} />
      )}
    </div>
  );

  return (
    <div className="sn-row p-4" data-two-step={factors === null ? 'unread' : on ? 'on' : 'off'}>
      {head}
      {on && first ? (
        <ul className="mt-sn-3 divide-y divide-ink/10 border-t border-ink/10">
          <li className="flex items-center gap-sn-3 py-sn-3">
            <Smartphone aria-hidden className="h-5 w-5 shrink-0 text-ink/60" strokeWidth={1.9} />
            <span className="min-w-0 flex-1">
              <span className="block text-sn-base font-medium text-ink">{W.authenticator}</span>
              <span className="block break-words text-sn-sm text-ink/60">
                {factorName(email)} · added {first.added}
              </span>
            </span>
            {removeRule.allowed ? (
              <ActionButton
                type="button"
                tone="danger"
                quiet
                icon={Trash2}
                label={W.remove}
                busy={working === 'remove' ? 'Removing…' : null}
                onClick={() => (strong ? void removeNow() : setView('confirm-remove'))}
              />
            ) : (
              <span className="text-sn-sm text-ink/60">{removeRule.words}</span>
            )}
          </li>
          {backups !== 'loading' && backups.kind === 'off' ? null : (
            <li className="flex items-center gap-sn-3 py-sn-3" data-two-step-backups={backups === 'loading' ? 'loading' : backups.kind}>
              <KeyRound aria-hidden className="h-5 w-5 shrink-0 text-ink/60" strokeWidth={1.9} />
              <div className="min-w-0 flex-1">
                <span className="block text-sn-base font-medium text-ink">{W.backupRow}</span>
                <div className="text-sn-sm text-ink/60">
                  {backups === 'loading' ? (
                    <Sk className="mt-sn-1 h-3 w-20 rounded-sm" />
                  ) : backups.kind === 'some' ? (
                    backupsLeftWords(backups.remaining, backups.total)
                  ) : backups.kind === 'none' ? (
                    W.backupNone
                  ) : (
                    W.backupCouldntRead
                  )}
                </div>
              </div>
              {backups === 'loading' ? null : backups.kind === 'failed' ? (
                <ActionButton type="button" tone="neutral" icon={RotateCw} label="Try again" onClick={readBackups} />
              ) : (
                <ActionButton
                  type="button"
                  tone="neutral"
                  quiet
                  icon={KeyRound}
                  label={backups.kind === 'some' ? W.newCodes : W.makeCodes}
                  busy={working === 'codes' ? 'Making…' : null}
                  onClick={() => (strong ? void newCodesNow() : setView('confirm-codes'))}
                />
              )}
            </li>
          )}
        </ul>
      ) : null}

      <Sheet open={view !== null} onClose={close} labelledById={titleId}>
        {view === 'enrol' ? (
          <TwoStepEnrol titleId={titleId} enrolment={enrolment} onVerify={verifyNew} onRetry={startEnrol} />
        ) : view === 'codes' ? (
          <TwoStepBackupCodes
            titleId={titleId}
            codes={codes}
            onSaved={() => {
              setCodes([]);
              finish(after === 'on' ? W.turnedOn : W.newCodesMade);
              readBackups();
            }}
          />
        ) : view === 'confirm-remove' ? (
          <TwoStepConfirm titleId={titleId} lead={W.confirmRemoveLead} onVerify={(c) => confirmThen(c, removeNow)} />
        ) : view === 'confirm-codes' ? (
          <TwoStepConfirm titleId={titleId} lead={W.confirmNewCodesLead} onVerify={(c) => confirmThen(c, newCodesNow)} />
        ) : null}
      </Sheet>
    </div>
  );
}
