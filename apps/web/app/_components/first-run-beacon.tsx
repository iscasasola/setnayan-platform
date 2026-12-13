'use client';

/**
 * 👣 THE FIRST-RUN STEP BEACON — tells the admin which screen of the first run a new host reached
 * (owner 7 Dec 2026; the list: `lib/first-run-steps.ts`; the receiver: `app/api/first-run/step/route.ts`).
 *
 * The smallest thing that can record a step, the shape of the Event Hub's own beacon (`hub-seen-beacon.tsx`):
 *   · ONE fire-and-forget POST (`navigator.sendBeacon`, else a `keepalive` fetch). Never a server action (a pending
 *     action holds the router queue the person's own save waits in), never awaited, never a socket;
 *   · AFTER THE SCREEN — `<FirstRunStepSeen>` sends from an idle callback once the screen has drawn, never on its
 *     critical path; `sendFirstRunStep` (for a press) sends on the spot and returns at once;
 *   · ONCE PER DEVICE per step — remembered in this browser's own storage (not a cookie: nothing rides on later
 *     requests). The database keeps only the first reach anyway, so a storage-less browser costs a no-op;
 *   · it can NEVER throw into the screen: every line is guarded.
 * Renders nothing.
 */
import { useEffect, type ReactNode } from 'react';
import { FIRST_RUN_STEP_PATH, firstRunDetail, type FirstRunStep } from '@/lib/first-run-steps';

const SENT_PREFIX = 'sn_first_run:';

type StepInput = {
  step: FirstRunStep;
  detail?: string | number | null;
  eventId?: string | null;
  eventType?: string | null;
};

/** Sends one step now. Safe anywhere in the browser; does nothing on the server. Never throws. */
export function sendFirstRunStep(input: StepInput): void {
  try {
    if (typeof window === 'undefined') return;
    const detail = firstRunDetail(input.detail ?? '');
    const key = `${SENT_PREFIX}${input.step}:${detail}`;
    try {
      if (window.localStorage.getItem(key)) return;
      window.localStorage.setItem(key, '1');
    } catch {
      /* storage refused (a private window) — send once for this load; the database keeps the first only */
    }
    const body = JSON.stringify({
      step: input.step,
      detail,
      eventId: input.eventId ?? null,
      eventType: input.eventType ?? null,
    });
    try {
      if (typeof navigator.sendBeacon === 'function' && navigator.sendBeacon(FIRST_RUN_STEP_PATH, body)) return;
    } catch {
      /* fall through to fetch */
    }
    void fetch(FIRST_RUN_STEP_PATH, { method: 'POST', body, keepalive: true, credentials: 'same-origin' }).catch(() => {});
  } catch {
    /* a step is best-effort; the screen is the product */
  }
}

/** Records `step` once the screen has drawn (an idle moment, or 1.5 s where there is no idle callback). */
export function FirstRunStepSeen({
  step,
  detail = null,
  eventId = null,
  eventType = null,
  when = true,
}: StepInput & {
  /** False: record nothing (a screen that is not a first-run screen this time). */
  when?: boolean;
}) {
  useEffect(() => {
    if (!when) return;
    const send = () => sendFirstRunStep({ step, detail, eventId, eventType });
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
      cancelIdleCallback?: (h: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const h = w.requestIdleCallback(send, { timeout: 4000 });
      return () => w.cancelIdleCallback?.(h);
    }
    const t = window.setTimeout(send, 1500);
    return () => window.clearTimeout(t);
  }, [when, step, detail, eventId, eventType]);
  return null;
}

/**
 * Records `step` when anything inside is pressed (a link or a button keeps doing exactly what it did — this only
 * listens). `step` null: listens to nothing, so a lab drawing of a screen records nothing.
 */
export function FirstRunOnPress({
  step,
  detail = null,
  eventId = null,
  eventType = null,
  children,
}: Omit<StepInput, 'step'> & { step: FirstRunStep | null; children: ReactNode }) {
  return (
    <span
      className="contents"
      onClickCapture={step ? () => sendFirstRunStep({ step, detail, eventId, eventType }) : undefined}
    >
      {children}
    </span>
  );
}
