import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { billSent, type BillSent } from '@/lib/payment-so-far';
import { readWhole } from '@/lib/read-whole';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * What was already sent for each unpaid bill. Hand over the caller's own bills only. A read that failed marks every bill
 * 'unread': it is never told as a bill nothing was sent for.
 */
export async function readBillsSent(
  client: SupabaseClient,
  orders: ReadonlyArray<{ order_id: string; requested_total_php: number | string; confirmed_total_php: number | string | null }>,
): Promise<Map<string, BillSent>> {
  const out = new Map<string, BillSent>();
  if (orders.length === 0) return out;
  const { data, error } = await readWhole<{ order_id: string; amount_php: number | string; status: string; reference_number: string | null; screenshot_url: string | null; created_at: string }>(() =>
    client
      .from('payments')
      .select('payment_id, order_id, amount_php, status, reference_number, screenshot_url, created_at', { count: 'exact' })
      .in('order_id', orders.map((o) => o.order_id))
      .order('created_at', { ascending: false })
      .order('payment_id'),
  );
  if (error) logQueryError('payment-so-far: payments already sent', error);
  for (const o of orders) {
    const at = error ? 'unread' : billSent((data ?? []).filter((p) => p.order_id === o.order_id), Number(o.confirmed_total_php ?? o.requested_total_php ?? 0));
    if (at) out.set(o.order_id, at);
  }
  return out;
}
