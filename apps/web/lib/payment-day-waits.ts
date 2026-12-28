/**
 * 💳📅 A PAYMENT WHOSE DAY WAITS FOR THE EVENT'S DAY.
 *
 * "30 days before the event" has no date while only a month is known: it says the rule, is never due or late, and the
 * plan says once why. The stored plan keeps the rule beside its empty `due_date`; the database writes the date the
 * moment the day is chosen (`fill_payment_dates_from_the_day`). A payment with a date keeps it, whatever happens later.
 */
export const DATES_SHOW_ONCE_CHOSEN = 'The dates show once the day is chosen.';

/** "30 days before the event" · "on the event day". */
export function beforeEventWords(days: number): string {
  const d = Number.isFinite(days) ? Math.max(0, Math.round(days)) : 0;
  return d === 0 ? 'on the event day' : `${d} day${d === 1 ? '' : 's'} before the event`;
}

type WaitingStep = {
  due_date?: string | null;
  due_anchor?: string | null;
  due_offset_days?: number | string | null;
  /** The couple's own row keeps its rule here (`CouplePlanInstance`). */
  authored?: { due_anchor?: string | null; due_offset_days?: number | string | null } | null;
};

/** The rule of a payment that waits for the day; null when it has a date, or no rule. */
export function waitingDueWords(step: WaitingStep): string | null {
  if (step.due_date) return null;
  if ((step.authored?.due_anchor ?? step.due_anchor) !== 'before_event') return null;
  return beforeEventWords(Number(step.authored?.due_offset_days ?? step.due_offset_days ?? 0));
}

/** Said once for a plan that has a payment still open and waiting; null otherwise. */
export function datesWaitLine(steps: ReadonlyArray<WaitingStep & { state?: string }>): string | null {
  return steps.some((s) => s.state !== 'paid' && waitingDueWords(s) !== null) ? DATES_SHOW_ONCE_CHOSEN : null;
}
