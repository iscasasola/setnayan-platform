/**
 * paid-to-vendor.ts — ONE answer to "how much has the couple handed this
 * supplier?" and "how much was the deposit?". The AMOUNT half of the deposit
 * fact; `lib/booking-money-moved.ts` is the YES/NO half (has money moved at
 * all). Every reader of `event_vendors.deposit_paid_php` goes through one of
 * the two — `lib/deposit-fact-has-one-reader.test.ts` fails the build if a new
 * one does not.
 *
 * WHY (DEPOSIT-TRUTH, 2026-09-19): the couple's own "Record deposit"
 * (`recordDeposit`) writes the amount to the payment log
 * (`event_vendor_payments` — the database stamps that row
 * `is_deposit_record = true` at insert) and stamps `deposit_recorded_at` — it NEVER writes
 * `deposit_paid_php`. Screens that read the column showed no deposit on a
 * recorded, supplier-confirmed ₱2,000 (rosa-ben · Saysay, prod): the workspace
 * costing row ("Deposit paid —", fixed by #5670) and Setnayan's own deposit
 * dispute queue ("Couple recorded —"), the one screen whose whole job is to
 * judge that deposit.
 *
 * WHY THE LOG, AND NOT "ALSO WRITE THE COLUMN" — fewer moving parts:
 *   · the log already carries EVERY deposit ever recorded (measured on prod
 *     2026-09-19: all 3 rows with `deposit_paid_php > 0` have a log row of
 *     exactly the same amount; the 1 recorded deposit has its log row and a
 *     NULL column). No backfill, no migration.
 *   · writing the column too would be two copies of one number, one of which a
 *     couple can still edit on its own (the vendors-list form writes
 *     `deposit_paid_php`), and `computeEventMoney` already says which wins:
 *     "the itemized log WINS whenever it exists; the legacy field is a
 *     fallback, never additive" — R6 measured that a backfill the other way
 *     DOUBLE-COUNTS. This file is that sentence, lifted out of
 *     `lib/budget-truth.ts` so the other readers stop re-deriving it.
 *
 * Pure and dependency-free so a test can EXECUTE it.
 */

export type LoggedPayment = {
  amount_php: number | string | null | undefined;
  /**
   * WHICH ledger row is the deposit — stamped once, at INSERT, by the database
   * (`stamp_event_vendor_payment_deposit_record`, migration 20271222394035).
   * Read it; never re-derive it from the notes string.
   */
  is_deposit_record?: boolean | null;
  /**
   * 🚫 THE SUPPLIER SAID IT NEVER ARRIVED (owner 3 Dec 2026, SIMPLEST BUDGET answer 2). A refused row stays in the log
   * (it is still the hosts' record, and it still means "the log has rows", so the legacy field does not stand in) but
   * it is not money handed over: it counts ₱0 toward Paid.
   */
  payment_refused_at?: string | null;
  /**
   * ✅ THE SUPPLIER CONFIRMED IT ARRIVED (`confirm_vendor_payment`). Owner 6 Dec 2026: a payment the host LOGS is not
   * paid until the supplier confirms it — until then the host reads "Logged · waiting for <supplier> to confirm", and
   * both sides read Paid only after the confirm. A supplier with no shop on Setnayan (one the host added) has nobody
   * to confirm, so the host's own log is the record there.
   */
  vendor_confirmed_at?: string | null;
  /** What the shop gave back of it (`lib/refunds-taken-off.ts`). */
  given_back_php?: number;
};

/**
 * Is this logged row money handed over? Never when the supplier refused it. When the supplier has a shop on Setnayan
 * (`supplierConfirms`: the booking has a `marketplace_vendor_id`), only once they CONFIRMED it (owner 6 Dec 2026).
 * A supplier the host added themselves cannot confirm, so the host's log counts.
 */
export function paymentCounts(p: Pick<LoggedPayment, 'payment_refused_at' | 'vendor_confirmed_at'>, supplierConfirms: boolean): boolean {
  if (p.payment_refused_at) return false;
  return supplierConfirms ? Boolean(p.vendor_confirmed_at) : true;
}

/** Logged by the host and still waiting for the supplier's confirm — said "Logged · waiting for … to confirm". */
export function paymentWaitsForConfirm(p: Pick<LoggedPayment, 'payment_refused_at' | 'vendor_confirmed_at'>, supplierConfirms: boolean): boolean {
  return supplierConfirms && !p.payment_refused_at && !p.vendor_confirmed_at;
}

const centavosOf = (v: number | string | null | undefined): number => {
  if (v === null || v === undefined) return 0;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

/**
 * Money handed to one supplier, in integer centavos. The log wins whenever it
 * has any row; the legacy `deposit_paid_php` counts only for a booking with no
 * logged payment at all. Never the sum of the two.
 */
export function paidToVendorCentavos(
  payments: readonly LoggedPayment[],
  legacyDepositPhp: number | string | null | undefined,
  supplierConfirms: boolean,
): number {
  if (payments.length > 0) {
    return payments.reduce((acc, p) => acc + (paymentCounts(p, supplierConfirms) ? centavosOf(p.amount_php) - centavosOf(p.given_back_php) : 0), 0);
  }
  return Math.max(0, centavosOf(legacyDepositPhp));
}

/**
 * …for a package's main line as well: what was logged on the lines it covers counts here (`lib/package-money.ts`), beside
 * its own answer. Those never make the main line's own typed amount step aside.
 */
export function paidOnBookingCentavos(
  payments: readonly (LoggedPayment & { logged_on?: string })[],
  legacyDepositPhp: number | string | null | undefined,
  supplierConfirms: boolean,
): number {
  const own = payments.filter((p) => !p.logged_on);
  const fromLines = payments.filter((p) => p.logged_on);
  return paidToVendorCentavos(own, legacyDepositPhp, supplierConfirms) + paidToVendorCentavos(fromLines, null, supplierConfirms);
}

/** `paidToVendorCentavos` in pesos. */
export function paidToVendorPhp(
  payments: readonly LoggedPayment[],
  legacyDepositPhp: number | string | null | undefined,
  supplierConfirms: boolean,
): number {
  return paidToVendorCentavos(payments, legacyDepositPhp, supplierConfirms) / 100;
}

/**
 * The deposit on one booking, in pesos, or `null` when none is on file.
 *
 * The deposit is the ledger row the database stamped `is_deposit_record`. With
 * no such row, the legacy `deposit_paid_php` is the couple's typed figure. Never
 * zero-as-a-deposit: `null` means "none on file", so a screen can say so.
 */
export function recordedDepositPhp(
  payments: readonly LoggedPayment[],
  legacyDepositPhp: number | string | null | undefined,
): number | null {
  const depositRows = payments.filter((p) => p.is_deposit_record === true);
  if (depositRows.length > 0) {
    return depositRows.reduce((acc, p) => acc + centavosOf(p.amount_php), 0) / 100;
  }
  const legacy = centavosOf(legacyDepositPhp);
  return legacy > 0 ? legacy / 100 : null;
}
