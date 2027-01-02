/**
 * WHAT THE ACCEPTED QUOTE SAYS IS OWED — one pure rule, read by the couple's
 * booked card, the couple's "Record deposit" action and the supplier's client
 * page.
 *
 * ── THE DEFECT THIS CLOSES (owner, live as testnayan4, 2026-09-19) ──────────
 * "we have set how much is the downpayment but it did not show. it should
 * follow the amount requested and that means that is the minimum."
 *
 * The supplier's quote carried a frozen payment schedule
 * (`vendor_proposals.payment_schedule`, written by `lib/proposal-send.ts`):
 * First payment ₱3,350 on lock, then ₱13,400 fourteen days before the event.
 * The ONLY reader of that column was the public proposal page. The booked card
 * reads `event_vendor_payment_plan`, which is frozen from the supplier's
 * SERVICE template at lock — never from the quote — so a booking that locked
 * through a quote has no plan row and the card showed nothing: an empty
 * "Deposit amount paid" box with "e.g. 10000", no ₱3,350 anywhere, and a
 * LINE ITEMS panel saying the supplier "hasn't shared pricing yet" beside an
 * accepted quote with two priced lines. A request that renders identically to
 * no request.
 *
 * ── THE RULES ───────────────────────────────────────────────────────────────
 *   1. Only an ACCEPTED quote states terms. sent/viewed are offers; superseded,
 *      declined and expired are history. (One accepted quote per event ×
 *      supplier: `supersede_prior_vendor_proposals` retires the old one.)
 *   2. The first payment is the installment flagged `is_downpayment` (seq 0 by
 *      construction in `resolveSchedule`). It is the MINIMUM a recorded deposit
 *      may be — the couple may pay more, never less.
 *   3. No accepted quote, or a quote with no schedule → no minimum, and every
 *      surface keeps its old behaviour.
 *   4. With an accepted quote the quote IS the price: the couple's manual
 *      Costing editor (and its "Log as service price" bridge) does not render,
 *      and `updateVendorCosts` does not write the price columns.
 *
 * Pure: no I/O, never throws on malformed JSON. Executed by
 * `lib/accepted-quote-terms.test.ts`.
 */
import { quoteLineDetailWords, quoteLinePriceWords } from '@/lib/quote-line-price-words';
import { partOfPackageWords, type PackagePart } from './package-part';
import { REGISTERED_AFTER_LINE, WORKED_YOUR_EVENT_LINE } from './registered-after';
import {
  isResolvedSchedule,
  type InstallmentDue,
} from './proposal-payment-schedule';
import { replotAmounts } from './plan-replot';
import { DATES_SHOW_ONCE_CHOSEN } from './payment-day-waits';

/** The columns every reader selects — one list, so no reader drops the schedule. */
export const ACCEPTED_QUOTE_SELECT =
  'proposal_id, public_id, title, status, total_centavos, line_items, payment_schedule';

export type AcceptedQuoteRow = {
  proposal_id?: string | null;
  public_id?: string | null;
  title?: string | null;
  status: string | null;
  total_centavos: number | string | null;
  line_items: unknown;
  payment_schedule: unknown;
};

/** `noAmount`: what a line with no amount says in its place ("Included", "Complimentary" …) — never ₱0. Null when it has one. */
export type QuoteLine = { label: string; detail: string | null; amountCentavos: number; noAmount: string | null };

export type QuoteScheduleRow = {
  label: string;
  amountCentavos: number;
  due: InstallmentDue;
  offsetDays: number;
  isFirstPayment: boolean;
  /** "on lock" · "14 days before the event (Oct 3, 2026)" · "on the event day". */
  dueText: string;
  /** The calendar date alone ("Feb 27, 2027") when the event date is known, else null. */
  dueOn: string | null;
  /**
   * The same calendar day as 'YYYY-MM-DD', for COMPARING against today.
   * Compared as a STRING against `manilaToday()` — never build a `Date` from
   * it: `new Date('2027-02-27')` is midnight UTC, which is still the 26th in
   * Manila. null for an on-lock installment (nothing to compare: lock IS now)
   * and whenever the event date is unknown.
   */
  dueOnISO: string | null;
};

export type AcceptedQuoteTerms = {
  publicId: string | null;
  title: string | null;
  totalCentavos: number;
  lines: QuoteLine[];
  schedule: QuoteScheduleRow[];
  /** Said once when a payment waits for the event's day (`paymentWaits`); null otherwise. */
  datesWait: string | null;
  /** The requested first payment — the minimum a deposit may be. null = none requested. */
  firstPaymentCentavos: number | null;
};

const int = (v: unknown): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? n : 0;
};

/** ₱3,350, or −₱2,000 for money off — whole pesos when whole, else two decimals. */
export function pesoFromCentavos(centavos: number): string {
  const whole = centavos % 100 === 0;
  return `${centavos < 0 ? '−' : ''}₱${(Math.abs(centavos) / 100).toLocaleString('en-PH', {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function shortDate(d: Date): string {
  return d.toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/** When an installment is due, in words — with the calendar date when the event date is known. */
export function installmentDueText(
  due: InstallmentDue,
  offsetDays: number,
  eventDate: string | null | undefined,
): string {
  const at =
    typeof eventDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(eventDate)
      ? new Date(`${eventDate.slice(0, 10)}T00:00:00Z`)
      : null;
  const valid = at && !Number.isNaN(at.getTime()) ? at : null;
  if (due === 'before_event') {
    const d = Math.max(0, int(offsetDays));
    const words = `${d} day${d === 1 ? '' : 's'} before the event`;
    if (!valid) return words;
    const when = new Date(valid.getTime() - d * 86_400_000);
    return `${words} (${shortDate(when)})`;
  }
  if (due === 'on_event') return valid ? `on the event day (${shortDate(valid)})` : 'on the event day';
  return 'on booking';
}

/**
 * The calendar day an installment falls due, as 'YYYY-MM-DD' — the value a
 * screen compares against `manilaToday()` to answer "is this due yet?".
 * null = nothing to compare (on-lock, or no event date on file).
 */
export function installmentDueISO(
  due: InstallmentDue,
  offsetDays: number,
  eventDate: string | null | undefined,
): string | null {
  if (due === 'on_lock') return null;
  if (typeof eventDate !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(eventDate)) return null;
  const at = new Date(`${eventDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(at.getTime())) return null;
  const d = due === 'before_event' ? Math.max(0, int(offsetDays)) : 0;
  return new Date(at.getTime() - d * 86_400_000).toISOString().slice(0, 10);
}

