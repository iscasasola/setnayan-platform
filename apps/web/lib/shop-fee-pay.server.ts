import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { emitNotification } from '@/lib/notification-emit';
import { isVendorBookingFeeServiceKey, vendorBookingFeePayPath } from '@/lib/vendor-booking-fees';
import { feeInOtherHands, feeInOtherHandsWords, type FeeInHand, type FeeMayaRow, type FeePaymentRow } from '@/lib/shop-fee-pay';

/**
 * IS THIS BILL A BOOKING FEE OF A SHOP THE CALLER RUNS? The database answers for the person signed in
 * (`my_shops_fee_order_ids`). Anything but a clear yes is a no, so the page and every write behind it stay as they are
 * for everybody else.
 */
export async function paysThisFeeForTheShop(supabase: SupabaseClient, orderId: string): Promise<boolean> {
  return isInMyList(supabase, 'my_shops_fee_order_ids', orderId);
}

/** The same question for a bill of the shop itself (its plan, seats, branches, tools and gifts). */
export async function paysThisBillForTheShop(supabase: SupabaseClient, orderId: string): Promise<boolean> {
  return isInMyList(supabase, 'my_shops_bill_order_ids', orderId);
}

type MyList = 'my_shops_fee_order_ids' | 'my_shops_bill_order_ids';

async function isInMyList(supabase: SupabaseClient, list: MyList, orderId: string): Promise<boolean> {
  // Asked for this one id: the whole list is cut at the API's row limit. `pgrst_scalar` is the API's own name for the
  // value of a function that returns bare values; an API that does not know it gives the list, read to its end.
  const one = await supabase.rpc(list).eq('pgrst_scalar', orderId).limit(1);
  if (!one.error) return ((one.data ?? []) as string[]).includes(orderId);
  const all = await wholeList(supabase, list);
  if (all.error) {
    logQueryError(list, all.error, { order_id: orderId }, 'graceful_degrade');
    return false;
  }
  return all.ids.includes(orderId);
}

const LIST_PAGE = 1000;

/** The booking fees of the shops the person signed in runs, to the end of the list. */
export const myShopsFeeOrderIds = (supabase: SupabaseClient) => wholeList(supabase, 'my_shops_fee_order_ids');

async function wholeList(supabase: SupabaseClient, list: MyList): Promise<{ ids: string[]; error: { message: string; code?: string } | null }> {
  const ids = new Set<string>();
  for (let from = 0; ; ) {
    const { data, error } = await supabase.rpc(list).range(from, from + LIST_PAGE - 1);
    if (error) return { ids: [], error };
    const page = (data ?? []) as string[];
    // The API may give less than was asked for: only an empty page is the end.
    if (page.length === 0) return { ids: [...ids], error: null };
    page.forEach((id) => ids.add(id));
    from += page.length;
  }
}

export type FeeBillInHand = { hand: FeeInHand; words: string };

/**
 * WHO ELSE HAS THIS BILL IN HAND. ⚠ Service role: call it only with a bill already proven the caller's. It hands back a
 * name, a time and the kind, and the payment rows without a reference, a picture or a note. Null = could not be read.
 */
export async function readFeeBillInHand(orderId: string, viewerId: string): Promise<{ other: FeeBillInHand | null; payments: FeePaymentRow[] } | null> {
  const admin = createAdminClient();
  const [payments, maya] = await Promise.all([
    admin
      .from('payments')
      .select('payment_id,user_id,status,created_at,reference_number,screenshot_url,client_idempotency_key')
      .eq('order_id', orderId)
      .order('created_at', { ascending: false })
      .limit(200),
    admin.from('maya_checkouts').select('checkout_id,user_id,created_at,status').eq('order_id', orderId).order('created_at', { ascending: false }).limit(50),
  ]);
  const refused = payments.error ?? maya.error;
  if (refused) {
    logQueryError('readFeeBillInHand', refused, { order_id: orderId }, 'graceful_degrade');
    return null;
  }
  const rows = (payments.data ?? []) as FeePaymentRow[];
  const hand = feeInOtherHands({ viewerId, payments: rows, maya: (maya.data ?? []) as FeeMayaRow[], now: Date.now() });
  return { other: hand ? { hand, words: feeInOtherHandsWords(hand, await payerName(hand.userId)) } : null, payments: rows };
}

/** The name on somebody's account, for a bill already proven the reader's. */
export async function payerName(userId: string | null): Promise<string | null> {
  if (!userId) return null;
  const { data, error } = await createAdminClient().from('users').select('display_name').eq('user_id', userId).maybeSingle();
  if (error) logQueryError('readFeeBillInHand.name', error, {}, 'graceful_degrade');
  return (data as { display_name: string | null } | null)?.display_name?.trim() || null;
}

/** One notice to whoever is billed when somebody else of the shop sent the payment. `bill`: what a shop's own bill is for. Never throws. */
export async function tellOwnerTheFeeWasSent(args: { ownerUserId: string; payerUserId: string; orderId: string; eventId: string | null; maya?: true; bill?: string }): Promise<void> {
  try {
    const admin = createAdminClient();
    const [who, event] = await Promise.all([
      payerName(args.payerUserId),
      args.eventId ? admin.from('events').select('display_name').eq('event_id', args.eventId).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    const couple = (event.data as { display_name: string | null } | null)?.display_name?.trim() || null;
    await emitNotification({
      userId: args.ownerUserId,
      type: 'order_awaiting_reconciliation',
      title: args.bill
        ? `${who ?? 'Someone in your shop'} ${args.maya ? 'paid through Maya' : 'sent the payment'} for ${args.bill}`
        : `${who ?? 'A Shop Manager'} ${args.maya ? 'paid the booking fee through Maya' : 'sent the booking fee payment'}${couple ? ` for ${couple}` : ''}`,
      body: `${args.maya ? '' : 'We are checking it. '}There is nothing for you to pay on this one.`,
      relatedUrl: args.bill ? '/vendor-dashboard' : vendorBookingFeePayPath(args.orderId),
      eventId: args.eventId,
      inAppOnly: true,
    });
  } catch (e) {
    console.error('[tellOwnerTheFeeWasSent] failed:', e);
  }
}

/**
 * A Maya payment was just written: when it is a booking fee or a shop's own bill somebody else paid, whoever is billed hears once. The caller
 * writes one row per Maya payment, so a second word from Maya about it tells nobody twice. Never throws.
 */
export async function tellOwnerAFeeWasPaidByMaya(orderId: string, payerUserId: string): Promise<void> {
  const { data, error } = await createAdminClient().from('orders').select('user_id, event_id, service_key, vendor_profile_id, description').eq('order_id', orderId).maybeSingle();
  if (error) logQueryError('tellOwnerAFeeWasPaidByMaya', error, { order_id: orderId }, 'graceful_degrade');
  const order = data as { user_id: string | null; event_id: string | null; service_key: string | null; vendor_profile_id: string | null; description: string | null } | null;
  if (!order?.user_id || order.user_id === payerUserId) return;
  const fee = isVendorBookingFeeServiceKey(order.service_key);
  if (!fee && (order.event_id || !order.vendor_profile_id)) return;
  await tellOwnerTheFeeWasSent({ ownerUserId: order.user_id, payerUserId, orderId, eventId: order.event_id, maya: true, ...(fee ? {} : { bill: order.description?.trim() || 'your shop’s bill' }) });
}
