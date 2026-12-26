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
 * received, and the bill is drawn as it always was. A rejected payment, one we asked to be sent again, and the bill's
 * own placeholder row (`paymentWasLogged`) do not count. Display only. PURE.
 */
export function paymentSoFar(
  payments: ReadonlyArray<PaymentEvidence & { amount_php: number | string }>,
  duePhp: number,
): PaymentSoFar | null {
  const centavos = (status: string) =>
    payments
      .filter((p) => p.status === status && paymentWasLogged(p))
      .reduce((n, p) => n + Math.round(Number(p.amount_php) * 100), 0);
  const sent = centavos('pending');
  const received = centavos('matched');
  if (sent <= 0 && received <= 0) return null;
  return { sentPhp: sent / 100, receivedPhp: received / 100, leftPhp: Math.max(0, Math.round(duePhp * 100) - received - sent) / 100 };
}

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
export const REST_WORDS = 'Put the reference code in the note. We mark it paid once we see the rest.';
