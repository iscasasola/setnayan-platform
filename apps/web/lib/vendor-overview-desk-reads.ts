/**
 * vendor-overview-desk-reads.ts — the four ADMIN-scoped `event_vendors` reads
 * behind the Overview's answers desk, split out of `lib/vendor-overview.ts`
 * because that module is `server-only` and a test cannot import it.
 *
 *   · `readDepositsAwaitingAcknowledgement` — "Confirm the deposit" cards (money).
 *   · `readDeclinedDepositIds` — deposits the shop already answered "it never
 *     arrived", which leave the desk.
 *   · `readLockAgreementRequests` — "Agree to a booking" asks, each on a 7-day fuse.
 *   · `readDeletionRequests` — "a celebration you were paid for is being removed".
 *   · `readBookingsAwaitingCompletion` — "your event is over, mark it delivered",
 *     the starter motor of the whole after-the-event chain (CTRL-B2 build 1).
 *
 * ⚠ PAGED TO THE SERVER'S EXACT COUNT (`readAllPages`). Each was one un-ranged
 * SELECT, and PostgREST caps a response at 1,000 rows with `error: null` — so a
 * shop past a thousand rows silently lost the rest, and the rows it lost were
 * the OLDEST asks (the lock read is oldest-first) or the oldest deposits.
 *
 * 🔑 EVERY READ SAYS WHETHER IT FINISHED. `fetchLockAgreementRequests` used to
 * discard its error outright, so a refused read rendered the desk as "You're
 * all caught up" — byte-identical to a shop with nothing waiting. The caller
 * turns `complete: false` into a "couldn't load" line on the Overview.
 *
 * Every query orders on a unique tiebreaker (`vendor_id`) after its sort key, so
 * the range windows cannot skip or repeat a row between pages.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { readAllPages, readAllPagesOfEvents } from '@/lib/read-all-pages';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';

export type DeskRead<T> = { rows: T[]; error: string | null; complete: boolean };

const PAGE = 1000;

export type DepositAwaitingRow = {
  vendor_id: string;
  event_id: string;
  vendor_name: string | null;
  deposit_recorded_at: string;
  deposit_acknowledged_at: string | null;
  deposit_proof_url: string | null;
};

/** Deposits a couple recorded that this shop has not yet confirmed. */
/**
 * 🔒 THE COLUMN LIST IS THE CALLER'S. It names the couple's private receipt,
 * and `deposit-proofs-are-private.test.ts` holds every file that SELECTS that
 * column to showing it only through `depositProofDisplayUrl` — which is
 * server-only and lives with the caller (`lib/vendor-overview.ts`), not here.
 */
export async function readDepositsAwaitingAcknowledgement(
  admin: SupabaseClient,
  vendorProfileId: string,
  columns: string,
  /** Only these events are read (somebody who works their own clients). Left out = the whole shop. */
  events?: ReadonlySet<string> | null,
): Promise<DeskRead<DepositAwaitingRow>> {
  const read = await readAllPagesOfEvents(events, (part) => readAllPages(
    async (from, to) => {
      const asked = admin.from('event_vendors').select(columns, { count: 'exact' });
      const { data, error, count } = await (part ? asked.in('event_id', part) : asked)
        .eq('marketplace_vendor_id', vendorProfileId)
        .not('deposit_recorded_at', 'is', null)
        .is('deposit_acknowledged_at', null)
        // PR-I · §12.2 step 9. This feed hands its raw `vendor_id` straight to
        // `vendorAcknowledgeDeposit`, which moves MONEY — so it must never
        // offer a row that is not a sale: a `covered` cascade line carries ₱0
        // (the anchor is the money row), and an archived row is a
        // rejected/withdrawn booking. `resolveFeeAnchorRowId` is the backstop.
        .or('package_role.is.null,package_role.eq.anchor')
        .is('archived_at', null)
        .order('deposit_recorded_at', { ascending: false })
        .order('vendor_id', { ascending: true })
        .range(from, to);
      return { rows: data ?? null, error: error ? error.message : null, total: count };
    },
    { pageSize: PAGE },
  ));
  return { rows: read.rows as DepositAwaitingRow[], error: read.error, complete: read.complete };
}

