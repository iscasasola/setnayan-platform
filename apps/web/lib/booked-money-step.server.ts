/**
 * THE NEXT MONEY STEP, READ — the I/O half of `moneyStep`
 * (lib/accepted-quote-terms.ts, the pure rule its test executes).
 *
 * One read shape for every surface that shows a booked supplier's money: the
 * couple's "Amount to pay" card, both ends of the chat quote card, the public
 * proposal page. Three reads, each kept apart from "none":
 *   • the booking row (status + deposit markers) — refused → step 'unknown';
 *   • the accepted quote (`ACCEPTED_QUOTE_SELECT`) — refused → no terms, and
 *     `termsUnreadable` says so (the minimum is still enforced server-side by
 *     `recordDeposit`, which fails closed on its own read);
 *   • the ledger — refused → `ledger: null`, never ₱0.
 *
 * The caller chooses the client: the couple's own RLS client on couple pages;
 * the admin client on supplier pages ONLY after the page has proven the
 * supplier owns this booking (a supplier holds no `event_vendors` RLS).
 */
import 'server-only';
import { BOOKING_ENDS_EMBED, bookingEnded, type BookedByPaymentRow } from '@/lib/booked-by-payment';
import { firstPaymentRecordedAt } from '@/lib/first-payment-once';
import { depositProofDisplayUrl } from '@/lib/deposit-proof.server';
import { knownEventDay } from '@/lib/event-date-words';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ACCEPTED_QUOTE_SELECT,
  acceptedQuoteTerms,
  moneyStep,
  nextQuoteInstallment,
  quoteTermsNow,
  withAgreedDueDates,
  type AgreedPlanDates,
  type AcceptedQuoteRow,
  type AcceptedQuoteTerms,
  type MoneyStep,
} from './accepted-quote-terms';
import { agreedTotalNow } from './agreed-total-and-its-changes';
import { readOneBookingMoney } from './event-vendor-money';
import { paymentHistory, type PaymentHistory, type PaymentLedgerRow } from './payment-history';
import { manilaToday } from './std-views';
import { nextPaymentAsk, type AskPayment, type AskRow, type PaymentAsked } from './next-payment-ask';
import { CONFIRMED_VENDOR_STATUSES } from './events';
import { MAIN_LINE_FACTS, mainLineOf, type PackagePart } from './package-part';
import { readPackageParts } from './package-part.server';
import { readRegisteredAfter } from './registered-after';
import { readAsks, withAsks } from '@/lib/asked-estimates';
import { givenBackPhp, keptCentavos, type GivenBack } from '@/lib/refunds-taken-off';
import type { StepperInstallment } from '@/lib/vendor-service-payment-schedules';
import { refundsTakenOff } from '@/lib/refunds-taken-off-read';
import { readLinePayments } from '@/lib/package-line-payments';
import { bookingDayHeld } from '@/lib/schedule-pools';
import { createAdminClient } from './supabase/admin';

