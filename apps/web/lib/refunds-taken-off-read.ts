import type { SupabaseClient } from '@supabase/supabase-js';
import { cents, isIn, takeRefundsOff, type Amount, type Confirmable, type GivenBack } from './refunds-taken-off';
import { createAdminClient } from './supabase/admin';
import { logQueryError } from './supabase/error-detect';

/**
 * The payments a caller has just read, with the shop's refunds taken off. `null` = the refunds could not be read: like a
 * refused payments read, it is never "nothing was given back".
 *
 * Who asks may read these payments (their own session, or a shop's proven booking), so what of them went back is read
 * with the service client, the amount alone: a coordinator with the Budget part reads payments but not the refund rows,
 * and would otherwise be told a paid sum that is not held any more. With no confirmed payment nothing can have gone back.
 */
export async function refundsTakenOff<T extends Confirmable>(payments: readonly T[], admin?: SupabaseClient): Promise<(T & GivenBack)[] | null> {
  const ids = [...new Set(payments.filter(isIn).map((p) => p.vendor_id))];
  if (ids.length === 0) return [...payments];
  const refunded = new Map<string, number>();
  try {
    const db = admin ?? createAdminClient();
    for (let i = 0; i < ids.length; i += 100) {
      const { data, error } = await db.from('event_vendor_refunds').select('event_vendor_id, amount_php').in('event_vendor_id', ids.slice(i, i + 100)).is('removed_at', null);
      if (error) {
        logQueryError('refundsTakenOff', error, {}, 'graceful_degrade');
        return null;
      }
      for (const r of (data ?? []) as { event_vendor_id: string; amount_php: Amount }[]) refunded.set(r.event_vendor_id, (refunded.get(r.event_vendor_id) ?? 0) + cents(r.amount_php));
    }
  } catch (e) {
    console.error('[refundsTakenOff] could not be asked', e instanceof Error ? e.message : e);
    return null;
  }
  return refunded.size === 0 ? [...payments] : takeRefundsOff(payments, refunded);
}
