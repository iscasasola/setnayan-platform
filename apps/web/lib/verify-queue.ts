/**
 * 🎫 THE VERIFICATION LINE (owner 2 Dec 2026: "1 hr - 1 week. give them a submission ticket number. so they know how
 * many are before them? like a queueing. if they resubmit, their queueing restarts? this way we can process them 1 at
 * a time.").
 *
 * Nothing new is stored. Every submission already HAS its ticket — the application's own `public_id` — and its place in
 * line already exists: `submitted_at`, which Submit stamps afresh every time (`inline-docs-actions.ts`), so sending the
 * papers again after a send-back restarts the place by construction. The admin queue (`/admin/verify`) is already
 * oldest-first on that same column. This file only SAYS it to the supplier: the ticket, how many are ahead, and the
 * window. Pure — the count is read in `verify-queue.server.ts`.
 */

/** The window Setnayan promises, in the owner's words. The 5-business-day `sla_due_at` stays the admin's own clock. */
export const VERIFY_WINDOW_WORDS = '1 hour to 1 week';

/** A submission still waiting for a person: these statuses hold a place in line. */
export const IN_LINE_STATUSES = ['pending_review', 'in_review'] as const;

export type QueuePlace = {
  /** The application's own reference (`public_id`). */
  ticket: string;
  /** Submissions sent BEFORE this one that are still waiting. `null` = the count could not be read. */
  ahead: number | null;
  /** A person has opened it (`in_review`) — it is no longer waiting behind anyone. */
  beingChecked: boolean;
};

/** The one line a supplier reads while they wait. A failed count says so — it never reads as "you're next". */
export function queueLine(place: QueuePlace): string {
  const ticket = `Ticket ${place.ticket}`;
  if (place.beingChecked) return `${ticket} · Setnayan is checking your papers now.`;
  if (place.ahead === null) return `${ticket} · We couldn't read your place in line. Checks take ${VERIFY_WINDOW_WORDS}.`;
  if (place.ahead === 0) return `${ticket} · You're next. Checks take ${VERIFY_WINDOW_WORDS}.`;
  const shops = place.ahead === 1 ? '1 shop' : `${place.ahead.toLocaleString('en-PH')} shops`;
  return `${ticket} · ${shops} ahead of you. Checks take ${VERIFY_WINDOW_WORDS}.`;
}