export type BookedMoney = {
  step: MoneyStep;
  terms: AcceptedQuoteTerms | null;
  termsUnreadable: boolean;
  /** The due dates both sides agreed to at booking, already in `terms`; for a caller holding terms of its own. */
  agreedDates: AgreedPlanDates;
  /** `event_vendors.vendor_id` — the booking the actions post against. */
  eventVendorId: string | null;
  /** The booking's deposit markers, for the card that renders them. null = unread. */
  deposit: {
    recordedAt: string | null;
    acknowledgedAt: string | null;
    declinedAt: string | null;
    declineReason: string | null;
    /** 📅 A live seat in the shop's calendar holds this booking's day. False when it does not, or could not be read: only a day that IS held is said to be. */
    dayHeld: boolean;
    /** 📅 The couple chose a day, so there is one to hold. A read that failed says yes: the words stay as they were. */
    dayChosen: boolean;
    /**
     * The couple's receipt as a SHORT-LIVED SIGNED LINK, or null.
     *
     * 🔒 SIGNED HERE, NOT HANDED ON RAW. The first draft of this returned the
     * stored `r2://` ref and let each caller sign it — and
     * `lib/deposit-proofs-are-private.test.ts` refused it, correctly: its
     * invariant is that a file which READS `deposit_proof_url` is the file that
     * passes it through `depositProofDisplayUrl`. Two callers signing for
     * themselves is two chances to forget, and forgetting means either no
     * receipt or a raw ref in an `<img src>`. So the one read signs once,
     * scoped to its own `eventId`, and nobody downstream can get it wrong.
     *
     * null for: no receipt, a value that fails the event's own folder policy,
     * or an unavailable signer. Fail-soft by construction — this function's
     * whole job is the money STEP, and a receipt must never cost a caller that.
     */
    proofUrl: string | null;
  } | null;
  /**
   * The ledger row that IS the first payment (`is_deposit_record`), still
   * unconfirmed — what the supplier's "Confirm" posts (`confirmVendorPayment`,
   * which acknowledges the deposit through `confirm_vendor_payment`). null = none.
   */
  firstPaymentRowId: string | null;
  /**
   * WHAT HAS ALREADY BEEN PAID, for whichever end asked (`args.viewer`).
   * A refused ledger read is `{ state: 'unreadable' }` — never 'none', never
   * ₱0. null only when there is no booking to have a ledger.
   */
  history: PaymentHistory | null;
  /** For the hosts, while a payment is due and no quote names its amount: what is still to pay of what the shop asked for. */
  asked: PaymentAsked | null;
  /** The payments an ask can be paid by: all but those the shop said never arrived. null = the ledger was not read. */
  counted: AskPayment[] | null;
};

const NONE = { agreedDates: null, deposit: null, firstPaymentRowId: null, history: null, asked: null, counted: null } as const;

const CONFIRMED = new Set<string>(CONFIRMED_VENDOR_STATUSES as readonly string[]);

