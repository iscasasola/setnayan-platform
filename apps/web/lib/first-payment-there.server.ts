import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { firstPaymentRecordedAt, NO_FIRST_PAYMENT_WORDS, type FirstPaymentMark } from './first-payment-once';

/**
 * 💳 IS THERE A FIRST PAYMENT TO ANSWER? Asked from the payment's own row, not from the mark on the booking: a mark can
 * stand without a row (a record that failed halfway, a row removed before the two went together). One question for the
 * shop's yes and for what both sides read. `unread` = nobody may act on it.
 */
export async function firstPaymentRowThere(db: SupabaseClient, eventVendorId: string): Promise<boolean | 'unread'> {
  const { count, error } = await db
    .from('event_vendor_payments')
    .select('payment_id', { count: 'exact', head: true })
    .eq('vendor_id', eventVendorId)
    .eq('is_deposit_record', true);
  if (error) {
    console.error('[firstPaymentRowThere] the payment could not be read', eventVendorId, error.message);
    return 'unread';
  }
  return (count ?? 0) > 0;
}

/** The mark as a screen may read it: null when no payment stands behind it. A refused read leaves the mark as it is. */
export async function readFirstPaymentRecordedAt(db: SupabaseClient, eventVendorId: string, mark: FirstPaymentMark): Promise<string | null> {
  if (!mark.recordedAt || mark.acknowledgedAt || mark.declinedAt) return mark.recordedAt;
  return firstPaymentRecordedAt(mark, await firstPaymentRowThere(db, eventVendorId));
}

/**
 * Why the shop has no first payment to answer, or null: go on, and the database judges it as before. The row is read in
 * the shop's own session; the booking's mark, which that session can't read, only for a booking that is the shop's.
 */
export async function whyNoFirstPayment(own: SupabaseClient, admin: SupabaseClient, eventVendorId: string): Promise<keyof typeof NO_FIRST_PAYMENT_WORDS | null> {
  const there = await firstPaymentRowThere(own, eventVendorId);
  if (there === true) return null;
  if (there === 'unread') return 'unread';
  const mine = await own.rpc('current_vendor_event_vendor_ids');
  if (mine.error) {
    console.error('[whyNoFirstPayment] the shop’s bookings could not be read', eventVendorId, mine.error.message);
    return 'unread';
  }
  if (!((mine.data ?? []) as string[]).includes(eventVendorId)) return null;
  const { data, error } = await admin.from('event_vendors').select('deposit_recorded_at, deposit_acknowledged_at').eq('vendor_id', eventVendorId).maybeSingle();
  if (error || !data) {
    console.error('[whyNoFirstPayment] the booking could not be read', eventVendorId, error?.message ?? 'no row');
    return 'unread';
  }
  // Confirmed long ago, before the two went together: "already", as the database says.
  if (data.deposit_acknowledged_at) return null;
  return data.deposit_recorded_at ? 'noRow' : 'takenBack';
}
