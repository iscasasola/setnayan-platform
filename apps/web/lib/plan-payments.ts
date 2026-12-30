/**
 * lib/plan-payments.ts: a logged payment (`event_vendor_payments`) as the plan's one fold reads it
 * (`settleInstallments`). Every reader of a plan's progress maps its rows here, so none forgets the amount or the
 * first payment's own refusal.
 *
 * 🚫 The first payment's "Not received" stands on the BOOKING (`event_vendors.deposit_declined_at`), never on its row
 * (`event_vendor_payments_deposit_refuses_on_the_booking`), so the booking's answer is handed in.
 *
 * Pure. 🔒 lib/a-confirmed-payment-pays-the-plan.test.ts
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { settleInstallments, type PaymentSeqState } from './vendor-service-payment-schedules';

export const PLAN_PAYMENT_COLUMNS =
  'schedule_instance_seq, amount_php, is_deposit_record, vendor_confirmed_at, payment_refused_at';

export type PlanPaymentRow = {
  schedule_instance_seq: number | null;
  amount_php: number | string | null;
  is_deposit_record: boolean | null;
  vendor_confirmed_at: string | null;
  payment_refused_at: string | null;
  /** Read by the callers that also match the shop's asks (`lib/asked-estimates.ts`). */
  created_at?: string | null;
  /** What went back of it (`lib/refunds-taken-off.ts`). Never handed in where a plan is re-split. */
  given_back_php?: number;
  before_refund?: PaymentSeqState['before_refund'];
};

export function planPaymentOf(p: PlanPaymentRow, depositDeclinedAt: string | null | undefined): PaymentSeqState {
  const confirmed = p.vendor_confirmed_at != null;
  return {
    schedule_instance_seq: p.schedule_instance_seq,
    // A row whose amount could not be read as a number pays for nothing: 0, never "the whole instalment".
    amount_php: Number(p.amount_php) || 0,
    vendor_confirmed: confirmed,
    ...(p.given_back_php ? { given_back_php: p.given_back_php } : {}),
    ...(p.before_refund ? { before_refund: p.before_refund } : {}),
    ...(p.created_at ? { logged_at: p.created_at } : {}),
    refused: p.payment_refused_at != null || (p.is_deposit_record === true && !confirmed && depositDeclinedAt != null),
  };
}

/** What the money makes of a plan, for a re-split: the instalments it covers, and what each one holds (in pesos). */
export type PlanMoney = { coveredSeqs: number[]; heldPhp: Record<number, number> };

/**
 * 👯 What every re-split after a price change starts from, SQL and app: a covered instalment keeps its amount, a
 * part-paid one never goes under what it holds, and only the open money moves (migration
 * a_price_change_reads_the_money_not_the_number).
 */
export function planMoney(
  instances: readonly { seq: number; amount_php: number | null }[],
  payments: readonly PaymentSeqState[],
): PlanMoney {
  const settled = settleInstallments(instances.map((i) => ({ seq: i.seq, amount_php: i.amount_php, label: '', due_date: null })), payments);
  const coveredSeqs: number[] = [];
  const heldPhp: Record<number, number> = {};
  for (const [seq, s] of settled) {
    if (s.state !== 'due') coveredSeqs.push(seq);
    const held = Math.round((s.receivedPhp + s.pendingPhp) * 100) / 100;
    if (held > 0) heldPhp[seq] = held;
  }
  return { coveredSeqs: coveredSeqs.sort((a, b) => a - b), heldPhp };
}

/** The same for a QUOTE's stored rows, whose amounts are centavos (SQL `quote_plan_money`). */
export type QuotePlanMoney = { paidSeqs: number[]; heldCentavos: Record<number, number> };
export function quotePlanMoney(rows: readonly { seq: number; amount_centavos: number }[], payments: readonly PaymentSeqState[]): QuotePlanMoney {
  const m = planMoney(rows.map((r) => ({ seq: r.seq, amount_php: r.amount_centavos / 100 })), payments);
  return { paidSeqs: m.coveredSeqs, heldCentavos: Object.fromEntries(Object.entries(m.heldPhp).map(([seq, php]) => [seq, Math.round(php * 100)])) };
}

/**
 * The live quote's plan by the money this shop has CONFIRMED on this event, over all of its bookings there. `null` = a
 * read was refused, never "nothing paid".
 */
export async function readQuotePlanMoney(client: SupabaseClient, eventId: string, shop: string, schedule: unknown): Promise<QuotePlanMoney | null> {
  const { data: bookings, error } = await client.from('event_vendors').select('vendor_id, deposit_declined_at').eq('event_id', eventId).eq('marketplace_vendor_id', shop);
  if (error) {
    console.warn('[plan-money] bookings:', error.code || error.message);
    return null;
  }
  const declined = new Map(((bookings ?? []) as { vendor_id: string; deposit_declined_at: string | null }[]).map((b) => [b.vendor_id, b.deposit_declined_at]));
  if (declined.size === 0) return { paidSeqs: [], heldCentavos: {} };
  const { data, error: payError } = await client
    .from('event_vendor_payments')
    .select(`vendor_id, ${PLAN_PAYMENT_COLUMNS}`)
    .in('vendor_id', [...declined.keys()])
    .not('vendor_confirmed_at', 'is', null);
  if (payError) {
    console.warn('[plan-money] payments:', payError.code || payError.message);
    return null;
  }
  const stored = (schedule as { installments?: unknown } | null)?.installments;
  const rows = (Array.isArray(stored) ? stored : []).map((r: { seq?: unknown; amount_centavos?: unknown }) => ({
    seq: Number(r.seq),
    amount_centavos: Math.round(Number(r.amount_centavos) || 0),
  }));
  return quotePlanMoney(rows, ((data ?? []) as unknown as (PlanPaymentRow & { vendor_id: string })[]).map((p) => planPaymentOf(p, declined.get(p.vendor_id))));
}
