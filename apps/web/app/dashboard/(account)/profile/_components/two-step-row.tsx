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
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Plus, RotateCw, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Sk } from '@/components/skeletons';
import { RISE_MS } from '@/lib/rise-motion';
import { Sheet } from '@/app/_components/sheet';
import { useToast } from '@/app/_components/toast/toast-provider';
import { supabaseTwoStep, type Enrolment, type TwoStepApi } from '@/lib/auth/two-step-client';
import { deviceOs } from '@/lib/apple-device';
import { goOnceLayerCloses, markLeaving } from '@/lib/use-back-closes';
import type { RecoveryCodesStatus } from '@/lib/auth/recovery-codes';
import type { RemoveRule } from '@/lib/auth/two-step-remove';
import { backupsLeftWords, factorLabel, suggestDeviceName, TWO_STEP_WORDS as W, type CodeOutcome } from '@/lib/auth/two-step-words';
import { TwoStepEnrol } from './two-step-enrol';
import { TwoStepBackupCodes } from './two-step-backup-codes';
import { TwoStepConfirm } from './two-step-confirm';
import { TwoStepName } from './two-step-name';

/** One verified authenticator. `name` is what the person called the device (null on one made before names were asked). */
export type TwoStepFactorRow = { id: string; added: string; name: string | null };

type View = null | 'name' | 'enrol' | 'codes' | 'confirm-remove' | 'confirm-codes' | 'confirm-add';

