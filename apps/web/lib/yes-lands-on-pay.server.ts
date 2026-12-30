import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { BookingFeeMintOutcome } from '@/lib/booking-fee-mint.server';
import { logQueryError } from '@/lib/supabase/error-detect';

/** The order of the bill a yes just left, when it left one. */
export function orderOfTheYesBill(fee: BookingFeeMintOutcome['fee'] | undefined): string | null {
  return fee?.status === 'ordered' || fee?.status === 'order_exists' || fee?.status === 'already_billed' ? fee.orderId : null;
}

/**
 * 💳 THE REFERENCE OF THE BILL A YES JUST LEFT (`lib/yes-lands-on-pay.ts`). A fresh bill carries it (`ordered`); a bill
 * that already existed carries only its order id (`order_exists`, `already_billed`), so its reference is read. Null —
 * no bill to pay (`no_payer`, free, skipped) or the read failed — keeps today's landing: the card with its note.
 * `admin` must be the service-role client.
 */
export async function referenceOfTheYesBill(
  admin: SupabaseClient,
  fee: BookingFeeMintOutcome['fee'] | undefined,
): Promise<string | null> {
  if (!fee) return null;
  if (fee.status === 'ordered') return fee.referenceCode || null;
  const orderId = orderOfTheYesBill(fee);
  if (!orderId) return null;
  const { data, error } = await admin.from('orders').select('reference_code').eq('order_id', orderId).maybeSingle();
  if (error) {
    logQueryError('yes-lands-on-pay.referenceOfTheYesBill', error, { orderId });
    return null;
  }
  const ref = (data as { reference_code?: string | null } | null)?.reference_code;
  return ref && ref.trim() ? ref.trim() : null;
}
