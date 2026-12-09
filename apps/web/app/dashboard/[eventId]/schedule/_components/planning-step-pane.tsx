'use client';

/**
 * 🗓 A PLANNING STAGE STEP IN THE DESKTOP'S MIDDLE PANE (Simplest Schedule follow-ups, owner 3 Dec 2026; drawing
 * `prototypes/schedule_simplest_2026-12-03/` frame 7) — the same shape as an Event Day chapter beside the list: its
 * title, then its rows. Date (a task's date moves here, as its row's date does), Done (the one switch, for a step that
 * is ticked), and From (where the step lives; a press opens its own page).
 *
 * Writes go through the SAME action the list's own tick and date use (`planningRowAction`) — no new action. A refused
 * save goes back and says so. A payment step never shows an amount here (the step carries none).
 * 🔒 app/dashboard/[eventId]/schedule/schedule-follow-ups.test.ts
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { planningRowAction } from '../../checklist-actions';
import { FormRow, FormRows, SwitchRow } from '@/app/_components/form-row';
import { DateRow } from '@/app/_components/form-row-date';
import { dayWords } from '@/lib/calendar-grid';
import type { PlanningStep } from '@/lib/planning-step';

export function PlanningStepPane({
  eventId,
  step,
  eventDay,
  canEdit,
  lab = false,
}: {
  eventId: string;
  step: PlanningStep;
  /** The locked event day — a before-the-day task's date stops there. */
  eventDay: string | null;
  canEdit: boolean;
  /** 🧪 The lab: every save answers "saved"; nothing is written. */
  lab?: boolean;
}) {
  const [done, setDone] = useState(step.done === true);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    setDone(step.done === true);
    setProblem(null);
  }, [step.id, step.done]);

  const send = async (fields: Record<string, string>): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (lab) return { ok: true };
    const fd = new FormData();
    fd.set('event_id', eventId);
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    const r = await planningRowAction(fd).catch(() => ({ ok: false as const, error: 'This did not save. Try again.' }));
    return r.ok ? { ok: true } : { ok: false, error: r.error };
  };

  const tick = (next: boolean) => {
    if (!step.tick) return;
    setDone(next);
    setProblem(null);
    void send({ op: step.tick.kind === 'task' ? 'tick-task' : 'tick-step', item_id: step.tick.id, desired: next ? 'done' : 'pending' }).then((r) => {
      if (r.ok) return;
      setDone(!next);
      setProblem(r.error);
    });
  };

  return (
    <article data-planning-step-pane={step.id} aria-labelledby={`step-${step.id}`} className="font-sans">
      <h2 id={`step-${step.id}`} className="pb-3 text-sn-2xl font-semibold text-ink">
        {step.title}
      </h2>
      <FormRows width="wide">
        {step.move && canEdit ? (
          <DateRow
            name="Date"
            value={step.day}
            empty="Not set"
            max={step.move.afterDay ? null : eventDay}
            onKeep={(day) => send({ op: 'move-task', item_id: step.move!.taskItemId, date: day })}
            data="step-date"
          />
        ) : (
          <FormRow name="Date" data="step-date">
            <span className={`text-sn-base ${step.day ? 'font-medium text-ink' : 'text-ink/70'}`}>{step.day ? dayWords(step.day) : 'Not set'}</span>
          </FormRow>
        )}
        {step.tick ? (
          <SwitchRow name="Done" on={done} onChange={tick} disabled={!canEdit} problem={problem} data="step-done" />
        ) : null}
        {step.note ? (
          <FormRow name="What to do" data="step-note">
            <span className="text-sn-base text-ink">{step.note}</span>
          </FormRow>
        ) : null}
        <FormRow name="From" data="step-from">
          {step.href ? (
            <Link href={step.href} className="sn-press inline-flex min-h-11 items-center gap-1 text-sn-base font-medium text-ink" data-step-from-open="">
              {step.from}
              <ChevronRight aria-hidden className="h-4 w-4 text-sn-accent" strokeWidth={2} />
            </Link>
          ) : (
            <span className="text-sn-base font-medium text-ink">{step.from}</span>
          )}
        </FormRow>
      </FormRows>
    </article>
  );
}
