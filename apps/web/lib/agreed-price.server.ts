import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { agreedPriceStands } from './agreed-price';
import { logQueryError } from './supabase/error-detect';

/**
 * Does this booking's price stand? Null = it could not be read, and nothing may be guessed from that. `admin` is the
 * service client: a helper may write this row without seeing the payments, and the rule holds for them too. Call it only
 * for a booking the caller was already shown.
 */
export async function readAgreedPriceStands(admin: SupabaseClient, eventVendorId: string): Promise<boolean | null> {
  const [row, paid] = await Promise.all([
    admin.from('event_vendors').select('marketplace_vendor_id, total_cost_php, status, lock_agreed_at').eq('vendor_id', eventVendorId).maybeSingle(),
    admin
      .from('event_vendor_payments')
      .select('payment_id', { count: 'exact', head: true })
      .eq('vendor_id', eventVendorId)
      .not('vendor_confirmed_at', 'is', null)
      .is('payment_refused_at', null),
  ]);
  if (row.error || paid.error) {
    logQueryError('readAgreedPriceStands', (row.error ?? paid.error)!, { eventVendorId }, 'graceful_degrade');
    return null;
  }
  const r = row.data as { marketplace_vendor_id: string | null; total_cost_php: number | string | null; status: string | null; lock_agreed_at: string | null } | null;
  if (!r) return false;
  return agreedPriceStands({
    fromShop: r.marketplace_vendor_id !== null,
    totalPhp: r.total_cost_php,
    status: r.status,
    lockAgreedAt: r.lock_agreed_at,
    hasConfirmedPayment: (paid.count ?? 0) > 0,
  });
}
