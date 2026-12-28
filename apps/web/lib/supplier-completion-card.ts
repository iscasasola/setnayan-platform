/**
 * What the supplier's "service complete" card says — one stage, from the same facts the couple's review gate reads.
 *
 * 🧾 THE CARD SAYS WHAT IS TRUE (supplier walk, 20 Dec 2026 — owner: "keep going… you do not ask decisions from me").
 * The card read only the stored columns, so it said "Waiting on the couple (auto-confirms after 7 days)" for ever: the
 * 7-day confirm is not written anywhere, it is DERIVED from elapsed time by `reviewState` (and by the database's own
 * `host_review_booking_is_complete`) — cron-free on purpose. And after the 30-day fallback opened the couple's review
 * it still said "Mark your service complete … then their review opens". The stage below is that same derivation, so
 * the card, the couple's review page and the database agree, and nothing new is written.
 *
 * 📅 NOT BEFORE THE DAY (owner, 20 Dec 2026, "whatever you recommend"): a service is marked complete from the event's
 * own day, the Manila day. The date is a civil DATE (`events.event_date`), compared as text with Manila's today. An
 * event with no date is not held back.
 *
 * Pure — no Supabase, no React. 🔒 lib/supplier-completion-card.test.ts
 */
import { completionDay, M_CONFIRM_DAYS, reviewState, type CompletionEvent, type CompletionFields } from '@/lib/completion-handshake';
import { lastPossibleEventDay } from '@/lib/event-date-words';

export type SupplierCompletionStage =
  /** The couple said they received everything. */
  | 'confirmed'
  /** The couple reported a problem. */
  | 'disputed'
  /** Marked, no answer within the window — confirmed by time; the review is open. */
  | 'auto_confirmed'
  /** Marked, and the review is already open for another reason (the 30-day fallback, or an older booking). */
  | 'marked_review_open'
  /** Marked, the couple has not answered yet, inside the window. */
  | 'waiting'
  /** Not marked, but the couple's review is already open (a month after the event). */
  | 'review_open'
  /** Not marked, and the event day has not come yet. */
  | 'before_day'
  /** Not marked, the day has come: the button. */
  | 'ready';

/** The civil day of an event date (`2026-12-18` or an ISO stamp), or null. */
function dayOf(eventDate: string | null | undefined): string | null {
  const day = (eventDate ?? '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

/** True while Manila's today is still before the event's day. No date → false (nothing to wait for). */
export function isBeforeEventDay(eventDate: string | null | undefined, manilaTodayIso: string): boolean {
  const day = dayOf(eventDate);
  return day !== null && manilaTodayIso < day;
}

/** The first day a service can be marked complete: the event day; with only a month known, the month's last day. */
export function markableFrom(event: CompletionEvent | null | undefined): string | null {
  return lastPossibleEventDay(event?.event_date, event?.event_date_precision);
}

export function supplierCompletionStage(
  c: CompletionFields,
  event: CompletionEvent | null | undefined,
  manilaTodayIso: string,
  now: number = Date.now(),
): SupplierCompletionStage {
  if (c.completion_status === 'disputed') return 'disputed';
  if (
    c.customer_confirmed_received_at ||
    c.completion_status === 'confirmed' ||
    c.completion_status === 'auto_confirmed'
  ) {
    return 'confirmed';
  }
  const reviewOpen = reviewState(c, completionDay(event), now) === 'reviewable';
  if (c.service_marked_complete_at) {
    if (!reviewOpen) return 'waiting';
    const t = Date.parse(c.service_marked_complete_at);
    const aged = Number.isFinite(t) && now >= t + M_CONFIRM_DAYS * 24 * 60 * 60 * 1000;
    return aged ? 'auto_confirmed' : 'marked_review_open';
  }
  if (reviewOpen) return 'review_open';
  return isBeforeEventDay(markableFrom(event), manilaTodayIso) ? 'before_day' : 'ready';
}

/** The words under "Marked complete." / beside the button — one sentence per stage. */
export const SUPPLIER_COMPLETION_WORDS = {
  waiting: `Waiting on the couple to confirm they received everything. If they don’t answer within ${M_CONFIRM_DAYS} days, their review opens anyway.`,
  auto_confirmed: `The couple didn’t answer within ${M_CONFIRM_DAYS} days, so it counts as received and their review is open.`,
  marked_review_open: 'The couple hasn’t confirmed yet, but their review is already open.',
  review_open: 'The couple’s review is already open. Mark your service complete to close this booking on your side.',
  before_day: 'You can mark it complete from the event day.',
} as const;

/**
 * The Event Hub's "Review the couple" tile — the SAME stage, in tile form (walk round 2, 20 Dec 2026).
 * The tile read only the stored columns, so past 7 days it still said "Awaiting couple · Waiting for them to confirm
 * delivery". `null` = the booking could not be read.
 */
export function supplierReviewTile(stage: SupplierCompletionStage | null): { value: string; sub: string; open: boolean } {
  switch (stage) {
    case null:
      return { value: 'Couldn’t load', sub: 'Try again in a moment', open: false };
    case 'disputed':
      return { value: 'On hold', sub: 'A dispute is open on this booking', open: false };
    case 'confirmed':
      return { value: 'Ready', sub: 'They’ve confirmed — reviews are open', open: true };
    case 'auto_confirmed':
    case 'marked_review_open':
    case 'review_open':
      return { value: 'Ready', sub: SUPPLIER_COMPLETION_WORDS[stage], open: true };
    case 'waiting':
      return { value: 'Awaiting couple', sub: SUPPLIER_COMPLETION_WORDS.waiting, open: false };
    case 'before_day':
      return { value: 'Not yet', sub: SUPPLIER_COMPLETION_WORDS.before_day, open: false };
    case 'ready':
      return { value: 'Not yet', sub: 'Opens once you mark complete', open: false };
  }
}