/**
 * 🕰 The payments of a plan being made whose day has already passed, in one plain line for the maker, or null. Only a day
 * that can be worked out counts: "on booking" has none, and neither has a plan for an event with no date.
 */
export function passedPlanDaysLine(
  rows: readonly { due: InstallmentDue; offsetDays: number }[],
  eventDate: string | null | undefined,
  today: string,
): string | null {
  const passed = rows.filter((r) => {
    const day = installmentDueISO(r.due, r.offsetDays, eventDate);
    return day !== null && day < today;
  });
  if (passed.length === 0) return null;
  const days = [...new Set(passed.map((r) => installmentDueText(r.due, r.offsetDays, eventDate)))].join(' and ');
  return `The plan has a payment due ${days}. ${days.includes(' and ') ? 'Those days have' : 'That day has'} already passed.`;
}

/** Counted from the event's day, and that day is not chosen: it has a rule and no date, so it is never due or late. */
export function paymentWaits(row: { due: InstallmentDue; dueOnISO: string | null }): boolean {
  return row.due !== 'on_lock' && row.dueOnISO === null;
}

/** The calendar date an installment falls due, when the event date is known. */
export function installmentDueOn(
  due: InstallmentDue,
  offsetDays: number,
  eventDate: string | null | undefined,
): string | null {
  if (due === 'on_lock') return null;
  const at =
    typeof eventDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(eventDate)
      ? new Date(`${eventDate.slice(0, 10)}T00:00:00Z`)
      : null;
  if (!at || Number.isNaN(at.getTime())) return null;
  const d = due === 'before_event' ? Math.max(0, int(offsetDays)) : 0;
  return shortDate(new Date(at.getTime() - d * 86_400_000));
}

function readLines(raw: unknown): QuoteLine[] {
  if (!Array.isArray(raw)) return [];
  const out: QuoteLine[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as { label?: unknown; detail?: unknown; amount_centavos?: unknown };
    const label = typeof o.label === 'string' ? o.label.trim() : '';
    if (!label) continue;
    const detail = typeof o.detail === 'string' && o.detail.trim() ? o.detail.trim() : null;
    if (o.amount_centavos == null) {
      const line = { detail, amount_centavos: null };
      const noAmount = quoteLinePriceWords(line);
      out.push({ label, detail: detail === noAmount ? null : quoteLineDetailWords(line), amountCentavos: 0, noAmount });
      continue;
    }
    // A counter or a discount takes money off: its line keeps its sign, so the lines add up to the quote's total.
    out.push({ label, detail, amountCentavos: int(o.amount_centavos), noAmount: null });
  }
  return out;
}

/**
 * The terms of the accepted quote among `rows`, or null when none is accepted.
 * Rows of any other status are ignored — an offer is not an agreement.
 */
export function acceptedQuoteTerms(
  rows: readonly AcceptedQuoteRow[] | null | undefined,
  eventDate?: string | null,
): AcceptedQuoteTerms | null {
  const accepted = (rows ?? []).find((r) => r?.status === 'accepted');
  if (!accepted) return null;

  const schedule: QuoteScheduleRow[] = [];
  let firstPaymentCentavos: number | null = null;
  if (isResolvedSchedule(accepted.payment_schedule)) {
    const installments = [...accepted.payment_schedule.installments].sort(
      (a, b) => int(a.seq) - int(b.seq),
    );
    for (const i of installments) {
      const amount = Math.max(0, int(i.amount_centavos));
      const due: InstallmentDue =
        i.due === 'before_event' || i.due === 'on_event' ? i.due : 'on_lock';
      const isFirst = i.is_downpayment === true;
      schedule.push({
        label: String(i.label ?? '').trim() || (isFirst ? 'First payment' : 'Payment'),
        amountCentavos: amount,
        due,
        offsetDays: Math.max(0, int(i.offset_days)),
        isFirstPayment: isFirst,
        dueText: installmentDueText(due, int(i.offset_days), eventDate),
        dueOn: installmentDueOn(due, int(i.offset_days), eventDate),
        dueOnISO: installmentDueISO(due, int(i.offset_days), eventDate),
      });
      if (isFirst && firstPaymentCentavos === null && amount > 0) firstPaymentCentavos = amount;
    }
  }

  return {
    datesWait: schedule.some(paymentWaits) ? DATES_SHOW_ONCE_CHOSEN : null,
    publicId: accepted.public_id ?? null,
    title: accepted.title?.trim() || null,
    totalCentavos: Math.max(0, int(accepted.total_centavos)),
    lines: readLines(accepted.line_items),
    schedule,
    firstPaymentCentavos,
  };
}

/**
 * CHAT-24 (walk 16 Nov 2026) · the words after "Due" on a schedule row. A dated row whose day is already behind
 * `today` (Manila 'YYYY-MM-DD') read "Final balance · due 7 days before the event (Nov 2)" on Nov 16, before the first
 * payment was even made — a date in the past, said as if it were still ahead. The date is still named (it is the
 * supplier's own term); the row now says that the day has passed. `today` null = unknown → as written.
 * It does NOT say "so it is due now": which payment is due next is the pay plan's call (round 1 names the first
 * unpaid payment, in pay order, and flags dates that are out of order) — a passed Final balance is still paid LAST.
 * Controller audit 16 Nov: the two must not contradict each other.
 */
export function scheduleDueText(
  row: Pick<QuoteScheduleRow, 'dueText' | 'dueOnISO'>,
  today: string | null,
  booked = true,
): string {
  // R12 (walk 18 Nov 2026) · an UNBOOKED quote's row is a term, not a debt: "that day has already passed" told the
  // couple a payment was late on a quote nothing is owed on yet. Unbooked, the row reads as the quote wrote it.
  if (!booked) return row.dueText;
  if (row.dueOnISO && today && row.dueOnISO < today) return `${row.dueText} — that day has already passed`;
  return row.dueText;
}

