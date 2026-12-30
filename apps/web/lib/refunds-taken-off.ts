/**
 * lib/refunds-taken-off.ts: money a shop gave back is not money paid, wherever payments are added up.
 *
 * A refund (`event_vendor_refunds`) stands on the booking and names no payment, and the payment stays in the list as it
 * was logged. So each payment is told how much of it went back (`given_back_php`): the newest confirmed one first, for
 * money is paid down a plan in order. Every sum of payments counts `keptPhp`, and `lib/asked-estimates.ts` goes on
 * reading the whole payment: an ask that was paid stays answered, a refund does not ask for the money again.
 *
 * What does NOT read it: how a plan is re-split after a price change (`planMoney`, SQL `quote_plan_money`), the receipt
 * of one payment, and whether a booking may be taken back. Those ask what was paid, not what the shop still holds.
 *
 * Pure. Read in `lib/refunds-taken-off-read.ts`.
 * 🔒 lib/a-refund-is-read-the-same.test.ts
 */
/** How much of this payment went back. Absent = nothing. */
export type GivenBack = { given_back_php?: number };
export type Amount = number | string | null | undefined;
export type Confirmable = { vendor_id: string; amount_php?: Amount; vendor_confirmed_at?: string | null; payment_refused_at?: string | null; is_deposit_record?: boolean | null };

export const cents = (v: Amount): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

/** What the shop still holds of one payment, in centavos. */
export const keptCentavos = (p: { amount_php?: Amount } & GivenBack): number => Math.max(0, cents(p.amount_php) - cents(p.given_back_php));
export const keptPhp = (p: { amount_php?: Amount } & GivenBack): number => keptCentavos(p) / 100;
/** What went back of these payments, in pesos. */
export const givenBackPhp = (payments: readonly GivenBack[]): number => payments.reduce((n, p) => n + cents(p.given_back_php), 0) / 100;

export const isIn = (p: Confirmable) => Boolean(p.vendor_confirmed_at) && !p.payment_refused_at;

/** Pure: the same payments in the same order, each with what went back of it. `refunded`: centavos by booking. */
export function takeRefundsOff<T extends Confirmable>(payments: readonly T[], refunded: ReadonlyMap<string, number>): (T & GivenBack)[] {
  const left = new Map(refunded);
  const back = new Map<T, number>();
  const newestFirst = payments
    .filter((p) => isIn(p) && (left.get(p.vendor_id) ?? 0) > 0)
    .sort((a, b) => Date.parse(b.vendor_confirmed_at!) - Date.parse(a.vendor_confirmed_at!) || Number(a.is_deposit_record === true) - Number(b.is_deposit_record === true));
  for (const p of newestFirst) {
    const taken = Math.min(left.get(p.vendor_id)!, cents(p.amount_php));
    if (taken <= 0) continue;
    back.set(p, taken);
    left.set(p.vendor_id, left.get(p.vendor_id)! - taken);
  }
  return payments.map((p) => (back.has(p) ? { ...p, given_back_php: back.get(p)! / 100 } : p));
}