export function TwoStepRow({
  email,
  factors,
  since,
  strong: strongAtLoad,
  removeRule,
  next = null,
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
  /** The page that asked for two-step sign-in: gone back to once it is on. */
  next?: string | null;
  api?: TwoStepApi;
}) {
  const router = useRouter();
  const toast = useToast();
  const titleId = useId();
  // Sent here by a page that needs two-step on: this row lies under the password form, so the page opens on it.
  const row = useRef<HTMLDivElement>(null);
  const askedFor = next !== null && factors !== null && factors.length === 0;
  useEffect(() => {
    if (askedFor) row.current?.scrollIntoView({ block: 'center' });
  }, [askedFor]);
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
  const [working, setWorking] = useState<null | string>(null);
  /** Which authenticator Remove is for (several are allowed: controller, 13 Dec 2026). */
  const [removing, setRemoving] = useState<string | null>(null);
  const [nameRefusal, setNameRefusal] = useState<string | null>(null);
  const [suggested, setSuggested] = useState('');
  const on = Boolean(factors && factors.length > 0);
  /** Turned on just now: the row reads On at once, before the server's list is read again. */
  const [justOn, setJustOn] = useState(false);
  const showsOn = on || justOn;
  const ids = (factors ?? []).map((f) => f.id);
  const takenNames = (factors ?? []).map((f) => factorLabel(f.name, email));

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

  /** First the name ("Name this device"), then the QR. A second one needs the code first (Supabase: aal2). */
  function askName() {
    if (on && !strong) {
      setView('confirm-add');
      return;
    }
    askNameStrong();
  }
  /** The name view, once the session is strong enough (or for the first authenticator). */
  function askNameStrong() {
    setNameRefusal(null);
    setSuggested(suggestDeviceName(deviceOs(navigator.userAgent, navigator.maxTouchPoints), takenNames));
    setView('name');
  }

  const [deviceName, setDeviceName] = useState('');
  function startEnrol(name: string = deviceName) {
    setDeviceName(name);
    setEnrolment(null);
    setView('enrol');
    void api.enrol(email, name).then((r) => {
      if (r.ok) setEnrolment(r.enrolment);
      else if (r.why === 'taken') {
        setNameRefusal(W.nameTaken);
        setView('name');
      } else if (r.why === 'needs-code') setView('confirm-add');
      else setEnrolment('failed');
    });
  }

  /** Close the sheet, and read the row again once its step back has landed: a refresh under way is undone by it. */
  function closeAndReread() {
    setView(null);
    goOnceLayerCloses(() => {
      // one-render: keep (client-write) — the authenticator was changed by the browser's auth client, no server action rendered; re-read the row.
      router.refresh();
    });
  }

  function finish(toastWords: string) {
    closeAndReread();
    toast.success(toastWords);
  }

  /**
   * Turned on for the first time: back to the page that asked, as a whole load so its server reads the new session.
   * The sheet closes WITHOUT its step back (`markLeaving`): that step cancelled this very move. The page takes the
   * sheet's own entry, so Back from there comes here once.
   */
  function goBack(): boolean {
    if (!next) return false;
    markLeaving();
    setView(null);
    window.location.replace(next);
    return true;
  }

  async function verifyNew(code: string): Promise<CodeOutcome> {
    if (!enrolment || enrolment === 'failed') return 'failed';
    const r = await api.verify(enrolment.factorId, code);
    if (r !== 'ok') return r;
    setStrong(true);
    if (on) {
      // A second (or third) device: the backup itself. No backup-codes screen for it.
      finish(W.addedAnother);
      return 'ok';
    }
    setJustOn(true);
    const made = await api.makeBackups(false);
    if (made.kind === 'made') {
      setCodes(made.codes);
      setAfter('on');
      setView('codes');
    } else {
      // The project has backup codes switched off (or they could not be made): skip the screen, never fake codes.
      if (goBack()) return 'ok';
      finish(W.turnedOn);
      if (made.kind === 'failed') toast.error(W.backupMakeFailed);
      else if (made.kind === 'off') toast.info(W.backupOff);
    }
    return 'ok';
  }

  async function removeNow(id: string | null = removing) {
    if (!id) return;
    setRemoving(id);
    setWorking(id);
    const r = await api.remove(id);
    setWorking(null);
    if (r === 'ok') {
      setJustOn(false);
      finish(ids.length > 1 ? W.removedOne : W.turnedOff);
    } else if (r === 'needs-code') setView('confirm-remove');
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

  async function confirmThen(code: string, then: () => Promise<void> | void): Promise<CodeOutcome> {
    // A code from ANY of the account's devices works.
    const r = await api.verifyAny(ids, code);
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
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${showsOn ? 'bg-success-50 text-success-700' : 'bg-ink/5 text-ink/70'}`}
      >
        <ShieldCheck className="h-5 w-5" strokeWidth={1.9} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sn-base font-medium text-ink">{W.rowTitle}</span>
        <span className="block text-sn-sm text-ink/60">
          {factors === null ? (
            W.factorsCouldntRead
          ) : showsOn ? (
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
      ) : showsOn ? null : (
        <ActionButton type="button" tone="brand" filled icon={ShieldCheck} label={W.turnOn} onClick={askName} />
      )}
    </div>
  );

  return (
    <div ref={row} className="sn-row p-4" data-two-step={factors === null ? 'unread' : showsOn ? 'on' : 'off'}>
      {head}
      {on && factors ? (
        <ul className="mt-sn-3 divide-y divide-ink/10 border-t border-ink/10">
          {factors.map((f) => (
            <li key={f.id} className="flex items-center gap-sn-3 py-sn-3" data-two-step-factor={f.id}>
              <Smartphone aria-hidden className="h-5 w-5 shrink-0 text-ink/60" strokeWidth={1.9} />
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sn-base font-medium text-ink">{factorLabel(f.name, email)}</span>
                <span className="block text-sn-sm text-ink/60">added {f.added}</span>
              </span>
              {removeRule.allowed ? (
                <ActionButton
                  type="button"
                  tone="danger"
                  quiet
                  icon={Trash2}
                  label={W.remove}
                  busy={working === f.id ? 'Removing…' : null}
                  onClick={() => {
                    setRemoving(f.id);
                    if (strong) void removeNow(f.id);
                    else setView('confirm-remove');
                  }}
                />
              ) : (
                <span className="text-sn-sm text-ink/60">{removeRule.words}</span>
              )}
            </li>
          ))}
          {/* 📱 A second device is the backup (our project gives no backup codes: owner's set-up, 13 Dec 2026). */}
          <li className="flex items-center gap-sn-3 py-sn-3" data-two-step-add="">
            <Plus aria-hidden className="h-5 w-5 shrink-0 text-ink/60" strokeWidth={1.9} />
            <span className="min-w-0 flex-1 text-sn-sm text-ink/60">
              {factors.length > 1 ? W.secondDeviceHave : W.secondDeviceLead}
            </span>
            <ActionButton type="button" tone="neutral" quiet icon={Plus} label={W.addAnother} onClick={askName} />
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
        {view === 'name' ? (
          <TwoStepName titleId={titleId} suggested={suggested} taken={takenNames} refusal={nameRefusal} onNext={(n) => startEnrol(n)} />
        ) : view === 'enrol' ? (
          <TwoStepEnrol
            titleId={titleId}
            enrolment={enrolment}
            onVerify={verifyNew}
            onRetry={() => startEnrol()}
            submitLabel={on ? W.addIt : W.turnOn}
          />
        ) : view === 'codes' ? (
          <TwoStepBackupCodes
            titleId={titleId}
            codes={codes}
            onSaved={() => {
              setCodes([]);
              if (after === 'on' && goBack()) return;
              finish(after === 'on' ? W.turnedOn : W.newCodesMade);
              readBackups();
            }}
          />
        ) : view === 'confirm-remove' ? (
          <TwoStepConfirm titleId={titleId} lead={W.confirmRemoveLead} onVerify={(c) => confirmThen(c, () => removeNow())} />
        ) : view === 'confirm-codes' ? (
          <TwoStepConfirm titleId={titleId} lead={W.confirmNewCodesLead} onVerify={(c) => confirmThen(c, newCodesNow)} />
        ) : view === 'confirm-add' ? (
          <TwoStepConfirm titleId={titleId} lead={W.confirmAddLead} onVerify={(c) => confirmThen(c, () => askNameStrong())} />
        ) : null}
      </Sheet>
    </div>
  );
}
