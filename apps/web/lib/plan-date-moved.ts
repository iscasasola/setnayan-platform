/**
 * 📅 THE EVENT DATE MOVED, THE DUE DATE DID NOT (28 Dec 2026).
 *
 * A booked plan keeps the due dates both sides agreed to: moving the event changes none of them. A date that then falls
 * after the event, or is already past, reads like a mistake, so that payment says what happened, on both sides.
 * Only when the event's own history says its date moved after the plan was made (`booking_changes`); without that proof
 * nothing is said. A booked plan has no "propose a new plan" today (`ask_for_a_change`: DEAL_LOCKED), so no door.
 */
export const DUE_DATE_STAYED = 'The event date moved. This due date stayed the same.';

export function stayedDueDates(args: {
  steps: ReadonlyArray<{ seq: number; due_date: string | null; state: string }>;
  /** When this plan was made. */
  planMadeAt: string | null;
  /** When the event's date last moved from one date to another; null = never, or unread. */
  dateMovedAt: string | null;
  /** The event's day, only when the exact day is known. */
  eventDay: string | null;
  todayIso: string;
}): number[] {
  const { planMadeAt, dateMovedAt, eventDay, todayIso } = args;
  if (!planMadeAt || !dateMovedAt || !(new Date(dateMovedAt).getTime() > new Date(planMadeAt).getTime())) return [];
  return args.steps
    .filter((s) => s.state !== 'paid' && s.due_date !== null && (s.due_date < todayIso || (eventDay !== null && s.due_date > eventDay)))
    .map((s) => s.seq);
}

/** A change from one date to another. Picking the day inside the month or year already said is not a move. */
export function isDateMove(from: string | null, to: string | null): boolean {
  return Boolean(from && to && !to.startsWith(from));
}