export type LaterPaymentRow = {
  payment_id: string;
  event_id: string;
  amount_php: number | string | null;
  method: string | null;
  proof_r2_key: string | null;
  created_at: string;
};

type LaterPaymentBooking = { lock_agreed_at: string | null; deposit_acknowledged_at: string | null; source: string | null; created_at: string };

/**
 * Was the shop asked about this payment? Only one logged after it took the booking: its yes, its confirming of the first
 * payment, or the code it made itself. What a host typed on their own list before the shop claimed it was never a
 * question to the shop, and a claimed row carries none of the three.
 */
export function shopWasAskedAbout(paymentLoggedAt: string, booking: LaterPaymentBooking): boolean {
  const joined = booking.lock_agreed_at ?? booking.deposit_acknowledged_at ?? (booking.source === 'vendor_locked_qr' ? booking.created_at : null);
  return joined !== null && Date.parse(paymentLoggedAt) >= Date.parse(joined);
}

/**
 * Payments after the first one that a couple logged and this shop neither confirmed nor refused, oldest first. Only on a
 * booking that still stands: after a cancel the row goes back to the couple's list, and nobody is waiting for an answer.
 */
export async function readLaterPaymentsAwaiting(
  admin: SupabaseClient,
  vendorProfileId: string,
  /** Who may confirm a payment is the database's (`confirm_vendor_payment`); somebody who cannot is not asked. */
  mayConfirm: boolean,
  /** Only these events are read (somebody who works their own clients). Left out = the whole shop. */
  events?: ReadonlySet<string> | null,
): Promise<DeskRead<LaterPaymentRow>> {
  if (!mayConfirm) return { rows: [], error: null, complete: true };
  const read = await readAllPagesOfEvents(events, (part) => readAllPages(
    async (from, to) => {
      const asked = admin
        .from('event_vendor_payments')
        .select(
          'payment_id, event_id, amount_php, method, proof_r2_key, created_at, booking:event_vendors!event_vendor_payments_vendor_id_fkey!inner(marketplace_vendor_id, archived_at, status, lock_agreed_at, deposit_acknowledged_at, source, created_at)',
          { count: 'exact' },
        );
      const { data, error, count } = await (part ? asked.in('event_id', part) : asked)
        .eq('booking.marketplace_vendor_id', vendorProfileId)
        .is('booking.archived_at', null)
        .in('booking.status', [...BOOKED_EVENT_VENDOR_STATUSES])
        .eq('is_deposit_record', false)
        .is('vendor_confirmed_at', null)
        .is('payment_refused_at', null)
        .order('created_at', { ascending: true })
        .order('payment_id', { ascending: true })
        .range(from, to);
      return { rows: data ?? null, error: error ? error.message : null, total: count };
    },
    { pageSize: PAGE },
  ));
  const rows = (read.rows as unknown as Array<LaterPaymentRow & { booking: LaterPaymentBooking }>).filter((r) => shopWasAskedAbout(r.created_at, r.booking));
  return { rows, error: read.error, complete: read.complete };
}

export type ChangeOrderAskRow = {
  change_order_id: string;
  event_id: string;
  title: string | null;
  description: string | null;
  delta_amount_php: number | string;
  created_at: string;
};

/** Changes a couple proposed on a standing booking of this shop, still waiting for its yes or no, oldest first. */
export async function readChangeOrderAsks(admin: SupabaseClient, vendorProfileId: string): Promise<DeskRead<ChangeOrderAskRow>> {
  const read = await readAllPages(
    async (from, to) => {
      const { data, error, count } = await admin
        .from('vendor_change_orders')
        .select(
          'change_order_id, event_id, title, description, delta_amount_php, created_at, booking:event_vendors!vendor_change_orders_event_vendor_id_fkey!inner(marketplace_vendor_id, archived_at, status)',
          { count: 'exact' },
        )
        .eq('booking.marketplace_vendor_id', vendorProfileId)
        .is('booking.archived_at', null)
        .in('booking.status', [...BOOKED_EVENT_VENDOR_STATUSES])
        .eq('raised_by', 'couple')
        .eq('status', 'proposed')
        .not('event_id', 'is', null)
        .order('created_at', { ascending: true })
        .order('change_order_id', { ascending: true })
        .range(from, to);
      return { rows: data ?? null, error: error ? error.message : null, total: count };
    },
    { pageSize: PAGE },
  );
  return { rows: read.rows as unknown as ChangeOrderAskRow[], error: read.error, complete: read.complete };
}

