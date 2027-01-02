/**
 * 🗓 A PLANNING STAGE STEP, OPENED BESIDE THE LIST (Simplest Schedule follow-ups, owner 3 Dec 2026; drawing
 * `prototypes/schedule_simplest_2026-12-03/` frame 7: *"The same shape: the steps in date order, the next step open,
 * the people column … Step rows keep their done tick; a payment row never shows an amount here."*).
 *
 * The agenda is read ONCE by the page (`fetchPreparationAgenda`); this is only its slim, serialisable face for the
 * desktop's middle pane — what the step is, its date (and whether it can be moved), whether it is done (and whether it
 * can be ticked), and where it comes from (its own page, when it has one). No amount is carried, so none can be drawn.
 *
 * Pure, and free of the reader's runtime imports (types only) so the client pane can carry it.
 * 🔒 app/dashboard/[eventId]/schedule/schedule-follow-ups.test.ts
 */
import type { PreparationItem, PreparationSource } from './preparation';

export type PlanningStep = {
  /** The agenda row's own id (unique per source + row). */
  id: string;
  title: string;
  /** `YYYY-MM-DD`, or null for a task with no date yet. */
  day: string | null;
  /** null = no tick (an autofill row: its "done" is the fact on its own page). */
  done: boolean | null;
  /** What ticks it: the checklist task or the hand-added row. */
  tick: { kind: 'task' | 'manual'; id: string } | null;
  /** A task's date can be moved here (its plan date, whether it was moved, and whether it may pass the day). */
  move: { taskItemId: string; planDay: string | null; moved: boolean; afterDay: boolean } | null;
  /** Where it comes from, in words ("Your checklist"). */
  from: string;
  /** Its own page, when it has one. */
  href: string | null;
  /** A task done outside the app: the one line on what to do (null when it has a page). */
  note: string | null;
  /** A row of the To do filter (a task or a hand-added row). */
  todo: boolean;
};

/** Where each source's step comes from, in the words the pane reads. */
export const STEP_FROM: Record<PreparationSource, string> = {
  task: 'Your checklist',
  payment: 'Your budget',
  paperwork: 'Your paperwork',
  meeting: 'Supplier meetings',
  milestone: 'Your plan',
  manual: 'Added by you',
};

/** A `Date` read as its wall day (`YYYY-MM-DD`, UTC — the agenda's dates are day-anchored). */
function dayOf(d: Date | null): string | null {
  if (!d || Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

/** The agenda's rows → the pane's steps, in the agenda's own order. */
export function planningStepsOf(items: ReadonlyArray<PreparationItem>): PlanningStep[] {
  return items.map((it) => {
    const todo = it.source === 'task' || it.source === 'manual';
    const tickId = it.source === 'task' ? it.taskItemId : it.source === 'manual' ? it.itemId : undefined;
    return {
      id: it.id,
      title: it.title,
      day: it.dateIso ?? (it.earlyStep ? null : dayOf(it.date)),
      done: tickId ? it.done === true : null,
      tick: tickId ? { kind: it.source === 'task' ? 'task' : 'manual', id: tickId } : null,
      move:
        it.source === 'task' && it.taskItemId
          ? { taskItemId: it.taskItemId, planDay: it.planDateIso ?? null, moved: it.dateSet === true, afterDay: it.afterDay === true }
          : null,
      from: it.source === 'manual' ? (it.sourceLabel ?? STEP_FROM.manual) : STEP_FROM[it.source],
      href: it.href ?? null,
      note: it.href ? null : (it.note ?? null),
      todo,
    };
  });
}

/**
 * 🖥 The step the desktop's middle opens by itself: the first one still to do from today on, else the first one still
 * to do at all (an overdue step), else the first step. `today` null (the server's first draw) → the first not done.
 * null = no steps.
 */
export function nextStepId(steps: ReadonlyArray<PlanningStep>, today: string | null): string | null {
  if (steps.length === 0) return null;
  const open = steps.filter((s) => s.done !== true);
  const ahead = today ? open.find((s) => s.day !== null && s.day >= today) : undefined;
  return (ahead ?? open[0] ?? steps[0])!.id;
}
