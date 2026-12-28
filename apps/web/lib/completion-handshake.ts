/**
 * Per-vendor completion handshake — shared state logic (Event Lifecycle Menu §6.1).
 *
 * Mirrors the read-side review-gate RLS shipped in migration
 * 20270101000000 (today: `host_review_booking_is_complete`, 20271384371144) so the UI and the database agree on when a review unlocks:
 *   vendor marks complete → couple confirms received → review unlocks,
 * with M=7d customer auto-confirm, N=30d vendor auto-complete (anti-gaming),
 * and an open dispute freezing the gate — all evaluated against `now()` (no cron).
 *
 * Pure (no Supabase/React) so the couple review page, the vendor brief, and a
 * future galleries surface can all import it.
 */

import { lastPossibleEventDay } from './event-date-words';

export type CompletionStatus =
  | 'awaiting_vendor'
  | 'vendor_marked'
  | 'confirmed'
  | 'auto_confirmed'
  | 'disputed';

export type CompletionFields = {
  status: string | null; // legacy event_vendors.status (delivered/complete = legacy unlock)
  completion_status: CompletionStatus | string | null;
  service_marked_complete_at: string | null;
  customer_confirmed_received_at: string | null;
  /**
   * The supplier took part in this booking (or it has no shop at all) — what lets the event date alone complete it.
   * Filled by `withSupplierPart` (lib/supplier-took-part.ts); required so no caller can leave it out.
   */
  supplier_took_part: boolean;
};

/** Where the handshake stands, from the COUPLE's point of view. */
export type ReviewState = 'reviewable' | 'awaiting_confirm' | 'disputed' | 'awaiting_vendor';

const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * Customer auto-confirm after the vendor marks complete.
 *
 * EXPORTED 2026-09-22 (CTRL-B2 build 3) so `lib/admin/app-performance-stats.ts`
 * can derive "complete" from the SAME number this screen does. It used to
 * filter on `completion_status = 'auto_confirmed'`, a literal with no writer
 * anywhere, and therefore under-counted every auto-confirmed completion.
 */
export const M_CONFIRM_DAYS = 7;
const N_COMPLETE_DAYS = 30; // vendor auto-complete after the event (anti-gaming)

function olderThan(iso: string | null, days: number, now: number): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) && now >= t + days * DAY_MS;
}

export type CompletionEvent = { event_date?: string | null; event_date_precision?: string | null; event_end_date?: string | null };

/** The columns every caller of {@link completionDay} must select. */
export const COMPLETION_EVENT_COLUMNS = 'event_date, event_date_precision, event_end_date' as const;

/**
 * 📅 THE DAY A COMPLETION COUNTS FROM: the last day the event can still be (a month → its last day), or its end date when
 * that is later. Null with no date. The database counts the same way (`host_review_booking_is_complete`).
 */
export function completionDay(event: CompletionEvent | null | undefined): string | null {
  const last = lastPossibleEventDay(event?.event_date, event?.event_date_precision);
  if (!last) return null;
  const end = event?.event_end_date?.slice(0, 10) ?? null;
  return end && end > last ? end : last;
}

/** 🕰 The event's LAST day is before the cutoff's day. No date → false. */
export function lastDayIsBefore(event: CompletionEvent | null | undefined, cutoffIso: string): boolean {
  const last = completionDay(event);
  return last !== null && last < cutoffIso.slice(0, 10);
}

/** The event (its `completionDay`) is N=30 days past, so the date alone may complete a booking (once the supplier took part). */
export function eventDateCompletes(eventDate: string | null | undefined, now: number = Date.now()): boolean {
  return eventDate ? olderThan(eventDate, N_COMPLETE_DAYS, now) : false;
}

/**
 * Resolve the couple-facing handshake state. `eventDate` (`completionDay` of the event)
 * drives the N=30d auto-complete, which counts only once the supplier took
 * part; `now` is injected for determinism/testability.
 */
export function reviewState(
  c: CompletionFields,
  eventDate: string | null | undefined,
  now: number = Date.now(),
): ReviewState {
  if (c.completion_status === 'disputed') return 'disputed';

  const confirmed =
    Boolean(c.customer_confirmed_received_at) ||
    c.completion_status === 'confirmed' ||
    c.completion_status === 'auto_confirmed' ||
    c.status === 'delivered' ||
    c.status === 'complete' ||
    olderThan(c.service_marked_complete_at, M_CONFIRM_DAYS, now) ||
    (c.supplier_took_part && eventDateCompletes(eventDate, now));
  if (confirmed) return 'reviewable';

  // Vendor has marked complete, the couple hasn't confirmed yet, and it's < M days.
  if (c.service_marked_complete_at) return 'awaiting_confirm';

  return 'awaiting_vendor';
}

/** True once the couple can leave a review (matches the INSERT RLS gate). */
export function isReviewable(
  c: CompletionFields,
  eventDate: string | null | undefined,
  now: number = Date.now(),
): boolean {
  return reviewState(c, eventDate, now) === 'reviewable';
}