export type BookingEndAskRow = { ask_id: string; event_id: string; asked_at: string; answer_until: string };

/** Asks by the hosts to end a paid booking that this shop can still answer, oldest first. Never the reason: it is read on the client's page. */
export async function readBookingEndAsks(admin: SupabaseClient, vendorProfileId: string): Promise<DeskRead<BookingEndAskRow>> {
  const read = await readAllPages(
    async (from, to) => {
      const { data, error, count } = await admin
        .from('booking_end_asks')
        .select('ask_id, event_id, asked_at, answer_until', { count: 'exact' })
        .eq('vendor_profile_id', vendorProfileId)
        .eq('asked_side', 'couple')
        .eq('state', 'open')
        .is('with_setnayan_at', null)
        .gt('answer_until', new Date().toISOString())
        .order('asked_at', { ascending: true })
        .order('ask_id', { ascending: true })
        .range(from, to);
      return { rows: data ?? null, error: error ? error.message : null, total: count };
    },
    { pageSize: PAGE },
  );
  return { rows: read.rows as unknown as BookingEndAskRow[], error: read.error, complete: read.complete };
}

export type OpenReportRow = { flag_id: string; event_id: string; flag_type: string; created_at: string };

/**
 * Reports the hosts sent Setnayan about a booking of this shop, not settled yet, oldest first. 🔒 Never `description`,
 * the evidence or the handler's notes: the hosts were told that the shop does not read what they wrote.
 */
export async function readOpenReports(admin: SupabaseClient, vendorProfileId: string): Promise<DeskRead<OpenReportRow>> {
  const read = await readAllPages(
    async (from, to) => {
      const { data, error, count } = await admin
        .from('force_majeure_flags')
        .select('flag_id, event_id, flag_type, created_at, booking:event_vendors!force_majeure_flags_event_vendor_id_fkey!inner(marketplace_vendor_id, archived_at)', { count: 'exact' })
        .eq('booking.marketplace_vendor_id', vendorProfileId)
        .is('booking.archived_at', null)
        .is('resolved_at', null)
        .order('created_at', { ascending: true })
        .order('flag_id', { ascending: true })
        .range(from, to);
      return { rows: data ?? null, error: error ? error.message : null, total: count };
    },
    { pageSize: PAGE },
  );
  return { rows: read.rows as unknown as OpenReportRow[], error: read.error, complete: read.complete };
}

export type OpenDeliveryReportRow = { dispute_id: string; event_id: string; category: string; created_at: string };

/**
 * What the hosts said was missing from a booking of this shop, while the report is open AND the booking still stands
 * reported: "It's sorted" and either of the team's answers takes it off Today. Their words are read on the client's page.
 */
export async function readOpenDeliveryReports(admin: SupabaseClient, vendorProfileId: string): Promise<DeskRead<OpenDeliveryReportRow>> {
  const read = await readAllPages(
    async (from, to) => {
      const { data, error, count } = await admin
        .from('vendor_disputes')
        .select('dispute_id, event_id, category, created_at, booking:event_vendors!vendor_disputes_event_vendor_id_fkey!inner(completion_status, completion_resolved_at, archived_at)', { count: 'exact' })
        .eq('vendor_profile_id', vendorProfileId)
        .eq('status', 'open')
        .not('event_id', 'is', null)
        .eq('booking.completion_status', 'disputed')
        .is('booking.completion_resolved_at', null)
        .is('booking.archived_at', null)
        .order('created_at', { ascending: true })
        .order('dispute_id', { ascending: true })
        .range(from, to);
      return { rows: data ?? null, error: error ? error.message : null, total: count };
    },
    { pageSize: PAGE },
  );
  return { rows: read.rows as unknown as OpenDeliveryReportRow[], error: read.error, complete: read.complete };
}

/**
 * Claims this shop already ANSWERED with "it never arrived". Its own read (not
 * a filter on the one above) so the answered set is a separate fact; an
 * incomplete read here would put an answered claim back on the desk, so it is
 * reported like the others rather than degraded to "none answered".
 */
