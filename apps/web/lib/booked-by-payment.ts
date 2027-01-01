/**
 * booked-by-payment.ts — A SUPPLIER THE COUPLE ADDED BY HAND, WITH A RECORDED
 * PAYMENT, IS BOOKED. The one resolver.
 *
 * Owner, 2026-10-20 (DECISION_LOG "A CLAIMED SUPPLIER ARRIVES BOOKED IF PAID…"):
 * *"if the manual input has payment already, it is technically booked
 * already."* ⇒ its status reads Booked, before and after the supplier claims
 * the couple's link; with no payment it stays as the couple filed it.
 *
 * ── DERIVED, NEVER BACKFILLED ─────────────────────────────────────────────
 * Nothing rewrites a stored `event_vendors.status`. Every couple read that
 * draws a supplier's standing (Suppliers page · Budget · Home · the schedule)
 * passes its rows through `withBookedByPayment` at the LOAD, so the ~25 places
 * downstream that ask "is the status in the booked set?" all get the same
 * answer from the same rows — one decision, not 25 edits that can drift.
 * The stored value is kept on the row as `stored_status` for anyone who must
 * write against it. (The one write: when the couple APPROVES a claimed
 * supplier's access, `answer_claim_access_request` books the hand-added
 * record — paid or not since 13 Dec 2026, migration 20271386296117 — so the
 * server's booked-supplier reads serve its category and the day works.)
 *
 * ── WHO COUNTS AS "ADDED BY HAND" ─────────────────────────────────────────
 * A row with no shop (`marketplace_vendor_id` null), or a row carrying the
 * couple's own contact card (`manual_vendor_id`) — which a claim keeps when the
 * record links to, or merges onto, the shop's row. A supplier the couple found
 * on Setnayan is booked only through the lock handshake (the supplier agrees),
 * so a payment alone never books it.
 *
 * ── WHICH PAYMENTS COUNT ──────────────────────────────────────────────────
 * Any `event_vendor_payments` row the supplier has not refused
 * (`payment_refused_at`). A refused payment is a payment the supplier says
 * never reached them.
 *
 * ── A BOOKING THAT ENDED ──────────────────────────────────────────────────
 * Once the hosts and the shop ended a booking, or a new date released it, its payments stay on record (a first payment is often
 * not given back) and book nothing. Only a supplier with a shop can end one: with nobody to answer, the hosts delete the
 * payment first. Booked again = the stored status says so, as for everybody.
 *
 * PURE — no I/O. `the-claim-books-asks-and-schedules.test.ts` holds the wiring.
 */

import { isBookedStatus } from './booked-status';

/** The status a hand-added, paid supplier reads as — the first booked rung. */
export const BOOKED_BY_PAYMENT_STATUS = 'contracted' as const;

export type BookedByPaymentRow = {
  vendor_id: string;
  status: string | null;
  marketplace_vendor_id?: string | null;
  manual_vendor_id?: string | null;
  /** From {@link BOOKING_ENDS_EMBED}: what was asked about ending it, and the shop's answers to a new date. */
  booking_ends?: ReadonlyArray<{ state: string | null }> | null;
  date_answers?: ReadonlyArray<{ answer: string | null }> | null;
};

export type PaymentFact = {
  vendor_id: string;
  payment_refused_at?: string | null;
};

/** Hand-added: no shop yet, or the row still carries the couple's own contact card. */
export function isHandAdded(row: Pick<BookedByPaymentRow, 'marketplace_vendor_id' | 'manual_vendor_id'>): boolean {
  return !row.marketplace_vendor_id || !!row.manual_vendor_id;
}

/** The suppliers with at least one payment the supplier has not refused. */
export function paidSupplierIds(payments: ReadonlyArray<PaymentFact>): Set<string> {
  const ids = new Set<string>();
  for (const p of payments) if (p.vendor_id && !p.payment_refused_at) ids.add(p.vendor_id);
  return ids;
}

/** The hosts left a supplier who has no shop here (`hosts_leave_supplier`): nobody else could agree. */
export const HOSTS_LEFT = 'ended_by_hosts';

/**
 * What ends a booking: the closing words of `booking_end_asks`, and the answers to a new date in `event_date_change_answers`
 * ('ended' is the answer a booking's end gives to a question that was still open). The database's own rule has the same two lists.
 */
export const ENDED_STATES: readonly string[] = ['agreed', 'ended_by_setnayan', HOSTS_LEFT];
export const RELEASED_ANSWERS: readonly string[] = ['unlocked', 'dropped', 'ended'];

/** Did a booking of this supplier on this event end? */
export function bookingEnded(row: Pick<BookedByPaymentRow, 'booking_ends' | 'date_answers'>): boolean {
  return (row.booking_ends ?? []).some((e) => ENDED_STATES.includes(e.state ?? '')) || (row.date_answers ?? []).some((a) => RELEASED_ANSWERS.includes(a.answer ?? ''));
}

