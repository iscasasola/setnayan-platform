import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { asSeenByTheOtherPayer, billSent, paymentRefusedWords, type BillSent } from '@/lib/payment-so-far';
import { readInChunks } from '@/lib/read-all-pages';
import { readWhole } from '@/lib/read-whole';
import { chargeIdFromBookingFeeLockServiceKey } from '@/lib/booking-fee-lock';
import { logQueryError } from '@/lib/supabase/error-detect';

/** A bill something was sent for: where that payment stands, and, once it was not confirmed, why. */
export type BillState = { sent: BillSent | null; refused: string | null };

/**
 * What was already sent for each unpaid bill. Hand over the caller's own bills only. A read that failed marks every bill
 * 'unread': it is never told as a bill nothing was sent for.
 */
export async function readBillsSent(
  client: SupabaseClient,
  orders: ReadonlyArray<{ order_id: string; service_key?: string | null; requested_total_php: number | string; confirmed_total_php: number | string | null }>,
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
  const held = await readBillsOnHold(client, orders);
  for (const o of orders) {
    const own = asSeenByTheOtherPayer((data ?? []).filter((p) => p.order_id === o.order_id), viewerId);
    const onHold = held === null ? 'unread' : held.has(o.order_id) ? 'held' : null;
    const sent = error ? 'unread' : (billSent(own, Number(o.confirmed_total_php ?? o.requested_total_php ?? 0)) ?? onHold);
    const refused = sent ? null : paymentRefusedWords(own);
    if (sent || refused) out.set(o.order_id, { sent, refused });
  }
  return out;
}

/**
 * The bills on hold among these (owner 30 Dec 2026): the booking ended with a confirmed payment on it, and Setnayan has not
 * answered yet whether it is off. Null = it could not be read. Hand over the caller's own bills only.
 */
export async function readBillsOnHold(
  client: SupabaseClient,
  orders: ReadonlyArray<{ order_id: string; service_key?: string | null }>,
): Promise<Set<string> | null> {
  const byCharge = new Map(orders.flatMap((o) => { const id = chargeIdFromBookingFeeLockServiceKey(o.service_key); return id ? [[id, o.order_id] as const] : []; }));
  if (byCharge.size === 0) return new Set();
  const { rows, error } = await readInChunks<{ charge_id: string }>([...byCharge.keys()], (part) =>
    client.from('booking_fee_charges').select('charge_id').in('charge_id', part).eq('status', 'pending').not('off_check_at', 'is', null).is('off_check_answer', null),
  );
  if (error) {
    logQueryError('payment-so-far: bills on hold', error);
    return null;
  }
  return new Set(rows.flatMap((r) => byCharge.get(r.charge_id) ?? []));
}

/** Is a booking fee of this shop for this event on hold? For a teammate who has the client and reads no amounts. A refused read says no. */
export async function feeIsOnHold(client: SupabaseClient, vendorProfileId: string, eventId: string): Promise<boolean> {
  const { data, error } = await client
    .from('booking_fee_charges')
    .select('charge_id')
    .eq('vendor_profile_id', vendorProfileId).eq('event_id', eventId).eq('status', 'pending')
    .not('off_check_at', 'is', null).is('off_check_answer', null)
    .limit(1);
  if (error) logQueryError('payment-so-far: the fee on hold', error, { vendor_profile_id: vendorProfileId, event_id: eventId }, 'graceful_degrade');
  return (data ?? []).length > 0;
}