export async function readDeclinedDepositIds(
  admin: SupabaseClient,
  vendorProfileId: string,
): Promise<{ ids: Set<string>; error: string | null; complete: boolean }> {
  const read = await readAllPages(
    async (from, to) => {
      const { data, error, count } = await admin
        .from('event_vendors')
        .select('vendor_id', { count: 'exact' })
        .eq('marketplace_vendor_id', vendorProfileId)
        .not('deposit_declined_at', 'is', null)
        .order('vendor_id', { ascending: true })
        .range(from, to);
      return { rows: data ?? null, error: error ? error.message : null, total: count };
    },
    { pageSize: PAGE },
  );
  const ids = new Set((read.rows as { vendor_id: string }[]).map((r) => r.vendor_id));
  return { ids, error: read.error, complete: read.complete };
}

export type LockAgreementRow = {
  vendor_id: string;
  event_id: string;
  lock_requested_at: string;
  lock_request_expires_at: string | null;
};

/** "Which couples asked this shop to agree to a booking?" — oldest first. */
export async function readLockAgreementRequests(
  admin: SupabaseClient,
  vendorProfileId: string,
): Promise<DeskRead<LockAgreementRow>> {
  const read = await readAllPages(
    async (from, to) => {
      const { data, error, count } = await admin
        .from('event_vendors')
        .select('vendor_id, event_id, lock_requested_at, lock_request_expires_at', {
          count: 'exact',
        })
        .eq('marketplace_vendor_id', vendorProfileId)
        .eq('lock_request_state', 'pending')
        // A confirmed row can carry a stale 'pending' marker — the printed
        // Locked-QR path promotes to deposit_paid without touching any lock_*
        // column — and an "agree?" card for a booking already paid is nonsense.
        .not('status', 'in', '("contracted","deposit_paid","delivered","complete")')
        // A covered cascade line carries no request of its own; only the anchor
        // is asked. An archived row is a withdrawn booking.
        .or('package_role.is.null,package_role.eq.anchor')
        .is('archived_at', null)
        .order('lock_requested_at', { ascending: true })
        .order('vendor_id', { ascending: true })
        .range(from, to);
      return { rows: data ?? null, error: error ? error.message : null, total: count };
    },
    { pageSize: PAGE },
  );
  return { rows: read.rows as LockAgreementRow[], error: read.error, complete: read.complete };
}

export type DeletionRequestRow = {
  vendor_id: string;
  event_id: string;
  delete_requested_at: string;
};

/**
 * Celebrations this shop was PAID for that the couple asked to remove. The lock
 * read's status floor is deliberately NOT copied — the ask goes precisely to
 * paid suppliers (see the docblock in `lib/vendor-overview.ts`).
 */
export async function readDeletionRequests(
  admin: SupabaseClient,
  vendorProfileId: string,
): Promise<DeskRead<DeletionRequestRow>> {
  const read = await readAllPages(
    async (from, to) => {
      const { data, error, count } = await admin
        .from('event_vendors')
        .select('vendor_id, event_id, delete_requested_at', { count: 'exact' })
        .eq('marketplace_vendor_id', vendorProfileId)
        .eq('delete_request_state', 'pending')
        .or('package_role.is.null,package_role.eq.anchor')
        .is('archived_at', null)
        .order('delete_requested_at', { ascending: true })
        .order('vendor_id', { ascending: true })
        .range(from, to);
      return { rows: data ?? null, error: error ? error.message : null, total: count };
    },
    { pageSize: PAGE },
  );
  return { rows: read.rows as DeletionRequestRow[], error: read.error, complete: read.complete };
}

export type CompletionAwaitingRow = {
  vendor_id: string;
  event_id: string;
  vendor_name: string | null;
  status: string | null;
  service_marked_complete_at: string | null;
};