export async function readBookedMoney(
  db: SupabaseClient,
  args: {
    eventId: string;
    /** Either the booking id, or the supplier's profile id on this event. */
    eventVendorId?: string | null;
    vendorProfileId?: string | null;
    eventDate?: string | null;
    /** Which end is reading — it decides the history's wording only. */
    viewer?: 'couple' | 'vendor';
    /** The OTHER party's name, for the history's sentences. */
    otherName?: string | null;
  },
): Promise<BookedMoney> {
  const viewer = args.viewer ?? 'couple';
  const otherName = args.otherName?.trim() || (viewer === 'couple' ? 'your supplier' : 'the couple');
  let bookingQuery = db
    .from('event_vendors')
    .select(
      `vendor_id, marketplace_vendor_id, deposit_recorded_at, deposit_acknowledged_at, deposit_declined_at, deposit_decline_reason, deposit_proof_url, event_vendor_package_id, ${BOOKING_ENDS_EMBED}, ${MAIN_LINE_FACTS}`,
    )
    .eq('event_id', args.eventId);
  if (args.eventVendorId) bookingQuery = bookingQuery.eq('vendor_id', args.eventVendorId);
  else if (args.vendorProfileId) bookingQuery = bookingQuery.eq('marketplace_vendor_id', args.vendorProfileId);
  else return { step: { kind: 'not_booked' }, terms: null, termsUnreadable: false, eventVendorId: null, ...NONE };

  const { data: bookingRows, error: bookingErr } = await bookingQuery
    // The main lines first, so a package of many lines never pushes its own out.
    .order('package_role', { ascending: true, nullsFirst: true })
    .order('created_at', { ascending: false })
    .limit(50);
  if (bookingErr) {
    console.error('[readBookedMoney] booking read refused', bookingErr.message, { event_id: args.eventId });
    return { step: { kind: 'unknown' }, terms: null, termsUnreadable: false, eventVendorId: args.eventVendorId ?? null, ...NONE };
  }
  const rows = (bookingRows ?? []) as {
    vendor_id: string;
    status: string | null;
    marketplace_vendor_id: string | null;
    deposit_recorded_at: string | null;
    deposit_acknowledged_at: string | null;
    deposit_declined_at: string | null;
    deposit_decline_reason: string | null;
    deposit_proof_url: string | null;
    package_role: string | null;
    event_vendor_package_id: string | null;
    archived_at: string | null;
    created_at: string | null;
    booking_ends?: BookedByPaymentRow['booking_ends'];
    date_answers?: BookedByPaymentRow['date_answers'];
  }[];
  // A supplier can sit on one event twice (two categories, or a package and its lines): `mainLineOf` says which.
  const booking = mainLineOf(rows);
  if (!booking) {
    return { step: { kind: 'not_booked' }, terms: null, termsUnreadable: false, eventVendorId: null, ...NONE };
  }

  let terms: AcceptedQuoteTerms | null = null;
  let termsUnreadable = false;
  const booked = CONFIRMED.has(booking.status ?? '');
  // ⚡ The accepted quote and the ledger each need only the booking — asked together (speed pass 2026-11-14; was one
  // after the other). Each keeps its own refusal branch below, unchanged.
  const [quoteRead, { data: payRows, error: payErr }, registered, parts, fromLines, dayHeld, now, agreedDates, dayChosen] = await Promise.all([
    booking.marketplace_vendor_id
      ? db
          .from('vendor_proposals')
          .select(ACCEPTED_QUOTE_SELECT)
          .eq('event_id', args.eventId)
          .eq('vendor_profile_id', booking.marketplace_vendor_id)
          .eq('status', 'accepted')
          .limit(1)
      : Promise.resolve(null),
    db
      .from('event_vendor_payments')
      .select(
        'payment_id, vendor_id, amount_php, is_deposit_record, vendor_confirmed_at, paid_at, method, payment_refused_at, vendor_confirmed_by, payment_refused_by_user_id, created_at',
      )
      .eq('event_id', args.eventId)
      .eq('vendor_id', booking.vendor_id)
      .order('paid_at', { ascending: true }),
    readRegisteredAfter(db, { vendorIds: [booking.vendor_id] }),
    // Only a covered row can be part of one. The row above is already this reader's own.
    booking.package_role === 'covered' ? readPackageParts(createAdminClient(), { vendorIds: [booking.vendor_id] }) : new Map<string, PackagePart>(),
    // 📦 What was logged on the lines its package covers counts here.
    readLinePayments<PaymentLedgerRow & { vendor_id: string; created_at: string }>(db, booking, 'payment_id, amount_php, paid_at, method, created_at'),
    // The booking above is already this reader's own; a coordinator's session reads no seats.
    booking.deposit_recorded_at
      ? (async () => bookingDayHeld(createAdminClient(), { eventId: args.eventId, eventVendorId: booking.vendor_id, packageBookingId: booking.event_vendor_package_id }))().catch((e) => {
          // Whether the day is held is one word on this page: it never takes the payments away with it.
          console.error('[readBookedMoney] the day could not be asked', booking.vendor_id, e);
          return false;
        })
      : false,
    booked && booking.marketplace_vendor_id ? readAgreedNow(db, args.eventId, booking.vendor_id) : null,
    booked && booking.marketplace_vendor_id ? readAgreedDates(db, args.eventId, booking.vendor_id) : null,
    booking.deposit_recorded_at ? true : hasChosenDay(db, args.eventId),
  ]);
  if (quoteRead) {
    const { data: quoteRows, error: quoteErr } = quoteRead;
    if (quoteErr) {
      console.error('[readBookedMoney] accepted-quote read refused', quoteErr.message, { event_id: args.eventId });
      termsUnreadable = true;
    } else {
      terms = acceptedQuoteTerms((quoteRows ?? []) as AcceptedQuoteRow[], args.eventDate ?? null);
      // 📅 Booked: the days are the plan's, which stayed when the event moved.
      if (terms) terms = withAgreedDueDates(terms, agreedDates);
    }
  }

  // 💸 What the shop gave back is not paid any more.
  const kept = payErr ? null : await refundsTakenOff((payRows ?? []) as (PaymentLedgerRow & { payment_id: string; vendor_id: string; is_deposit_record: boolean | null; vendor_confirmed_at: string | null; created_at: string })[]);
  const backCentavos = Math.round(givenBackPhp([...(kept ?? []), ...(fromLines ?? [])]) * 100);
  let ledger: { count: number; paidCentavos: number; recordedFirstCentavos: number | null } | null = null;
  let firstPaymentRowId: string | null = null;
  let counted: AskPayment[] | null = null;
  // 🔑 A REFUSED READ IS NOT AN EMPTY LEDGER. `rowsOrNull` stays null on
  // `payErr`, so the history renders "we couldn't load your payments" and
  // never the "no payments recorded yet" sentence.
  let historyRows: PaymentLedgerRow[] | null = null;
  if (payErr || kept === null || fromLines === null) {
    console.error('[readBookedMoney] ledger read refused', payErr?.message ?? 'its refunds, or the lines of the package', { event_id: args.eventId });
  } else {
    const pays = kept;
    // 🚫 The first payment's "Not received" stands on the BOOKING (`deposit_declined_at`), never on its row: the history is
    // told, or it goes on reading "Awaiting their confirmation" under "Hasn't reached them" (walk, 24 Dec 2026).
    historyRows = [...pays, ...fromLines].sort((a, b) => (a.paid_at ?? '').localeCompare(b.paid_at ?? '')).map((p) =>
      p.is_deposit_record === true && !p.vendor_confirmed_at && booking.deposit_declined_at
        ? { ...p, payment_refused_at: p.payment_refused_at ?? booking.deposit_declined_at }
        : p,
    );
    const c = (v: number | string | null) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.round(n * 100) : 0;
    };
    counted = [...pays, ...fromLines]
      .filter((p) => !p.payment_refused_at && !(p.is_deposit_record === true && !p.vendor_confirmed_at && booking.deposit_declined_at))
      .map((p) => ({ amountCentavos: c(p.amount_php), loggedAt: p.created_at }));
    const first = pays.filter((p) => p.is_deposit_record === true);
    firstPaymentRowId = first.find((p) => !p.vendor_confirmed_at)?.payment_id ?? null;
    ledger = {
      // 🚫 Nor is it money already logged: after "Not received" and a new booking, the first payment is asked for again.
      // The two saves (`recordDeposit`, the payments log) leave it out the same way.
      count: pays.filter((p) => !p.payment_refused_at).length,
      // 🚫 A payment the shop says never arrived pays for nothing: the instalment it was for is still the next one.
      paidCentavos: [...pays, ...fromLines].reduce((sum, p) => sum + (p.payment_refused_at ? 0 : c(p.amount_php)), 0) - backCentavos,
      recordedFirstCentavos: first.length > 0 ? first.reduce((s, p) => s + c(p.amount_php), 0) : null,
    };
  }

  // 💳 A mark with no payment behind it is not a recorded payment: the first one is asked for again.
  const recordedAt = firstPaymentRecordedAt(
    { recordedAt: booking.deposit_recorded_at, acknowledgedAt: booking.deposit_acknowledged_at, declinedAt: booking.deposit_declined_at },
    ledger === null ? 'unread' : ledger.recordedFirstCentavos !== null,
  );

  // 🤝 THE TOTAL IS WHAT THEY AGREED LAST: an accepted change moves it here as it does on the Budget and in the plan.
  // Unread, it is not said, and nothing after the first payment is called due or paid in full.
  const totalUnread = now?.unread === true;
  if (terms && now && !now.unread) {
    const php = agreedTotalNow(now.pricePhp ?? terms.totalCentavos / 100, now.changes);
    // How a change was spread over the plan is by what was paid (`lib/plan-payments.ts`), so a refund does not move it.
    if (php !== null) terms = quoteTermsNow(terms, Math.round(php * 100), ledger ? ledger.paidCentavos + backCentavos : null);
  }
  const reopened = ledger && kept ? await reopenedNext(db, booking.vendor_id, terms, ledger.paidCentavos, [...kept, ...(fromLines ?? [])]) : null;
  const step: MoneyStep =
    registered === null || parts === null ? { kind: 'unknown' } : moneyStep({
      notTracked: registered.has(booking.vendor_id),
      part: parts.get(booking.vendor_id) ?? null,
      ofPackage: booking.package_role === 'anchor',
      terms,
      // ✍️ No shop to say yes: a payment the hosts logged books them (`lib/booked-by-payment.ts`).
      booked: booked || (!booking.marketplace_vendor_id && (ledger?.count ?? 0) > 0 && !bookingEnded(booking)),
      // TODAY IN MANILA — the one clock that decides "not due yet". Never
      // `new Date()` on a due-date string: that is midnight UTC, the day
      // before in Manila.
      today: manilaToday(),
      deposit: {
        // ✍️ No shop to confirm the first payment: once it is logged, the next one follows.
        recordedAt: booking.marketplace_vendor_id || booking.deposit_declined_at ? recordedAt : null,
        acknowledgedAt: booking.deposit_acknowledged_at,
        declinedAt: booking.deposit_declined_at,
      },
      ledger,
      reopened,
    });

  return {
    // Whether it is asked for at all, or when, could not be read: nothing is asked.
    step: (totalUnread || agreedDates === 'unread') && terms && (step.kind === 'installment_due' || step.kind === 'installment_not_due_yet' || step.kind === 'paid_in_full') ? { kind: 'unknown' } : step,
    history: paymentHistory({
      rowsOrNull: historyRows,
      totalCentavos: totalUnread ? null : (terms?.totalCentavos ?? null),
      viewer,
      otherName,
      shopPeople: viewer === 'vendor' && historyRows?.length ? await shopNames(booking.marketplace_vendor_id) : undefined,
      supplierConfirms: Boolean(booking.marketplace_vendor_id),
    }),
    terms,
    termsUnreadable,
    agreedDates,
    eventVendorId: booking.vendor_id,
    deposit: {
      recordedAt,
      acknowledgedAt: booking.deposit_acknowledged_at,
      declinedAt: booking.deposit_declined_at,
      declineReason: booking.deposit_decline_reason,
      dayHeld,
      dayChosen,
      proofUrl: await depositProofDisplayUrl(booking.deposit_proof_url, args.eventId).catch(
        () => null,
      ),
    },
    firstPaymentRowId,
    asked:
      viewer === 'couple' && counted && (step.kind === 'first_payment_due' || step.kind === 'installment_due') && step.amountCentavos === null
        ? await readAsked(db, booking.vendor_id, counted)
        : null,
    counted,
  };
}