/**
 * R12 (walk 18 Nov 2026) · the one visible sentence for an accepted quote that is NOT booked — the Budget's ₱0 owed,
 * said where the couple reads the schedule. ≤ 12 words (owner: ≤12-word lines). "book", never "lock".
 */
export const NOTHING_OWED_YET_LINE = 'Nothing is owed yet. Payments start once the booking is confirmed.';

/**
 * R12 · the couple's "Amount to pay" card on a row that is not booked (`moneyStep` → `not_booked`) and has no payment
 * logged: nothing is due, so the card shows the honest not-booked state — no amount, no Pay, no Record payment.
 * A payment already logged keeps its own record ("You logged"), exactly as before. Booked rows never reach here.
 */
export function nothingOwedYet(step: MoneyStep | null | undefined, recorded: boolean): boolean {
  return step?.kind === 'not_booked' && !recorded;
}

/**
 * R10 (walk 18 Nov 2026) · how the workspace frames an ACCEPTED quote's schedule.
 *
 * Accepting a quote is not a booking: `respond_vendor_proposal` writes the price and moves the row to
 * `shortlisted`; the booking is made when the supplier agrees to lock (`contracted`, CONFIRMED_VENDOR_STATUSES).
 * The Budget counts only booked suppliers (BA2, owner 2026-09-02: "no quotes here. we only add the finalized
 * budgets"), and `moneyStep` already answers `not_booked` — nothing to pay — for such a row. The Schedule section
 * was the one place on the sheet that drew the quote's dues as if owed ("Final balance ₱6,750 · that day has already
 * passed") while the Budget said Agreed ₱0 · Owed ₱0 · Booked 0. Unbooked, it now says so in its label and tip.
 */
export function quoteScheduleFrame(
  booked: boolean,
  supplierName: string,
): { label: string; tip: string; line: string | null } {
  if (booked) {
    return {
      label: 'Schedule',
      tip: `From the quote you accepted. Pay ${supplierName} directly; they confirm each payment as received.`,
      line: null,
    };
  }
  return {
    label: 'Schedule · not booked yet',
    // R12 · said ON the page, not only inside the closed ⓘ. No name in it, so it stays ≤ 12 words for any supplier.
    line: NOTHING_OWED_YET_LINE,
    tip: `The terms of the quote you accepted. Nothing is owed yet: ${supplierName} hasn’t booked you, so your Budget doesn’t count it. These payments start once ${supplierName} confirms the booking.`,
  };
}

/** "First payment requested: ₱3,350 — due on lock", or null when none was requested. */
export function firstPaymentSentence(terms: AcceptedQuoteTerms | null): string | null {
  if (!terms || terms.firstPaymentCentavos === null) return null;
  const row = terms.schedule.find((s) => s.isFirstPayment);
  return `First payment requested: ${pesoFromCentavos(terms.firstPaymentCentavos)} — due ${row?.dueText ?? 'on booking'}`;
}

export type DepositAmountDecision =
  | { ok: true; amountCentavos: number }
  | { ok: false; message: string };

/**
 * May this recorded deposit stand? The ACTION's decision, executed by the test.
 * `minimumCentavos` null = no first payment was requested (today's behaviour:
 * any positive amount).
 */
export function decideDepositAmount(args: {
  amountPhp: number | null;
  minimumCentavos: number | null;
  vendorName?: string | null;
}): DepositAmountDecision {
  const { amountPhp, minimumCentavos } = args;
  if (amountPhp === null || !Number.isFinite(amountPhp) || amountPhp <= 0) {
    return { ok: false, message: 'Enter the payment amount you paid.' };
  }
  const amountCentavos = Math.round(amountPhp * 100);
  if (minimumCentavos !== null && minimumCentavos > 0 && amountCentavos < minimumCentavos) {
    const who = args.vendorName?.trim() || 'Your supplier';
    return {
      ok: false,
      message: `${who} asked for a first payment of ${pesoFromCentavos(minimumCentavos)}. Record at least that amount — you may pay more, not less. If you agreed a different amount, ask them to update the quote.`,
    };
  }
  return { ok: true, amountCentavos };
}

/**
 * Does the couple's manual Costing editor render for this booking?
 * No: an accepted marketplace quote settles the price — it is the one source.
 * Yes: manual / off-platform suppliers, and any booking with no accepted quote.
 */
export function manualCostingEditorShown(args: {
  isMarketplaceVendor: boolean;
  acceptedQuote: AcceptedQuoteTerms | null;
}): boolean {
  return !(args.isMarketplaceVendor && args.acceptedQuote !== null);
}

/**
 * Which schedule the couple's Payments section draws. A booking has at most
 * one schedule on screen, so two surfaces can never quote the couple two
 * different amounts for the same money.
 *   • 'plan'  — a real per-booking plan the supplier set (frozen at lock).
 *   • 'quote' — the accepted quote's schedule. Wins over no plan at all AND
 *               over a default-seeded 50/50 ESTIMATE, which is exactly the
 *               "hasn't set payment terms yet" guess an accepted quote answers.
 *   • 'none'  — neither.
 */
export function paymentScheduleSource(args: {
  planStepCount: number | null;
  planIsEstimate: boolean;
  acceptedQuote: AcceptedQuoteTerms | null;
}): 'plan' | 'quote' | 'none' {
  const hasQuote = (args.acceptedQuote?.schedule.length ?? 0) > 0;
  const hasPlan = (args.planStepCount ?? 0) > 0;
  if (hasPlan && !args.planIsEstimate) return 'plan';
  if (hasQuote) return 'quote';
  return hasPlan ? 'plan' : 'none';
}

/**
 * What the LINE ITEMS panel leads with. The "hasn't shared pricing yet" empty
 * state is a claim that NO price exists; it may never render beside an
 * accepted quote that carries priced lines (owner, live 2026-09-19).
 */
