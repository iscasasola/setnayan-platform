import { paymentWasLogged, type PaymentEvidence } from './payment-logged';

/**
 * What a shop has already sent on one fee and is still being checked, so the bill does not ask for the same money twice.
 * `null` = nothing is waiting. A rejected payment, one we asked to be sent again, and the bill's own placeholder row
 * (`paymentWasLogged`) do not count. `leftPhp` is 0 when what was sent covers what is due. Display only. PURE.
 */
export function feePaymentSent(
  payments: ReadonlyArray<PaymentEvidence & { amount_php: number | string }>,
  duePhp: number,
): { sentPhp: number; leftPhp: number } | null {
  const centavos = (status: string) =>
    payments
      .filter((p) => p.status === status && paymentWasLogged(p))
      .reduce((n, p) => n + Math.round(Number(p.amount_php) * 100), 0);
  const sent = centavos('pending');
  if (sent <= 0) return null;
  return { sentPhp: sent / 100, leftPhp: Math.max(0, Math.round(duePhp * 100) - centavos('matched') - sent) / 100 };
}
