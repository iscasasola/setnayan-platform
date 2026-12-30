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
/**
 * How much of this payment went back; absent = nothing. `before_refund`: what the shop held of it just before the refund
 * was recorded, and when that was. A payment of the plan that this covered, and today's money does not, is open again only
 * because money went back (`reopenedByRefund`).
 */
export type GivenBack = { given_back_php?: number; before_refund?: BeforeRefund };
export type BeforeRefund = { php: number; at: string };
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

export type RecordedRefund = { event_vendor_id: string; amount_php: Amount; created_at?: string | null };

/**
 * Pure: each payment with what the shop held of it just before a refund (`before_refund`), for every booking with one.
 * Of several refunds it is the one before which the shop held the most, the latest of equals: more money covers every
 * payment of a plan that less money does. A payment that came in after that refund was not held then: 0.
 */
export function markBeforeRefund<T extends Confirmable & GivenBack>(payments: readonly T[], refunds: readonly RecordedRefund[]): T[] {
  const held = new Map<string, { total: number; at: string; by: Map<T, number> }>();
  const inOrder = refunds.filter((r) => r.created_at && Number.isFinite(Date.parse(r.created_at))).sort((a, b) => Date.parse(a.created_at!) - Date.parse(b.created_at!));
  inOrder.forEach((r, i) => {
    const at = r.created_at!;
    const then = payments.filter((p) => p.vendor_id === r.event_vendor_id && isIn(p) && Date.parse(p.vendor_confirmed_at!) <= Date.parse(at));
    const earlier = inOrder.slice(0, i).reduce((n, e) => n + (e.event_vendor_id === r.event_vendor_id ? cents(e.amount_php) : 0), 0);
    const kept = takeRefundsOff(then, new Map([[r.event_vendor_id, earlier]])).map((p) => cents(p.amount_php) - (earlier > 0 ? cents(p.given_back_php) : 0));
    const total = kept.reduce((n, c) => n + c, 0);
    if (total < (held.get(r.event_vendor_id)?.total ?? 0)) return;
    held.set(r.event_vendor_id, { total, at, by: new Map(then.map((p, k) => [p, kept[k]!])) });
  });
  return payments.map((p) => {
    const h = held.get(p.vendor_id);
    return h ? { ...p, before_refund: { php: (h.by.get(p) ?? 0) / 100, at: h.at } } : p;
  });
}

/**
 * When it was given back, for one payment due: covered before the refund and not any more. Null = it was never paid, or it
 * is paid, so it keeps its own day. `payments`: the ones that count toward it.
 */
export function reopenedByRefund(duePhp: number, payments: readonly (Confirmable & GivenBack)[]): string | null {
  const at = payments.find((p) => p.before_refund)?.before_refund?.at ?? null;
  if (!at || duePhp <= 0) return null;
  const before = payments.reduce((n, p) => n + cents(p.before_refund ? p.before_refund.php : isIn(p) ? p.amount_php : 0), 0);
  return before >= cents(duePhp) && payments.reduce((n, p) => n + keptCentavos(p), 0) < cents(duePhp) ? at : null;
}
