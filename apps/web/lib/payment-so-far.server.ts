import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { asSeenByTheOtherPayer, billSent, paymentRefusedWords, type BillSent } from '@/lib/payment-so-far';
import { readWhole } from '@/lib/read-whole';
import { logQueryError } from '@/lib/supabase/error-detect';

/** A bill something was sent for: where that payment stands, and, once it was not confirmed, why. */
export type BillState = { sent: BillSent | null; refused: string | null };

/**
 * What was already sent for each unpaid bill. Hand over the caller's own bills only. A read that failed marks every bill
 * 'unread': it is never told as a bill nothing was sent for.
 */
export async function readBillsSent(
  client: SupabaseClient,
  orders: ReadonlyArray<{ order_id: string; requested_total_php: number | string; confirmed_total_php: number | string | null }>,
  /** Who reads it: what we wrote to another payer of the same bill is not repeated to them. */
  viewerId: string | null,
): Promise<Map<string, BillState>> {
  const out = new Map<string, BillState>();
  if (orders.length === 0) return out;
  const { data, error } = await readWhole<{ order_id: string; amount_php: number | string; status: string; user_id: string | null; reference_number: string | null; screenshot_url: string | null; created_at: string; admin_notes: string | null }>(() =>
    client
      .from('payments')
      .select('payment_id, order_id, user_id, amount_php, status, reference_number, screenshot_url, created_at, admin_notes', { count: 'exact' })
      .in('order_id', orders.map((o) => o.order_id))
      .order('created_at', { ascending: false })
      .order('payment_id'),
  );
  if (error) logQueryError('payment-so-far: payments already sent', error);
  for (const o of orders) {
    const own = asSeenByTheOtherPayer((data ?? []).filter((p) => p.order_id === o.order_id), viewerId);
    const sent = error ? 'unread' : billSent(own, Number(o.confirmed_total_php ?? o.requested_total_php ?? 0));
    const refused = sent ? null : paymentRefusedWords(own);
    if (sent || refused) out.set(o.order_id, { sent, refused });
  }
  return out;
}
