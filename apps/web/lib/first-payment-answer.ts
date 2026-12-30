type FirstPayment = { vendor_id: string; is_deposit_record?: boolean | null; vendor_confirmed_at?: string | null; payment_refused_at?: string | null };

/**
 * 🚫 A first payment answered "Not received" says so. That answer stands on the booking (`event_vendors.deposit_declined_at`),
 * never on the payment's row, so the row went on reading "waiting for the supplier to confirm" (walk, 30 Dec 2026). A
 * confirmed payment keeps its confirmation. The same rule as `planPaymentOf` and `booked-money-step.server`.
 */
export function withFirstPaymentAnswer<P extends FirstPayment>(
  payments: readonly P[],
  bookings: readonly { vendor_id: string; deposit_declined_at?: string | null }[],
): P[] {
  const declined = new Map(bookings.map((b) => [b.vendor_id, b.deposit_declined_at ?? null]));
  return payments.map((p) => {
    const at = p.is_deposit_record === true && !p.vendor_confirmed_at && !p.payment_refused_at ? declined.get(p.vendor_id) : null;
    return at ? { ...p, payment_refused_at: at } : p;
  });
}
