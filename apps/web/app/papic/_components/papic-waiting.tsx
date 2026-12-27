'use client';

import { useCallback, useEffect, useState } from 'react';
import { CircleAlert, Smartphone } from 'lucide-react';
import { ConfirmDialog } from '@/app/_components/confirm-dialog';
import {
  PEEK_TOAST_ACTION_PILL,
  PEEK_TOAST_MARK,
  PEEK_TOAST_MOTION,
  PEEK_TOAST_PILL,
  PEEK_TOAST_PLACE,
  PEEK_TOAST_TONE,
  PEEK_TOAST_WORDS_ALL,
} from '@/app/_components/toast/peek-toast';
import { LOST_EVENT, forgetLost, readLost, type Lost } from '@/lib/papic-upload/lost';
import type { QueuedShot } from '@/lib/papic-upload/schedule';
import { SAVE_NEEDS_SIGNAL, leaveQuestion, lostWords, notAdded, notAddedTitle, notAddedWhy, shotsWaitingHere, waitingLabel, waitingWhere } from '@/lib/papic-upload/waiting';

/** How long the sender gets to answer before the page itself says what waits. */
const SENDER_GETS_MS = 3_000;

/**
 * ⏳ WHAT THE PAGE SAYS ABOUT THE PHOTOS ON THIS PHONE (27 Dec 2026) — one at a time, in the toast's place:
 *   · lost      what left the phone without reaching the event, and why; it stays until "OK";
 *   · waiting   how many, and that they are only here — while nothing sends them (`sending` false: no signal, or nobody
 *               has answered whose they are). Once the sender runs, its own line says it (`papic-send-line.tsx`).
 * And before a sign-out (`/…/sign-out`, every form: "Sign out of this invitation", "Not you? Switch", "Remove it from this
 * browser") it asks first when photos still wait. A form that asks by itself is let ask before this one does.
 */
export function PapicWaiting({ eventId, sending }: { eventId: string; sending: boolean }) {
  const [shots, setShots] = useState<QueuedShot[]>([]);
  const [lost, setLost] = useState<Lost[]>([]);
  const [leaving, setLeaving] = useState<{ form: HTMLFormElement; shots: QueuedShot[] } | null>(null);

  // With signal the sender answers in a moment: the line does not flash up before it.
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    setQuiet(false);
    if (sending) return;
    const t = window.setTimeout(() => setQuiet(true), SENDER_GETS_MS);
    return () => window.clearTimeout(t);
  }, [sending]);

  const look = useCallback(async () => {
    setLost(readLost(eventId));
    setShots(await shotsWaitingHere(eventId).catch(() => []));
  }, [eventId]);
  useEffect(() => {
    void look();
    const front = () => void (document.visibilityState === 'visible' && look());
    window.addEventListener(LOST_EVENT, front);
    window.addEventListener('storage', front);
    document.addEventListener('visibilitychange', front);
    return () => {
      window.removeEventListener(LOST_EVENT, front);
      window.removeEventListener('storage', front);
      document.removeEventListener('visibilitychange', front);
    };
  }, [look, sending]);

  useEffect(() => {
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;
      if (!asksBeforeLeaving(form)) return;
      // Nobody hears this press yet (the reply sheet puts its unsent words away on a sign-out): "Keep" must change nothing.
      e.preventDefault();
      e.stopImmediatePropagation();
      void shotsWaitingHere(eventId)
        .catch(() => [])
        .then((waiting) => (waiting.length > 0 ? setLeaving({ form, shots: waiting }) : go(form)));
    };
    window.addEventListener('submit', onSubmit, true);
    return () => window.removeEventListener('submit', onSubmit, true);
  }, [eventId]);

  const ask = leaving ? leaveQuestion(leaving.shots, Date.now()) : null;
  const going = shots.filter((s) => !notAdded(s));
  const refused = shots.filter(notAdded);
  let says: { head: string; line: string } | null = null;
  if (!sending && quiet && shots.length > 0) {
    // No Save or Remove here: nobody has answered whose photos these are (`papic-send-line.tsx` offers them once known).
    if (going.length === 0) says = { head: notAddedTitle(refused), line: `${notAddedWhy(refused)} ${SAVE_NEEDS_SIGNAL}` };
    else {
      const where = waitingWhere(going, Date.now()).words;
      says = { head: waitingLabel(going), line: refused.length > 0 ? `${where} · ${notAddedTitle(refused)}` : where };
    }
  }
  return (
    <>
      <ConfirmDialog
        open={leaving !== null}
        title={ask?.title ?? ''}
        body={ask?.body ?? ''}
        confirmLabel="Go on"
        cancelLabel="Keep"
        onConfirm={() => {
          const form = leaving?.form;
          setLeaving(null);
          if (form) go(form);
        }}
        onCancel={() => setLeaving(null)}
      />
      {lost.length > 0 ? (
        <div data-papic-lost="" className={PEEK_TOAST_PLACE}>
          <div role="alert" className={`${PEEK_TOAST_MOTION} ${PEEK_TOAST_PILL} ${PEEK_TOAST_TONE.bad} pointer-events-auto`}>
            <CircleAlert aria-hidden className={PEEK_TOAST_MARK} strokeWidth={2.4} />
            <span className={PEEK_TOAST_WORDS_ALL}>{lostWords(lost)}</span>
            <button
              type="button"
              onClick={() => {
                forgetLost(eventId);
                setLost([]);
              }}
              className={PEEK_TOAST_ACTION_PILL}
            >
              OK
            </button>
          </div>
        </div>
      ) : says ? (
        <div data-papic-waiting="" className={PEEK_TOAST_PLACE}>
          <div role="status" aria-live="polite" className={`${PEEK_TOAST_MOTION} ${PEEK_TOAST_PILL} ${PEEK_TOAST_TONE.note}`}>
            <Smartphone aria-hidden className={PEEK_TOAST_MARK} strokeWidth={2.4} />
            <span className={PEEK_TOAST_WORDS_ALL}>
              {says.head}
              <span className="block text-xs font-normal">{says.line}</span>
            </span>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** Forms whose question has been answered: their next submit goes through. */
const answered = new WeakSet<HTMLFormElement>();

/** Is this press a sign-out that goes through now? (The Me button's own first press only asks: `data-asked`.) */
export function asksBeforeLeaving(form: HTMLFormElement): boolean {
  if (answered.has(form)) return !answered.delete(form);
  if (!/\/sign-out$/.test(form.getAttribute('action') ?? '')) return false;
  // "Stay on mine" puts another guest's link away: the photos of this page's own guest still go up.
  if (form.closest('[data-whose-page]')) return false;
  return !(form.hasAttribute('data-sign-out') && form.dataset.asked !== '1');
}

/** The press again, now for everyone: a field named "requestSubmit" cannot stand in its way. */
export function go(form: HTMLFormElement): void {
  answered.add(form);
  HTMLFormElement.prototype.requestSubmit.call(form);
}