/** The open asks of one booking. A read that failed names no amount, as before; the page's own list says it was not read. */
async function readAsked(db: SupabaseClient, vendorId: string, counted: AskPayment[]): Promise<PaymentAsked | null> {
  const { data, error } = await db.from('vendor_payment_asks').select('ask_id, amount_php, due_date, created_at').eq('event_vendor_id', vendorId).eq('status', 'open').limit(50);
  if (error) {
    console.error('[readBookedMoney] the open asks were refused', error.message, { vendor_id: vendorId });
    return null;
  }
  return nextPaymentAsk((data ?? []) as AskRow[], counted);
}

/** The shop's people by name, for "Confirmed by …". Asked only for the supplier's end. Unread = nobody is named. */
async function shopNames(vendorProfileId: string | null): Promise<ReadonlyMap<string, string>> {
  if (!vendorProfileId) return new Map();
  try {
    const admin = createAdminClient();
    const [shop, team] = await Promise.all([
      admin.from('vendor_profiles').select('user_id').eq('vendor_profile_id', vendorProfileId).maybeSingle(),
      admin.from('vendor_team_members').select('user_id').eq('vendor_profile_id', vendorProfileId),
    ]);
    const ids = [(shop.data as { user_id: string | null } | null)?.user_id, ...((team.data ?? []) as { user_id: string | null }[]).map((t) => t.user_id)].filter((id): id is string => Boolean(id));
    if (ids.length === 0) return new Map();
    const { data } = await admin.from('users').select('user_id, display_name').in('user_id', [...new Set(ids)]);
    return new Map(((data ?? []) as { user_id: string; display_name: string | null }[]).flatMap((u) => (u.display_name?.trim() ? [[u.user_id, u.display_name.trim()] as const] : [])));
  } catch {
    return new Map();
  }
}

