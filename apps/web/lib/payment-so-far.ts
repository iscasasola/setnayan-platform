import { formatPhp } from './php';
import { paymentWasLogged, type PaymentEvidence } from './payment-logged';

export type PaymentSoFar = {
  /** Sent, and still being checked. */
  sentPhp: number;
  /** Matched by us. */
  receivedPhp: number;
  /** What the bill still needs once what was sent is counted. 0 when it is covered. */
  leftPhp: number;
};

/**
 * What was already paid towards one bill, so it never asks for the same money twice. `null` = nothing was sent or
 * received, and the bill is drawn as it always was. A matched payment is money received, with or without a reference; a
 * pending one counts only with evidence, since the bill's own placeholder row is pending too (`paymentWasLogged`). A
 * rejected one, and one we asked to be sent again, never count. A refund leaves the payment matched and closes the
 * ORDER, so ask only about an order that still takes payments. Display only. PURE.
 */
export function paymentSoFar(
  payments: ReadonlyArray<PaymentEvidence & { amount_php: number | string }>,
  duePhp: number,
): PaymentSoFar | null {
  const centavos = (rows: ReadonlyArray<{ amount_php: number | string }>) =>
    rows.reduce((n, p) => n + Math.round(Number(p.amount_php) * 100), 0);
  const sent = centavos(payments.filter((p) => p.status === 'pending' && paymentWasLogged(p)));
  const received = centavos(payments.filter((p) => p.status === 'matched'));
  if (sent <= 0 && received <= 0) return null;
  return { sentPhp: sent / 100, receivedPhp: received / 100, leftPhp: Math.max(0, Math.round(duePhp * 100) - received - sent) / 100 };
}

/**
 * We looked at what they sent and asked for a clearer receipt, and nothing newer came. The money may well be with us, so
 * the bill asks for the RECEIPT, never for the money. `null` = nothing was asked. Expects any order. PURE.
 */
export function receiptAskedAgain(
  payments: ReadonlyArray<PaymentEvidence & { created_at: string; admin_resubmit_notice?: string | null }>,
): { notice: string | null } | null {
  const newest = newestLogged(payments);
  return newest?.status === 'resubmit_requested' ? { notice: newest.admin_resubmit_notice?.trim() || null } : null;
}

function newestLogged<P extends PaymentEvidence & { created_at: string }>(payments: ReadonlyArray<P>): P | null {
  return payments.filter(paymentWasLogged).reduce<P | null>((a, p) => (a && a.created_at >= p.created_at ? a : p), null);
}

/** The last payment they sent was not confirmed, and nothing newer came: the bill is to pay again, and says why. PURE. */
export function paymentRefusedWords(
  payments: ReadonlyArray<PaymentEvidence & { created_at: string; admin_notes?: string | null; sent_by_other?: boolean }>,
): string | null {
  const newest = newestLogged(payments);
  if (newest?.status !== 'rejected') return null;
  if (newest.sent_by_other) return RECEIPT_REFUSED_TO_OTHERS;
  const why = newest.admin_notes?.trim();
  return why ? `Your last payment was not confirmed: ${/[.!?]$/.test(why) ? why : `${why}.`}` : 'Your last payment was not confirmed.';
}

/** To somebody who did not send it: Setnayan's note on a receipt goes to its sender alone. */
export const RECEIPT_REFUSED_TO_OTHERS = 'The receipt was not accepted. Send a new one.';

/**
 * What the OTHER payer of one bill sent, as the reader may see it: that it was sent, when, how much and how it went. Never the
 * reference, the picture or what we wrote to them. The reader's own rows are untouched. PURE.
 */
export function asSeenByTheOtherPayer<
  P extends PaymentEvidence & { user_id: string | null; admin_notes?: string | null; admin_resubmit_notice?: string | null },
>(payments: ReadonlyArray<P>, viewerId: string | null): Array<P & { sent_by_other?: boolean }> {
  return payments.map((p) =>
    viewerId !== null && p.user_id === viewerId
      ? p
      : {
          ...p,
          sent_by_other: true,
          // Kept as "something was sent" (`paymentWasLogged`), without saying what.
          screenshot_url: paymentWasLogged(p) ? 'sent' : null,
          reference_number: null,
          admin_notes: null,
          ...('admin_resubmit_notice' in p ? { admin_resubmit_notice: null } : {}),
        },
  );
}

/**
 * Where a bill stands on a list: its payment is being checked, a clearer receipt was asked for, it could not be read, or the
 * bill is on hold because its booking ended and Setnayan checks that it is off (owner 30 Dec 2026, "Hold the unpaid fee").
 */
export type BillSent = 'checking' | 'receipt' | 'unread' | 'held';

/** Is there anything for the shop to pay now? Not on a payment we are checking, and not on a bill on hold. PURE. */
export const asksToBePaid = (sent: BillSent | null | undefined): boolean => sent !== 'checking' && sent !== 'held';

/** The sentence of a bill on hold, for who may see fee amounts; without an amount for everybody else in the shop. PURE. */
export const feeOnHoldWords = (amountPhp: number | null): string =>
  `${amountPhp === null ? 'The booking fee' : `Your booking fee of ${formatPhp(amountPhp)}`} is on hold. ${FEE_HOLD_REST}`;
const FEE_HOLD_REST = 'Setnayan checks that this booking is off, then it closes. Nothing to pay now.';

export function billSent(payments: ReadonlyArray<PaymentEvidence & { amount_php: number | string; created_at: string }>, duePhp: number): BillSent | null {
  if ((paymentSoFar(payments, duePhp)?.sentPhp ?? 0) > 0) return 'checking';
  return receiptAskedAgain(payments) ? 'receipt' : null;
}

export const RECEIPT_AGAIN = 'We need a clearer receipt of your payment.';
export const DO_NOT_SEND_AGAIN = 'If the money was already sent, don’t send it again.';

/** What a list says beside such a bill, and its button. PURE. */
export const BILL_SENT_WORDS: Record<BillSent, { line: string; button: string; pill: string }> = {
  checking: { line: 'Payment sent. We check it within 24 hours.', button: 'Open the bill', pill: 'Being checked' },
  receipt: { line: `${RECEIPT_AGAIN} ${DO_NOT_SEND_AGAIN}`, button: 'Send the receipt', pill: 'Receipt needed' },
  held: { line: `On hold. ${FEE_HOLD_REST}`, button: 'Open the bill', pill: 'On hold' },
  unread: { line: 'We couldn’t check whether you already sent this. Open the bill before you pay.', button: 'Open the bill', pill: 'Not checked' },
};

/** The one sentence both bills say about it. PURE. */
export function paymentSoFarWords({ sentPhp, receivedPhp, leftPhp }: PaymentSoFar): string {
  const received = receivedPhp > 0 ? `${formatPhp(receivedPhp)} received.` : null;
  if (sentPhp > 0 && leftPhp === 0) return [received, 'Payment sent. We check it within 24 hours.'].filter(Boolean).join(' ');
  return [
    received,
    sentPhp > 0 ? `${formatPhp(sentPhp)} sent. We check it within 24 hours.` : null,
    leftPhp > 0 ? `${formatPhp(leftPhp)} is left.` : null,
  ]
    .filter(Boolean)
    .join(' ');
}

/** Said in place of the pay button once a part was received: the payment page cannot take the rest. */
export const REST_WORDS =
  'Send it to the same account as before, and put the reference code in the note. We mark it paid once we see the rest.';
