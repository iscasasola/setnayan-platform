import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { tellShopFeeIsDueAgain } from '@/lib/booking-end.server';
import { chargeIdFromBookingFeeLockServiceKey } from '@/lib/booking-fee-lock';
import { ASKS_UNREADABLE, PICK_A_CHOICE, readFeeRefundAsks, type FeeChoice, type FeeRefundAsks, type FeeRefundRead } from '@/lib/booking-fee-given-back';
import { logQueryError } from '@/lib/supabase/error-detect';

/** What refunding this much of an order asks about its booking fee. Null = the answer could not be read. */
export async function feeRefundAsks(admin: SupabaseClient, order: { order_id: string; service_key: string | null }, centavos: number): Promise<FeeRefundRead | null> {
  if (!chargeIdFromBookingFeeLockServiceKey(order.service_key)) return { asks: 'no_question', wholeCentavos: 0 };
  const { data, error } = await admin.rpc('booking_fee_refund_asks', { p_order_id: order.order_id, p_refund_centavos: centavos });
  if (error) logQueryError('feeRefundAsks', error, { order_id: order.order_id });
  return error ? null : readFeeRefundAsks(data);
}

/** The same, for a refund that is about to happen: throws the sentence when it may not go ahead. */
export async function feeRefundMayGoOn(
  admin: SupabaseClient,
  order: { order_id: string; service_key: string | null },
  centavos: number,
  choice: FeeChoice | null,
): Promise<FeeRefundAsks> {
  const asks = (await feeRefundAsks(admin, order, centavos))?.asks;
  if (!asks) throw new Error(ASKS_UNREADABLE);
  if (asks === 'choose' && !choice) throw new Error(PICK_A_CHOICE);
  return asks;
}

/** The one caller of the answer. A new bill is told to the shop once: a second press reads `already`. */
export async function answerGivenBackFee(
  admin: SupabaseClient,
  chargeId: string,
  choice: FeeChoice,
  adminUserId: string,
): Promise<{ result: string; dueAt: string | null } | null> {
  const { data, error } = await admin.rpc('booking_fee_answer_given_back', { p_charge_id: chargeId, p_choice: choice, p_by: adminUserId });
  if (error) {
    logQueryError('answerGivenBackFee', error, { charge_id: chargeId });
    return null;
  }
  const r = (data ?? {}) as { result?: string; due_at?: string | null };
  if (r.result === 'billed_again') await tellShopFeeIsDueAgain(admin, chargeId, true);
  return { result: r.result ?? '', dueAt: r.due_at ?? null };
}