export type EndedFacts = Pick<BookedByPaymentRow, 'booking_ends' | 'date_answers'> & { status?: string | null };
/** A booking that ended and was not booked again since: its dates stay on record, and none of them is asked for. */
export const endedForNow = (row: EndedFacts): boolean => !isBookedStatus(row.status) && bookingEnded(row);

/** The hosts left them, and did not book them again since. One who has a shop here is no such supplier any more. */
export function hostsLeft(row: BookedByPaymentRow): boolean {
  return !row.marketplace_vendor_id && !isBookedStatus(row.status) && (row.booking_ends ?? []).some((e) => e.state === HOSTS_LEFT);
}

/** Is this supplier booked — by its status, or (hand-added) by a recorded payment? */
export function isBookedSupplier(row: BookedByPaymentRow, paid: ReadonlySet<string>): boolean {
  if (isBookedStatus(row.status)) return true;
  return isHandAdded(row) && paid.has(row.vendor_id) && !bookingEnded(row);
}

/** True only when the PAYMENT is what makes it booked (the stored status is not a booking). */
export function bookedByPaymentOnly(row: BookedByPaymentRow, paid: ReadonlySet<string>): boolean {
  return !isBookedStatus(row.status) && isBookedSupplier(row, paid);
}

/**
 * THE LOAD-TIME PASS. Returns the same rows, each paid hand-added supplier's
 * `status` read as booked and the stored value kept on `stored_status`.
 * Rows that are not affected come back unchanged (same object).
 */
export function withBookedByPayment<T extends BookedByPaymentRow>(
  rows: ReadonlyArray<T>,
  payments: ReadonlyArray<PaymentFact> | ReadonlySet<string>,
): Array<T & { stored_status?: T['status']; own_paid?: true; hosts_left?: true }> {
  const paid = payments instanceof Set ? (payments as ReadonlySet<string>) : paidSupplierIds(payments as ReadonlyArray<PaymentFact>);
  return rows.map((r) => {
    // They left them: whatever was paid, nothing is asked for.
    if (hostsLeft(r)) return { ...r, hosts_left: true as const };
    // No shop on Setnayan, and a payment is logged: nobody asks for its reservation fee again.
    const own = !r.marketplace_vendor_id && paid.has(r.vendor_id) ? { own_paid: true as const } : null;
    if (bookedByPaymentOnly(r, paid)) return { ...r, ...own, status: BOOKED_BY_PAYMENT_STATUS as unknown as T['status'], stored_status: r.status };
    return own ? { ...r, ...own } : r;
  });
}

/** The one word the schedule (and any small label) uses for a supplier's standing. */
export type SupplierStandingWord = 'Booked' | 'Shortlisted';
export function supplierStandingWord(row: BookedByPaymentRow, paid: ReadonlySet<string>): SupplierStandingWord {
  return isBookedSupplier(row, paid) ? 'Booked' : 'Shortlisted';
}

/** What ended a booking, read INSIDE an `event_vendors` select. Every read that asks the resolver carries it. */
export const BOOKING_ENDS_EMBED =
  'booking_ends:booking_end_asks!booking_end_asks_event_vendor_id_fkey(state),date_answers:event_date_change_answers!event_date_change_answers_event_vendor_id_fkey(answer)';

/**
 * The same payments, read INSIDE an `event_vendors` select (one round trip):
 * `select(\`…, ${BOOKED_BY_PAYMENT_EMBED}\`)` then `withEmbeddedPayments(rows)`.
 */
export const BOOKED_BY_PAYMENT_EMBED = `vendor_payments:event_vendor_payments!event_vendor_payments_event_vendor_fk(payment_refused_at),${BOOKING_ENDS_EMBED}`;

export function withEmbeddedPayments<
  T extends BookedByPaymentRow & { vendor_payments?: ReadonlyArray<{ payment_refused_at?: string | null }> | null },
>(rows: ReadonlyArray<T>): Array<T & { stored_status?: T['status'] }> {
  const paid = new Set<string>();
  for (const r of rows) if ((r.vendor_payments ?? []).some((p) => !p.payment_refused_at)) paid.add(r.vendor_id);
  return withBookedByPayment(rows, paid);
}

/* 🔗 THE EMBED NAMES ITS FOREIGN KEY (prod 2026-10-24: PGRST201 on Home's Suppliers tile, the schedule's suppliers and the
   dashboard decisions). `event_vendor_payments` has TWO keys to `event_vendors` — the event-scoped pair
   (`event_vendor_payments_event_vendor_fk`, event_id + vendor_id) and the bare `vendor_id` one — so an unnamed embed is
   ambiguous and PostgREST refuses the whole read. The event-scoped key is the right one: a payment belongs to this
   event's booking. Held by `booked-by-payment-names-its-key.test.ts`. */