/** Has this event a day, not only a month? */
async function hasChosenDay(db: SupabaseClient, eventId: string): Promise<boolean> {
  try {
    const { data, error } = await db.from('events').select('event_date, event_date_precision').eq('event_id', eventId).maybeSingle();
    if (error) {
      console.error('[readBookedMoney] the event day could not be read', error.message, { event_id: eventId });
      return true;
    }
    return data ? knownEventDay(data.event_date, data.event_date_precision) !== null : true;
  } catch (e) {
    console.error('[readBookedMoney] the event day could not be read', eventId, e);
    return true;
  }
}

/**
 * The next payment, when it is open again only because the shop gave the money back (`lib/refunds-taken-off.ts`), and the
 * day the shop has asked for it since. Null = it was never paid, so its own day stands.
 */
async function reopenedNext(
  db: SupabaseClient,
  bookingId: string,
  terms: AcceptedQuoteTerms | null,
  paidCentavos: number,
  payments: readonly (GivenBack & { amount_php: number | string | null; created_at?: string | null; vendor_confirmed_at?: string | null; payment_refused_at?: string | null })[],
): Promise<{ asked: boolean; dayISO: string | null } | null> {
  const since = payments.find((p) => p.before_refund)?.before_refund?.at;
  const next = since ? nextQuoteInstallment(terms, paidCentavos) : null;
  if (!since || !next) return null;
  const before = payments.reduce((sum, p) => sum + (p.before_refund ? Math.round(p.before_refund.php * 100) : p.vendor_confirmed_at ? keptCentavos(p) : 0), 0);
  if (before < next.throughCentavos) return null;
  const step: StepperInstallment = {
    seq: 0, label: next.label, amount_php: next.rowCentavos / 100, received_php: (next.rowCentavos - next.amountCentavos) / 100,
    amount_kind: 'fixed', percent_bps: null, due_date: null, state: 'due', to_agree_since: since,
  };
  const asks = (await readAsks(db, [bookingId])).get(bookingId) ?? [];
  const logged = payments.map((p) => ({ schedule_instance_seq: null, amount_php: p.amount_php, vendor_confirmed: Boolean(p.vendor_confirmed_at), refused: Boolean(p.payment_refused_at), ...(p.created_at ? { logged_at: p.created_at } : {}) }));
  const now = withAsks([step], asks, logged)[0]!;
  return { asked: now.asked === true, dayISO: now.due_date };
}

