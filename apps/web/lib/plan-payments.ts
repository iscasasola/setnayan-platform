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
import type { PaymentSeqState } from './vendor-service-payment-schedules';

export const PLAN_PAYMENT_COLUMNS =
  'schedule_instance_seq, amount_php, is_deposit_record, vendor_confirmed_at, payment_refused_at';

export type PlanPaymentRow = {
  schedule_instance_seq: number | null;
  amount_php: number | string | null;
  is_deposit_record: boolean | null;
  vendor_confirmed_at: string | null;
  payment_refused_at: string | null;
};

export function planPaymentOf(p: PlanPaymentRow, depositDeclinedAt: string | null | undefined): PaymentSeqState {
  const confirmed = p.vendor_confirmed_at != null;
  return {
    schedule_instance_seq: p.schedule_instance_seq,
    // A row whose amount could not be read as a number pays for nothing: 0, never "the whole instalment".
    amount_php: Number(p.amount_php) || 0,
    vendor_confirmed: confirmed,
    refused: p.payment_refused_at != null || (p.is_deposit_record === true && !confirmed && depositDeclinedAt != null),
  };
}