export function lineItemsPanelLead(args: {
  priceSource: 'manual' | 'package' | 'service' | 'pending';
  hasVendorControlled: boolean;
  quoteLines: readonly QuoteLine[] | null;
}): 'catalogue' | 'quote' | 'pending' | 'none' {
  if ((args.quoteLines?.length ?? 0) > 0) return 'quote';
  if (args.hasVendorControlled) return 'catalogue';
  if (args.priceSource === 'pending') return 'pending';
  return 'none';
}

export type SupplierFirstPaymentStatus =
  | { state: 'not_recorded'; line: string }
  | { state: 'recorded_short'; line: string }
  | { state: 'recorded'; line: string }
  | { state: 'confirmed'; line: string }
  | { state: 'refused'; line: string };

/**
 * The SUPPLIER's end of the same fact (every connection has both ends): what
 * they asked for, and whether the couple has recorded it. `recordedPhp` is the
 * `is_deposit_record` ledger row (`recordedDepositPhp`), null = none on file.
 * Returns null when the accepted quote requested no first payment.
 */
export function supplierFirstPaymentStatus(args: {
  terms: AcceptedQuoteTerms | null;
  recordedPhp: number | null;
  recordedAt: string | null;
  acknowledgedAt: string | null;
  declinedAt: string | null;
}): SupplierFirstPaymentStatus | null {
  const min = args.terms?.firstPaymentCentavos ?? null;
  if (min === null) return null;
  const asked = pesoFromCentavos(min);
  if (!args.recordedAt) {
    return { state: 'not_recorded', line: `You asked for ${asked}. Not recorded by the couple yet.` };
  }
  const got =
    args.recordedPhp === null ? 'an amount' : pesoFromCentavos(Math.round(args.recordedPhp * 100));
  if (args.acknowledgedAt) {
    return { state: 'confirmed', line: `You asked for ${asked}. They recorded ${got}, and you confirmed it.` };
  }
  if (args.declinedAt) {
    return { state: 'refused', line: `You asked for ${asked}. They recorded ${got}; the shop said it hasn't arrived.` };
  }
  if (args.recordedPhp !== null && Math.round(args.recordedPhp * 100) < min) {
    // Only a deposit recorded before the minimum was enforced can land here.
    return { state: 'recorded_short', line: `You asked for ${asked}. They recorded ${got} — less than you asked for.` };
  }
  return { state: 'recorded', line: `You asked for ${asked}. They recorded ${got} — confirm below once it reaches you.` };
}