/** The saved plan's payments and their days. An estimated plan (nobody agreed to it) has none to keep. */
async function readAgreedDates(db: SupabaseClient, eventId: string, vendorId: string): Promise<AgreedPlanDates> {
  const { data, error } = await db
    .from('event_vendor_payment_plan')
    .select('instances_json, is_default_seeded')
    .eq('event_id', eventId)
    .eq('event_vendor_id', vendorId)
    .limit(1);
  if (error) {
    console.error('[readBookedMoney] the agreed due dates were refused', error.message, { event_id: eventId });
    return 'unread';
  }
  const plan = ((data ?? []) as { instances_json: unknown; is_default_seeded: boolean | null }[])[0];
  if (!plan || plan.is_default_seeded || !Array.isArray(plan.instances_json)) return null;
  return (plan.instances_json as { seq?: number; label?: string | null; due_date?: string | null }[])
    .slice()
    .sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0))
    .map((i) => ({ label: i.label ?? '', due_date: i.due_date ?? null }));
}

/** The booking's price and the changes accepted on it. `pricePhp` null = this viewer is not shown it; the quote's stands. */
async function readAgreedNow(db: SupabaseClient, eventId: string, vendorId: string) {
  const [price, lines] = await Promise.all([
    readOneBookingMoney(db, eventId, vendorId).catch((e: Error) => e),
    db
      .from('event_vendor_line_items')
      .select('amount_php, is_change_delta')
      .eq('vendor_id', vendorId)
      .eq('is_change_delta', true),
  ]);
  if (price instanceof Error || lines.error) {
    console.error('[readBookedMoney] agreed total read refused', price instanceof Error ? price.message : lines.error?.message, { event_id: eventId });
    return { unread: true as const };
  }
  return {
    unread: false as const,
    pricePhp: price.total_cost_php || null,
    changes: (lines.data ?? []) as { amount_php: number | string | null; is_change_delta: boolean | null }[],
  };
}