/**
 * Bookings whose celebration has happened and which nobody has marked
 * delivered.
 *
 * ── WHY THIS READ DID NOT EXIST ────────────────────────────────────────────
 * `coupleConfirmReceived` requires `service_marked_complete_at`. Measured
 * 2026-09-22: **51 bookings, that column set on 0 of them, and `vendor_reviews`
 * empty.** No couple has ever been able to confirm delivery, so no review has
 * ever been possible, so no shop has a track record. Nothing anywhere asked a
 * supplier for the mark — there was no `mark_complete` kind on the desk at all.
 *
 * The DATE test is deliberately left to `needsCompletionMark` (pure, in
 * `answers-desk.ts`) rather than done in SQL: "the day after, in Manila" is the
 * part that can be got wrong, and a `.lt('event_date', today)` here would be a
 * second, silent copy of that rule computed in the server's timezone.
 * This query narrows to what is cheap and unambiguous — this shop, really
 * booked, not yet marked, not archived.
 */
export async function readBookingsAwaitingCompletion(
  admin: SupabaseClient,
  vendorProfileId: string,
): Promise<DeskRead<CompletionAwaitingRow>> {
  const read = await readAllPages(
    async (from, to) => {
      const { data, error, count } = await admin
        .from('event_vendors')
        .select('vendor_id, event_id, vendor_name, status, service_marked_complete_at', {
          count: 'exact',
        })
        .eq('marketplace_vendor_id', vendorProfileId)
        .is('service_marked_complete_at', null)
        .in('status', [...BOOKED_EVENT_VENDOR_STATUSES])
        // A `covered` cascade line is not a sale and did not work the day; an
        // archived row is a rejected or withdrawn booking. Same exclusions the
        // deposit read makes, for the same reason.
        .or('package_role.is.null,package_role.eq.anchor')
        .is('archived_at', null)
        .order('vendor_id', { ascending: true })
        .range(from, to);
      return { rows: data ?? null, error: error ? error.message : null, total: count };
    },
    { pageSize: PAGE },
  );
  return {
    rows: read.rows as CompletionAwaitingRow[],
    error: read.error,
    complete: read.complete,
  };
}

/**
 * 🗓 A DATE-CHANGE REQUEST THIS SHOP STILL OWES AN ANSWER ON (owner 2026-10-01,
 * "A CLASHING DATE GOES TO THE SUPPLIER IN CONFLICT") — Move to <date> · Unlock
 * my service. One row per request (a package's rows answer together), the
 * soonest deadline first. Only OPEN requests: a withdrawn or applied one is not
 * a question any more.
 */
export type DateChangeAskRow = {
  request_id: string;
  event_id: string;
  event_vendor_id: string;
  due_at: string;
  proposed_date: string;
  proposed_precision: string;
  from_date: string | null;
  from_precision: string | null;
  asked_at: string;
};

export async function readDateChangeAsks(
  admin: SupabaseClient,
  vendorProfileId: string,
): Promise<DeskRead<DateChangeAskRow>> {
  const read = await readAllPages(
    async (from, to) => {
      const { data, error, count } = await admin
        .from('event_date_change_answers')
        .select(
          'request_id, event_id, event_vendor_id, due_at, event_date_change_requests!inner(proposed_date, proposed_precision, from_date, from_precision, asked_at, state)',
          { count: 'exact' },
        )
        .eq('vendor_profile_id', vendorProfileId)
        .eq('answer', 'asked')
        .eq('event_date_change_requests.state', 'open')
        .order('due_at', { ascending: true })
        .order('event_vendor_id', { ascending: true })
        .range(from, to);
      return { rows: data ?? null, error: error ? error.message : null, total: count };
    },
    { pageSize: PAGE },
  );
  const seen = new Set<string>();
  const rows: DateChangeAskRow[] = [];
  for (const raw of read.rows as Array<Record<string, unknown>>) {
    const joined = raw.event_date_change_requests as Record<string, unknown> | Array<Record<string, unknown>> | null;
    const req = Array.isArray(joined) ? joined[0] : joined;
    const requestId = raw.request_id as string;
    if (!req || seen.has(requestId)) continue;
    seen.add(requestId);
    rows.push({
      request_id: requestId,
      event_id: raw.event_id as string,
      event_vendor_id: raw.event_vendor_id as string,
      due_at: raw.due_at as string,
      proposed_date: req.proposed_date as string,
      proposed_precision: req.proposed_precision as string,
      from_date: (req.from_date as string | null) ?? null,
      from_precision: (req.from_precision as string | null) ?? null,
      asked_at: req.asked_at as string,
    });
  }
  return { rows, error: read.error, complete: read.complete };
}