// ─────────────────────────────────────────────────────────────────────────────
// ONE FIRST PAYMENT, ONE DOOR (2026-09-20 · follow-ups to #5717).
//
// Two couple actions write `event_vendor_payments`: "Record deposit"
// (`recordDeposit`) and "+ Log a payment" (`logPayment`). Only the first holds
// the date, notifies the supplier, stamps `deposit_recorded_at`, and (through
// `stamp_event_vendor_payment_deposit_record`) marks its row as THE deposit. A
// first payment logged through the second door counted as Paid, held nothing,
// and left the deposit card saying the deposit was still owed — and recording
// it there afterwards counted the same money twice.
//
// The shipped design already has ONE place for the first payment: the deposit
// card, with its own anchor and link (`depositStepHref`, lib/deposit-pay-step.ts
// — "Pay your deposit" everywhere else in the app routes there). So the second
// door ROUTES to it rather than hiding: the couple is told where the first
// payment goes, and the log opens for later installments once it is recorded.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Which door "+ Log a payment" (the itemization card on the Payments tab and
 * /budget) is for this booking:
 *   • 'log'           — log a payment here. Off-platform suppliers: no one
 *                       confirms a deposit and there is no shared calendar.
 *   • 'amount_to_pay' — a Setnayan supplier. Their ONE visible door is the
 *                       "Amount to pay" card (owner, 2026-09-20: "it is better
 *                       to say amount to pay. since this is not just for the
 *                       downpayment but also for the next payments"), which
 *                       takes the first payment through `recordDeposit` and
 *                       later ones through `logPayment` — `moneyStep` decides
 *                       which. The log here points there instead of being a
 *                       second way in.
 *   • 'unknown'       — the booking row could not be read. NOT 'log': logging
 *                       blind is exactly how a first payment slipped past the
 *                       deposit.
 *   • 'main_line'     — a line of a booked package: the main line is paid.
 */
export type PaymentDoor = 'log' | 'amount_to_pay' | 'unknown' | 'main_line';

export function paymentDoor(args: {
  isMarketplaceVendor: boolean;
  /** `event_vendors.deposit_recorded_at`; undefined = not read. */
  depositRecordedAt: string | null | undefined;
  /** 📦 A line of a booked package has no door of its own. */
  partOfPackage?: boolean;
}): PaymentDoor {
  if (args.partOfPackage) return 'main_line';
  if (!args.isMarketplaceVendor) return 'log';
  if (args.depositRecordedAt === undefined) return 'unknown';
  return 'amount_to_pay';
}

export type LogPaymentInput = {
  isMarketplaceVendor: boolean;
  /** `event_vendors.deposit_recorded_at`; undefined = not read. */
  depositRecordedAt: string | null | undefined;
  /** Rows on this booking's ledger; null = the read was refused. */
  paymentsOnLedger: number | null;
};

/** `logPayment`'s decision — the same rule the card draws, enforced on the server. */
/**
 * `logPayment`'s decision — enforced on the server whichever screen posted.
 * A Setnayan supplier's FIRST payment (no deposit recorded, nothing on the
 * ledger) may only go through `recordDeposit`: that is the write that holds
 * the date, asks the supplier to confirm, and marks the row as THE deposit.
 * Later payments, off-platform suppliers, and a booking that already has money
 * on the ledger (which `decideDepositRecord` will not re-record) may log.
 * A refused read refuses — it cannot tell a first payment from a later one.
 */
export function decideLogPayment(
  args: LogPaymentInput & { vendorName?: string | null },
): { ok: true } | { ok: false; reason: 'first_payment' | 'unknown'; message: string } {
  if (!args.isMarketplaceVendor) return { ok: true };
  const who = args.vendorName?.trim() || 'this supplier';
  if (args.depositRecordedAt === undefined || (!args.depositRecordedAt && args.paymentsOnLedger === null)) {
    return {
      ok: false,
      reason: 'unknown',
      message: `We couldn't check your payments to ${who}, so nothing was logged. Please try again.`,
    };
  }
  if (!args.depositRecordedAt && args.paymentsOnLedger === 0) {
    return {
      ok: false,
      reason: 'first_payment',
      message: `This is your first payment to ${who}. Record it under "Amount to pay" on their Payments tab, so your date is held and they're asked to confirm it.`,
    };
  }
  return { ok: true };
}

/**
 * `recordDeposit`'s ledger decision. May this record stand, and does it add a
 * ledger row?
 *   • already recorded → yes, NO new row (a re-send keeps the one deposit row;
 *     this was the inline `if (!ev.deposit_recorded_at)` guard).
 *   • not recorded, ledger unreadable → refuse (fail closed).
 *   • not recorded, money already logged → refuse: that money is already on
 *     the ledger, and recording it here would count it twice. The couple is
 *     told how to turn it into the deposit instead.
 *   • not recorded, empty ledger → yes, one row.
 */
export function decideDepositRecord(args: {
  depositRecordedAt: string | null;
  paymentsOnLedger: number | null;
  paymentsLoggedPhp?: number | null;
  vendorName?: string | null;
}): { ok: true; insertLedgerRow: boolean } | { ok: false; message: string } {
  if (args.depositRecordedAt) return { ok: true, insertLedgerRow: false };
  if (args.paymentsOnLedger === null) {
    return {
      ok: false,
      message: "We couldn't check your payments to this supplier, so nothing was recorded. Please try again.",
    };
  }
  if (args.paymentsOnLedger > 0) {
    const who = args.vendorName?.trim() || 'this supplier';
    const amount =
      typeof args.paymentsLoggedPhp === 'number' && args.paymentsLoggedPhp > 0
        ? ` (${pesoFromCentavos(Math.round(args.paymentsLoggedPhp * 100))})`
        : '';
    return {
      ok: false,
      message: `You've already logged a payment to ${who}${amount}, so recording a payment now would count that money twice. If that payment was your first payment, delete it from your payments list, then record it here.`,
    };
  }
  return { ok: true, insertLedgerRow: true };
}

/** The booking's saved plan as far as its dates go: its payments in order, null = none to read from, 'unread' = refused. */
export type AgreedPlanDates = readonly { label: string; due_date: string | null }[] | null | 'unread';

/**
 * 📅 A BOOKED QUOTE KEEPS THE DUE DATES BOTH SIDES AGREED TO (28 Dec 2026). The plan saved at booking does not move with
 * the event (`lib/plan-date-moved.ts`), but the quote worked its days out again from the event's new day, so the same
 * balance read "due Apr 13" on the plan and "due May 1" on the quote card. The plan's day is the one said.
 *
 * A payment is the plan's when the name matches, in order. "On booking" has no day to keep, and a payment the plan does
 * not know (its plan came from the service, not this quote) stays as the quote wrote it. Unread: the terms, with no day.
 */
export function withAgreedDueDates(terms: AcceptedQuoteTerms, plan: AgreedPlanDates): AcceptedQuoteTerms {
  if (plan === null) return terms;
  if (plan === 'unread') {
    const schedule = terms.schedule.map((r) => ({ ...r, dueText: installmentDueText(r.due, r.offsetDays, null), dueOn: null, dueOnISO: null }));
    return { ...terms, schedule };
  }
  const left = [...plan];
  const schedule = terms.schedule.map((r) => {
    const at = left.findIndex((p) => p.label.trim() === r.label);
    if (at < 0) return r;
    const day = left.splice(at, 1)[0]!.due_date?.slice(0, 10) ?? null;
    if (r.due === 'on_lock' || !day || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day === r.dueOnISO) return r;
    const words = shortDate(new Date(`${day}T00:00:00Z`));
    // "14 days before the event" is no longer true of this day: the day alone is said.
    return { ...r, dueText: words, dueOn: words, dueOnISO: day };
  });
  // A payment the plan has dated waits for nothing; one with no day yet keeps its rule and the reason.
  return { ...terms, schedule, datesWait: schedule.some(paymentWaits) ? terms.datesWait : null };
}

export type NextQuoteInstallment = {
  label: string;
  /** What is still owed on THIS installment, after what is already paid. */
  amountCentavos: number;
  dueText: string;
  dueOn: string | null;
  /** 'YYYY-MM-DD' for comparison against `manilaToday()`; null = on lock / unknown. */
  dueOnISO: string | null;
  /** `paymentWaits`: its day is not known, so it is not due yet. */
  waits: boolean;
  isFirstPayment: boolean;
  /** The whole of this payment, and the money that covers the plan up to and with it. */
  rowCentavos: number;
  throughCentavos: number;
};

/**
 * The accepted quote as it stands NOW: the total the two sides agreed after every accepted change, and the payments
 * still open re-split to it by the one rule the stored plan follows (`replotAmounts`). What the money already covers
 * never moves, and neither does the requested first payment: `recordDeposit` holds it to the quote.
 */
export function quoteTermsNow(
  terms: AcceptedQuoteTerms,
  agreedNowCentavos: number,
  paidCentavos: number | null,
): AcceptedQuoteTerms {
  if (agreedNowCentavos === terms.totalCentavos) return terms;
  const rows = terms.schedule;
  if (rows.length === 0) return { ...terms, totalCentavos: agreedNowCentavos };
  let before = 0;
  const held = rows.map((r) => {
    const h = Math.min(r.amountCentavos, Math.max(0, (paidCentavos ?? 0) - before));
    before += r.amountCentavos;
    return h;
  });
  const split = replotAmounts(
    rows.map((r) => r.amountCentavos / 100),
    rows.map((r, i) => r.isFirstPayment || held[i]! >= r.amountCentavos),
    agreedNowCentavos / 100,
    held.map((h) => h / 100),
  );
  const schedule = rows.flatMap((r, i) => {
    const php = split.next[i];
    return php == null ? [] : [{ ...r, amountCentavos: Math.round(php * 100) }];
  });
  if (split.balancePhp > 0) {
    schedule.push({ ...rows[rows.length - 1]!, label: 'Balance', isFirstPayment: false, amountCentavos: Math.round(split.balancePhp * 100) });
  }
  return { ...terms, totalCentavos: agreedNowCentavos, schedule };
}

/**
 * The next installment the accepted quote asks for, given what has been paid.
 * Payments settle the schedule in order: ₱3,350 paid against [₱3,350 on lock,
 * ₱13,400 before the event] → next is the ₱13,400 balance; ₱5,000 paid → ₱11,750
 * of it. A PREFILL only — a partial payment is allowed (no rule in the code
 * says otherwise; the minimum applies to the first payment alone).
 * null = no schedule, all paid, or `paidCentavos` unknown (never prefill a
 * guess from a refused read).
 */
export function nextQuoteInstallment(
  terms: AcceptedQuoteTerms | null,
  paidCentavos: number | null,
): NextQuoteInstallment | null {
  if (!terms || terms.schedule.length === 0 || paidCentavos === null) return null;
  let cumulative = 0;
  for (const row of terms.schedule) {
    cumulative += row.amountCentavos;
    if (paidCentavos < cumulative) {
      return {
        label: row.label,
        amountCentavos: Math.min(row.amountCentavos, cumulative - paidCentavos),
        dueText: row.dueText,
        dueOn: row.dueOn,
        dueOnISO: row.dueOnISO,
        waits: paymentWaits(row),
        isFirstPayment: row.isFirstPayment,
        rowCentavos: row.amountCentavos,
        throughCentavos: cumulative,
      };
    }
  }
  return null;
}


// ─────────────────────────────────────────────────────────────────────────────
// THE NEXT MONEY STEP — one answer for every surface that shows a booked
// supplier's money: the "Amount to pay" card on the Payments tab, the chat
// quote card (both ends), and the public proposal page (owner, live,
// 2026-09-20: "i do not see the confirmation here and the payment action?").
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// IS IT DUE YET? (owner, live as testnayan4 on the booked Saysay card,
// 2026-09-20: "after paying. their next due date is not yet today, so there is
// nothing to record. Pay in advance? show the current payments done as well.")
//
// THE DEFECT: the first payment (₱3,350) was recorded AND confirmed, and the
// card still read "Final balance · due Feb 27, 2027" with a prominent Record
// payment button — a due-now call to action for money owed five months out.
// "Nothing is owed today" and "₱13,400 is owed today" rendered identically.
//
// 🔑 A DUE DATE IS A STRING, NOT A `Date`. Compared lexically against
// `manilaToday()` ('YYYY-MM-DD', Asia/Manila). `new Date('2027-02-27')` is
// midnight UTC — the 26th in Manila — so a Date-built comparison flips the
// answer for the eight hours either side of midnight. Same trap
// `lib/vendor-room-access-rule.ts` documents for booked dates.
// ─────────────────────────────────────────────────────────────────────────────

export type InstallmentDueState = 'due_now' | 'not_due_yet' | 'overdue';

/**
 * Is this installment due yet? Both arguments are 'YYYY-MM-DD' in Manila.
 *   • `dueOnISO` null — an on-lock installment. (One that waits for the event's day never reaches this: `paymentWaits`.)
 *     Nothing says it is in the future, so it is due now (today's behaviour).
 *   • `today` null — the clock could not be read. Due now, for the same
 *     reason: a payment door is never HIDDEN on a date we cannot establish.
 */
export function installmentDueState(
  dueOnISO: string | null,
  today: string | null,
): InstallmentDueState {
  if (!dueOnISO || !today) return 'due_now';
  if (dueOnISO > today) return 'not_due_yet';
  if (dueOnISO < today) return 'overdue';
  return 'due_now';
}

export type MoneyStepInput = {
  /** 🤝 Registered after the event (`lib/registered-after.ts`): no payment is asked for or tracked. */
  notTracked?: boolean;
  /** 📦 The booked package this row is a line of (`lib/package-part.ts`). */
  part?: PackagePart | null;
  /** 📦 This row is the main line of a package. */
  ofPackage?: boolean;
  terms: AcceptedQuoteTerms | null;
  /** The booking is locked (a CONFIRMED status). Before that nothing is owed. */
  booked: boolean;
  /**
   * Today in Manila, 'YYYY-MM-DD' (`manilaToday()`). Omitted/null = the day is
   * unknown and every dated installment reads as due now — never as "nothing
   * due", which would hide a real payment.
   */
  today?: string | null;
  /** The booking's deposit markers; undefined = the row could not be read. */
  deposit:
    | { recordedAt: string | null; acknowledgedAt: string | null; declinedAt: string | null }
    | undefined;
  /**
   * The booking's ledger; null = the read was refused. `paidCentavos` counts
   * every logged row; `recordedFirstCentavos` is the `is_deposit_record` row.
   */
  ledger: { count: number; paidCentavos: number; recordedFirstCentavos: number | null } | null;
  /**
   * The next payment was paid and is open again because the shop gave the money back: it has no day until the shop asks
   * for it, and then the day it asked for.
   */
  reopened?: { asked: boolean; dayISO: string | null } | null;
};

export type MoneyStep =
  | { kind: 'not_booked' }
  | { kind: 'unknown' }
  /** Registered after the event: nothing to pay here, and nothing says it was paid. */
  | { kind: 'not_tracked' }
  /** 📦 A line of a booked package: paid on the package's main line, so nothing is asked for here. */
  | { kind: 'part_of_package'; part: PackagePart }
  /** Pay and record the first payment — `recordDeposit`, its minimum enforced. */
  | {
      kind: 'first_payment_due';
      action: 'record_deposit';
      label: string;
      amountCentavos: number | null;
      minimumCentavos: number | null;
      /** The supplier said it never arrived; this is "send it again". */
      resend: boolean;
    }
  /** Recorded; the supplier has not confirmed. Nothing more to pay yet. */
  | { kind: 'first_payment_sent'; recordedCentavos: number | null }
  /** A later installment, owed TODAY or already past its date — `logPayment`,
   *  prefilled, never a minimum. */
  | {
      kind: 'installment_due';
      action: 'log_payment';
      label: string;
      /** The installment's own name ("Final balance"), with no due date on it. */
      installmentLabel: string;
      amountCentavos: number | null;
      firstConfirmed: boolean;
      dueOn: string | null;
      /** Its date has passed and it is unpaid. A plain statement — no consequence. */
      overdue: boolean;
      /** 📦 The booking is a package and there is no schedule to read: the sentence names the package. */
      ofPackage?: true;
    }
  /**
   * A later installment whose due date has NOT arrived. Nothing is owed today.
   * Still an `action: 'log_payment'` step, because paying early stays possible
   * as a CHOICE — the same one control, quieter, never a due-now CTA.
   */
  | {
      kind: 'installment_not_due_yet';
      action: 'log_payment';
      label: string;
      installmentLabel: string;
      amountCentavos: number | null;
      firstConfirmed: boolean;
      dueOn: string | null;
      /** Its rule in words, said when there is no date yet. */
      dueText?: string;
      dueOnISO: string | null;
      /** Open again because the money went back: there is no day to say. */
      toAgree?: true;
    }
  | { kind: 'paid_in_full'; paidCentavos: number };

/**
 * The first payment's name, as the plan writes it. No "· books the date": every caller is `moneyStep`, which only
 * answers for a BOOKED event (`input.booked`) — the date is already held (DECISION_LOG 2026-11-04: book on accept), so
 * that tag told a booked couple their payment would book a date they already had (CHAT-10, W1 walk 16 Nov 2026:
 * "DUE NOW · books the date" after booking). The public proposal, read BEFORE accepting, keeps its own tag.
 */
function firstPaymentLabel(terms: AcceptedQuoteTerms | null): string {
  const row = terms?.schedule.find((r) => r.isFirstPayment);
  return row?.label || 'First payment';
}

function laterStep(
  terms: AcceptedQuoteTerms | null,
  paidCentavos: number | null,
  firstConfirmed: boolean,
  today: string | null,
  ofPackage = false,
  reopened: MoneyStepInput['reopened'] = null,
): MoneyStep {
  const quoted = nextQuoteInstallment(terms, paidCentavos);
  if (quoted && reopened && !reopened.asked) {
    return {
      kind: 'installment_not_due_yet',
      action: 'log_payment',
      label: `${quoted.label} · to agree`,
      installmentLabel: quoted.label,
      amountCentavos: quoted.amountCentavos,
      firstConfirmed,
      dueOn: null,
      dueOnISO: null,
      toAgree: true,
    };
  }
  const askedOn = reopened?.dayISO ? shortDate(new Date(`${reopened.dayISO}T00:00:00Z`)) : null;
  const next = quoted && reopened ? { ...quoted, waits: false, dueOnISO: reopened.dayISO, dueOn: askedOn, dueText: askedOn ?? 'now' } : quoted;
  if (next) {
    const state = next.waits ? 'not_due_yet' : installmentDueState(next.dueOnISO, today);
    if (state === 'not_due_yet') {
      return {
        kind: 'installment_not_due_yet',
        action: 'log_payment',
        label: `${next.label} · due ${next.dueOn ?? next.dueText}`,
        installmentLabel: next.label,
        amountCentavos: next.amountCentavos,
        firstConfirmed,
        dueOn: next.dueOn,
        dueText: next.dueText,
        dueOnISO: next.dueOnISO,
      };
    }
    return {
      kind: 'installment_due',
      action: 'log_payment',
      label:
        state === 'overdue' && next.dueOn
          ? `${next.label} · was due ${next.dueOn}`
          : `${next.label} · due ${next.dueOn ?? next.dueText}`,
      installmentLabel: next.label,
      amountCentavos: next.amountCentavos,
      firstConfirmed,
      dueOn: next.dueOn,
      overdue: state === 'overdue',
    };
  }
  // The sum said is the price, never more: a price lowered after its payments leaves more paid than was agreed.
  const inFull = (paid: number, total: number): MoneyStep => ({ kind: 'paid_in_full', paidCentavos: total > 0 ? Math.min(paid, total) : paid });
  if (terms && terms.schedule.length > 0 && paidCentavos !== null) {
    return inFull(paidCentavos, terms.totalCentavos);
  }
  // A quote with no payment days: once its whole price is paid, nothing is next.
  if (terms && terms.totalCentavos > 0 && paidCentavos !== null && paidCentavos >= terms.totalCentavos) return inFull(paidCentavos, terms.totalCentavos);
  // No schedule to read (or the ledger was refused): still a door, no prefill.
  return {
    kind: 'installment_due',
    action: 'log_payment',
    label: 'Next payment',
    installmentLabel: 'Next payment',
    amountCentavos: null,
    firstConfirmed,
    dueOn: null,
    overdue: false,
    ...(ofPackage && !terms ? { ofPackage: true as const } : {}),
  };
}

export function moneyStep(input: MoneyStepInput): MoneyStep {
  if (!input.booked) return { kind: 'not_booked' };
  if (input.notTracked) return { kind: 'not_tracked' };
  if (input.part) return { kind: 'part_of_package', part: input.part };
  const dep = input.deposit;
  if (dep === undefined) return { kind: 'unknown' };
  const today = input.today ?? null;
  const paid = input.ledger ? input.ledger.paidCentavos : null;
  if (dep.acknowledgedAt) return laterStep(input.terms, paid, true, today, input.ofPackage, input.reopened);
  if (dep.recordedAt && dep.declinedAt) {
    return {
      kind: 'first_payment_due',
      action: 'record_deposit',
      label: firstPaymentLabel(input.terms),
      amountCentavos: input.ledger?.recordedFirstCentavos ?? input.terms?.firstPaymentCentavos ?? null,
      minimumCentavos: input.terms?.firstPaymentCentavos ?? null,
      resend: true,
    };
  }
  if (dep.recordedAt) {
    return { kind: 'first_payment_sent', recordedCentavos: input.ledger?.recordedFirstCentavos ?? null };
  }
  if (!input.ledger) return { kind: 'unknown' };
  // Money already logged with no deposit recorded (older rows, or the Budget
  // page's "already paid"): `decideDepositRecord` will not record it again, so
  // the next step is the next installment after it.
  if (input.ledger.count > 0) return laterStep(input.terms, paid, false, today, input.ofPackage, input.reopened);
  return {
    kind: 'first_payment_due',
    action: 'record_deposit',
    label: firstPaymentLabel(input.terms),
    amountCentavos: input.terms?.firstPaymentCentavos ?? null,
    minimumCentavos: input.terms?.firstPaymentCentavos ?? null,
    resend: false,
  };
}

/**
 * The one line each end reads about the step — the couple's and the
 * supplier's ends of the same fact. null = nothing to say (not booked).
 */
export function moneyStepLine(
  step: MoneyStep,
  viewer: 'couple' | 'vendor',
  otherName: string,
  /** `planShown`: the payment plan is drawn beside the sentence, so it does not say that no amount is set.
   *  `records`: does this person record the payments? The hosts do; anybody else reads the same facts, not asked to. */
  beside: { planShown?: boolean; records?: boolean } = {},
): string | null {
  const amt = (c: number | null) => (c === null ? 'the payment' : pesoFromCentavos(c));
  const couple = viewer === 'couple';
  const records = beside.records !== false;
  switch (step.kind) {
    case 'not_booked':
      return null;
    case 'not_tracked':
      return couple ? WORKED_YOUR_EVENT_LINE : REGISTERED_AFTER_LINE;
    case 'part_of_package':
      return partOfPackageWords(step.part);
    case 'unknown':
      return couple
        ? "We couldn't load your payments here. Open the Payments tab to see what is due."
        : "We couldn't load this booking's payments here. Open the client to see them.";
    case 'first_payment_due':
      if (step.resend) {
        return couple
          ? `${otherName} says your first payment hasn't reached them. Your record is kept — send it again.`
          : `The shop said the first payment hasn't arrived. Waiting for the hosts to send it again.`;
      }
      // ✍ Live walk M9 (9 Dec 2026): with no amount read, "Waiting for the the payment first payment". The amount sits
      // in the line only when there is one.
      if (step.amountCentavos === null) {
        // Nothing says when it is due either: Budget counts it under "Nothing is due" (walk 31 Dec 2026).
        return couple ? `The first payment comes next.${beside.planShown ? '' : ' No amount is set yet.'}` : 'Waiting for the first payment';
      }
      return couple
        ? `First payment ${pesoFromCentavos(step.amountCentavos)} — due now`
        : `Waiting for the ${pesoFromCentavos(step.amountCentavos)} first payment`;
    case 'first_payment_sent':
      return couple
        ? `${amt(step.recordedCentavos)} recorded — waiting for ${otherName} to confirm`
        : `${amt(step.recordedCentavos)} recorded by the hosts — confirm once it reaches you`;
    case 'installment_due': {
      // OVERDUE — the mirror of "not due yet", said plainly. No consequence is
      // named because the code implements none: no fee, no cancellation, no
      // expiry. It states the date that passed, and nothing more.
      if (step.overdue) {
        const amt2 = step.amountCentavos === null ? '' : ` ${pesoFromCentavos(step.amountCentavos)}`;
        const when = step.dueOn ? ` was due ${step.dueOn}` : ' is past its due date';
        return couple
          ? `Overdue · ${step.installmentLabel}${amt2}${when}`
          : `Overdue · ${step.installmentLabel}${amt2}${when} — not recorded by the hosts`;
      }
      const lead = step.firstConfirmed ? 'First payment confirmed. ' : '';
      // A7-33: no schedule to read (or the ledger was refused) — never "Amount to pay: Next payment", a label with no
      // peso that reads like a broken figure. Say what is true: there is no amount set to show.
      if (step.amountCentavos === null && step.dueOn === null) {
        if (beside.planShown) return lead.trim() || null;
        // 📦 A package can be booked with no payment dates: say that, and what each side can do.
        if (step.ofPackage) {
          return couple
            ? `${lead}This package has no payment dates yet.${records ? ` Record each payment as you make it, or ask ${otherName} when payments are due.` : ''}`
            : `${lead}This package has no payment dates yet. You can ask for a payment when one is due.`;
        }
        return couple
          ? `${lead}The next payment has no set amount yet.${records ? ' Record each payment as you make it.' : ''}`
          : `${lead}No payment amount is set yet for the hosts.`;
      }
      const what = step.amountCentavos === null ? step.label : `${step.label} · ${pesoFromCentavos(step.amountCentavos)}`;
      return couple ? `${lead}Amount to pay: ${what}` : `${lead}Next from the hosts: ${what}`;
    }
    case 'installment_not_due_yet': {
      // NOTHING IS OWED TODAY. The next date is still named, so the couple can
      // see what is coming — but no due-now call to action rides beside it.
      const amt3 = step.amountCentavos === null ? '' : ` ${pesoFromCentavos(step.amountCentavos)}`;
      const by = step.dueOn ?? step.dueText;
      const when = step.toAgree ? ' · to agree' : by ? ` due ${by}` : '';
      return couple
        ? `Nothing due now · ${step.installmentLabel}${amt3}${when}`
        : `Nothing due from the hosts now · ${step.installmentLabel}${amt3}${when}`;
    }
    case 'paid_in_full':
      return `Paid in full — ${pesoFromCentavos(step.paidCentavos)}`;
  }
}

/**
 * The closing sentence of the note `lib/proposal-send.ts` writes when the
 * supplier typed none — imported there, so the two cannot drift. True before a
 * booking; FALSE after one (owner, live, 2026-09-20: the booked quote's page
 * still said "nothing is booked or paid until you Lock").
 */
export const DEFAULT_QUOTE_NOTE_TAIL =
  'Accepting shortlists them at this price so you can compare — nothing is booked or paid until you Book.';

/**
 * The quote's note as the page should show it. A supplier's own words are
 * always shown; the DEFAULT note's sentence about accepting is dropped once the
 * quote is accepted: there is nothing left to accept.
 */
export function quoteNoteShown(body: string | null | undefined, accepted: boolean): string {
  const text = (body ?? '').trim();
  if (!accepted || !text.endsWith(DEFAULT_QUOTE_NOTE_TAIL)) return text;
  return text.slice(0, text.length - DEFAULT_QUOTE_NOTE_TAIL.length).trim();
}
