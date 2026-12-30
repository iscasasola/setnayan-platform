import { formatManilaDateTime } from '@/lib/auto-verify-audit';
import { MAYA_CHECKOUT_OPEN_MS } from '@/lib/maya-settle';
import { paymentWasLogged } from '@/lib/payment-logged';

/**
 * ONE BILL, ONE PAYMENT. A shop's booking fee may be paid by its owner or by a Shop Manager, so two people can stand on
 * the same pay page. While a receipt from one of them is being checked, or a Maya payment of theirs is open, the other
 * reads who sent it and when, and is offered nothing to pay with. The server asks the same question before it writes.
 *
 * A receipt says the money has left the bank already; an open Maya page says nothing was paid yet. So a receipt gives way
 * only to another receipt, and Maya gives way to both.
 */
export type FeePaymentRow = {
  payment_id: string;
  user_id: string | null;
  status: string;
  created_at: string;
  reference_number: string | null;
  screenshot_url: string | null;
  client_idempotency_key?: string | null;
};
export type FeeMayaRow = { checkout_id: string; user_id: string | null; created_at: string; status: string };

export type FeeInHand = { kind: 'receipt' | 'maya'; userId: string | null; at: string };

/** What somebody ELSE has under way on this bill, or null. A payment sent comes before one only opened, the viewer's too. */
export function feeInOtherHands(input: {
  viewerId: string;
  payments: readonly FeePaymentRow[];
  /** Every Maya page opened for this bill, newest first, answered or not. */
  maya: readonly FeeMayaRow[];
  now: number;
}): FeeInHand | null {
  const live = input.payments.filter((p) => isLive(p) && paymentWasLogged(p));
  const sent = live.find((p) => p.user_id !== input.viewerId);
  if (sent) return { kind: 'receipt', userId: sent.user_id, at: sent.created_at };
  if (live.length > 0) return null;
  // The newest one stands until Maya has answered for it (every visit asks, and closes it once its hour is over). An
  // older one was given up for the newer, and nobody asks Maya about it again: it counts only while it can still be paid.
  const open = input.maya.find((m, i) => m.status === 'created' && m.user_id !== input.viewerId && (i === 0 || input.now - Date.parse(m.created_at) < MAYA_CHECKOUT_OPEN_MS));
  return open ? { kind: 'maya', userId: open.user_id, at: open.created_at } : null;
}

/** Waiting for our team. A confirmed payment that left something owed does not close the bill. */
const isLive = (p: Pick<FeePaymentRow, 'status'>) => p.status === 'pending';

const KEY = 'fee-receipt:';
/**
 * The key a receipt for this bill is written under. The table allows one row per bill and key, so two people sending at the
 * same moment write the same key and the database keeps the first. A receipt somebody has decided on frees the next number.
 */
export function feeReceiptKey(payments: readonly Pick<FeePaymentRow, 'status' | 'client_idempotency_key'>[]): string {
  return `${KEY}${payments.filter((p) => p.client_idempotency_key?.startsWith(KEY) && !isLive(p)).length + 1}`;
}

/** Said to the other person, on the page and when the server refuses. */
export function feeInOtherHandsWords(hand: FeeInHand, name: string | null): string {
  const who = name?.trim() || 'Someone in your shop';
  const when = formatManilaDateTime(hand.at);
  return hand.kind === 'receipt'
    ? `${who} already sent a payment for this on ${when}. It is being checked, so there is nothing to pay.`
    : `${who} opened a Maya payment for this on ${when}. Please don’t pay it a second time.`;
}

export const FEE_PAYMENT_UNREAD = 'We couldn’t check whether this was already paid. Nothing was sent. Please try again in a moment.';
