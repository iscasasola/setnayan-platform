import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * ⛔ IS ANY OF THIS SHOP'S BOOKING FEES OVERDUE? (owner 9 Dec 2026, specs DECISION_LOG d6c0c64f (b): "while any of a
 * shop's booking fees is overdue, that shop cannot say yes to a new booking until it is paid".)
 *
 * The ONE answer is SQL: `booking_fee_shop_overdue(vendor_profile_id)` (migration 20271384044129) — a booking fee past
 * its due day (7 days after the couple's first payment, `booking_fee_due_at`) or a top-up past its event day, unpaid,
 * with no dispute under review. This file only asks it, so the refusal the supplier reads and the trigger that holds
 * the database (`event_vendors_refuse_yes_while_fee_overdue`) cannot disagree.
 *
 * The shop is read off the BOOKING (`event_vendors.marketplace_vendor_id`), never off the person pressing: a branch or an
 * agent answers for the shop the couple asked.
 *
 * FAILS OPEN, as every fee read does: an unreadable answer refuses nothing here (the trigger still holds the database).
 * `admin` must be the service-role client — the predicate is granted to service_role only.
 */
export async function bookingShopHasOverdueFee(admin: SupabaseClient, eventVendorId: string): Promise<boolean> {
  const { data: row, error: rowErr } = await admin
    .from('event_vendors')
    .select('marketplace_vendor_id')
    .eq('vendor_id', eventVendorId)
    .maybeSingle();
  if (rowErr) {
    logQueryError('booking-fee-overdue.bookingShopHasOverdueFee.booking', rowErr, { eventVendorId });
    return false;
  }
  const shop = (row as { marketplace_vendor_id?: string | null } | null)?.marketplace_vendor_id ?? null;
  if (!shop) return false;
  const { data, error } = await admin.rpc('booking_fee_shop_overdue', { p_vendor_profile_id: shop });
  if (error) {
    logQueryError('booking-fee-overdue.bookingShopHasOverdueFee.rpc', error, { eventVendorId });
    return false;
  }
  return data === true;
}
