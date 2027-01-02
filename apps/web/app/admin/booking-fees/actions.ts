'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { GLOBAL_SETTINGS_TAGS } from '@/lib/global-settings-tags';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdminAction } from '@/lib/admin/require-admin';
import { adminCanRefusal } from '@/lib/admin/can.server';
import { logQueryError } from '@/lib/supabase/error-detect';
import type { SupabaseClient } from '@supabase/supabase-js';
import { carryCentavos, carryConfirmed, notOffConfirmed, readBookingOffPlan, type BookingOffPlan } from '@/lib/booking-fee-carry';
import { answerSaid, type FeeChoice } from '@/lib/booking-fee-given-back';
import { answerGivenBackFee } from '@/lib/booking-fee-given-back.server';
import { tellShopFeeIsDueAgain } from '@/lib/booking-end.server';

export type ReviewMinState = { ok: boolean; message: string | null };

/**
 * The count at which a supplier is listed for review (owner 2026-10-12 #12:
 * admin-set, default 2, review only). It changes what the admin is SHOWN —
 * nothing is charged or sent. Audited like every other platform setting.
 */
export async function saveFeeReviewMin(_prev: ReviewMinState, formData: FormData): Promise<ReviewMinState> {
  const { userId: adminUserId } = await requireAdminAction();
  // "Credits to look at" → "Looked at" rides on this action (one route each — the server-action budget). It only takes
  // a line off the admin's list: nothing is charged, blocked or told, so it is a Basic step.
  const lookedAt = formData.get('looked_credit_id');
  if (typeof lookedAt === 'string') return markCreditLookedAt(lookedAt, adminUserId);
  const priced = formData.get('price_credit_id');
  if (typeof priced === 'string') return setCreditPrice(priced, String(formData.get('price') ?? ''), adminUserId);
  // A8·L-8: the booking-fee switches are Prices & promos · Escalated.
  const refused = await adminCanRefusal('prices_promos', 'escalated');
  if (refused) return { ok: false, message: refused };
  const raw = String(formData.get('fee_review_unsettled_events_min') ?? '').trim();
  if (!/^\d+$/.test(raw) || Number(raw) < 1) {
    return { ok: false, message: 'The count must be a whole number, 1 or more.' };
  }
  const value = Number(raw);
  const admin = createAdminClient();
  const { data: prior, error: priorErr } = await admin
    .from('platform_settings')
    .select('fee_review_unsettled_events_min')
    .eq('id', 1)
    .maybeSingle();
  // The audit row records the value before the edit; an unread "before" is not
  // a blank one, so nothing is saved without it.
  if (priorErr) return { ok: false, message: `Couldn't read the current count — ${priorErr.message}` };
  const { error } = await admin
    .from('platform_settings')
    .update({ fee_review_unsettled_events_min: value, updated_at: new Date().toISOString() })
    .eq('id', 1);
  revalidateTag(GLOBAL_SETTINGS_TAGS.platformSettings);
  if (error) return { ok: false, message: `Couldn't save — ${error.message}` };
  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'fee_review_min_edit',
    target_id: 'fee_review_unsettled_events_min',
    actor_user_id: adminUserId,
    metadata: { table: 'platform_settings', before: prior ?? null, after: { fee_review_unsettled_events_min: value } },
  });
  // The count is saved; a missing audit row is logged, never a silent gap.
  if (auditErr) logQueryError('admin/booking-fees.saveFeeReviewMin.audit', auditErr);
  revalidatePath('/admin/booking-fees');
  return { ok: true, message: 'Saved.' };
}

async function markCreditLookedAt(creditId: string, adminUserId: string): Promise<ReviewMinState> {
  const refused = await adminCanRefusal('prices_promos', 'basic');
  if (refused) return { ok: false, message: refused };
  if (!/^[0-9a-f-]{36}$/i.test(creditId)) return { ok: false, message: 'Pick a credit first.' };
  const admin = createAdminClient();
  const { error } = await admin.from('event_work_credit_looks').upsert({ credit_id: creditId, looked_at: new Date().toISOString() }, { onConflict: 'credit_id' });
  if (error) {
    logQueryError('admin/booking-fees.markCreditLookedAt', error);
    return { ok: false, message: 'That didn’t save. Please try again.' };
  }
  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'work_credit_looked_at',
    target_id: creditId,
    actor_user_id: adminUserId,
    metadata: { table: 'event_work_credit_looks' },
  });
  if (auditErr) logQueryError('admin/booking-fees.markCreditLookedAt.audit', auditErr);
  revalidatePath('/admin/booking-fees');
  return { ok: true, message: 'Looked at.' };
}

/**
 * The price of a booking registered after the event, where the shop said its quote is not the price
 * (`work_credit_admin_price`). It sets the price only; the fee follows from it by the normal rules at the shop's yes.
 */
async function setCreditPrice(creditId: string, price: string, adminUserId: string): Promise<ReviewMinState> {
  const refused = await adminCanRefusal('prices_promos', 'escalated');
  if (refused) return { ok: false, message: refused };
  if (!/^[0-9a-f-]{36}$/i.test(creditId)) return { ok: false, message: 'Pick a credit first.' };
  const centavos = Math.round(Number(price.replace(/[₱,\s]/g, '')) * 100);
  if (!Number.isFinite(centavos) || centavos <= 0) return { ok: false, message: 'Enter the price in pesos.' };
  const admin = createAdminClient();
  const { data, error } = await admin.rpc('work_credit_admin_price', { p_credit_id: creditId, p_centavos: centavos });
  if (error || data !== 'price_set') {
    if (error) logQueryError('admin/booking-fees.setCreditPrice', error);
    return { ok: false, message: error ? 'That didn’t save. Please try again.' : 'That changed while you were here. Reload the page.' };
  }
  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'work_credit_price_set',
    target_id: creditId,
    actor_user_id: adminUserId,
    metadata: { table: 'event_work_credit_bookings', after: { price_centavos: centavos } },
  });
  if (auditErr) logQueryError('admin/booking-fees.setCreditPrice.audit', auditErr);
  revalidatePath('/admin/booking-fees');
  return { ok: true, message: 'Saved.' };
}

export type BookingsOpenState = { ok: boolean; message: string | null };

/**
 * 🚪 OPEN OR CLOSE BOOKINGS (owner 2026-11-02: *"for now, they cannot add bookings"*). The one writer of
 * `platform_settings.bookings_open` (`lib/bookings-open.ts`). Closed: no booking door books and no fee is made;
 * shop pages, packages and prices stay up. Open: today's behaviour — verified shops are bookable, fees are made.
 * Clears the platform_settings tag so the next request sees it. Audited like every platform setting.
 */
export async function setBookingsOpen(_prev: BookingsOpenState, formData: FormData): Promise<BookingsOpenState> {
  const { userId: adminUserId } = await requireAdminAction();
  const refused = await adminCanRefusal('prices_promos', 'escalated');
  if (refused) return { ok: false, message: refused };
  const want = String(formData.get('bookings_open') ?? '');
  if (want !== 'open' && want !== 'closed') return { ok: false, message: 'Pick open or closed.' };
  const value = want === 'open';
  const admin = createAdminClient();
  const { data: prior, error: priorErr } = await admin
    .from('platform_settings')
    .select('bookings_open')
    .eq('id', 1)
    .maybeSingle();
  if (priorErr) return { ok: false, message: `Couldn't read the current setting — ${priorErr.message}` };
  const { error } = await admin
    .from('platform_settings')
    .update({ bookings_open: value, updated_at: new Date().toISOString() })
    .eq('id', 1);
  revalidateTag(GLOBAL_SETTINGS_TAGS.platformSettings);
  if (error) return { ok: false, message: `Couldn't save — ${error.message}` };
  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'bookings_open_edit',
    target_id: 'bookings_open',
    actor_user_id: adminUserId,
    metadata: { table: 'platform_settings', before: prior ?? null, after: { bookings_open: value } },
  });
  if (auditErr) logQueryError('admin/booking-fees.setBookingsOpen.audit', auditErr);
  revalidatePath('/admin/booking-fees');
  return { ok: true, message: value ? 'Bookings are open.' : 'Bookings are closed.' };
}

/** `needsNewBill`: nothing changed; the old bill was cancelled, and a new one is the admin's second yes. */
export type CarryFeeState = { ok: boolean; message: string; ask?: BookingOffPlan; needsNewBill?: true };

/**
 * ♻ THE BOOKING IS OFF, SO ITS PAID FEE CARRIES OVER (owner 24 Dec 2026). Only for a fee that did not move by itself:
 * the couple had already paid the supplier. The database hands the money on, once (`booking_fee_confirm_booking_off`):
 * off the bills the shop already has open, the oldest due first, then its next booking fee (owner 25 Dec 2026). Nothing
 * is refunded and nobody is messaged. Audited.
 *
 * A fee that was never paid is on hold until this answer (owner 30 Dec 2026). "Off" closes it. "Not off" makes the same
 * amount due again, 7 days from the answer, and tells the shop once in the app; the booking itself is not touched.
 *
 * A fee that was refunded while its booking goes on takes the other two answers: forgiven, or billed again (owner 2 Jan 2027).
 *
 * `look` changes nothing: it answers what confirming would do, for the admin to read before they press.
 */
export async function confirmBookingIsOff(chargeId: string, look = false, answer: 'off' | 'not_off' | 'not_off_new_bill' | FeeChoice = 'off'): Promise<CarryFeeState> {
  const { userId: adminUserId } = await requireAdminAction();
  const refused = await adminCanRefusal('payments', 'escalated');
  if (refused) return { ok: false, message: refused };
  if (!/^[0-9a-f-]{36}$/i.test(chargeId)) return carryConfirmed(undefined, null);
  const admin = createAdminClient();
  if (answer === 'forgiven' || answer === 'billed_again') {
    // A refunded fee whose booking goes on: who pressed and both answers are logged by the database, once per change.
    const done = await answerGivenBackFee(admin, chargeId, answer, adminUserId);
    revalidatePath('/admin/booking-fees');
    return done ? answerSaid(done.result, done.dueAt) : { ok: false, message: 'That didn’t go through. Nothing was changed. Please try again.' };
  }
  if (answer !== 'off') return bookingIsNotOff(admin, chargeId, answer === 'not_off_new_bill', adminUserId);
  if (look) {
    const { data, error } = await admin.rpc('booking_fee_booking_off_preview', { p_charge_id: chargeId });
    if (error) logQueryError('admin/booking-fees.confirmBookingIsOff.look', error, { chargeId });
    const result = (data as { result?: string } | null)?.result;
    const plan = result === 'ready' ? readBookingOffPlan(data) : null;
    if (plan) return { ok: true, message: '', ask: plan };
    if (error || result === 'ready') {
      return { ok: false, message: 'We couldn’t check what this would change. Nothing was changed. Please try again.' };
    }
    return carryConfirmed(result, null);
  }
  const { data, error } = await admin.rpc('booking_fee_confirm_booking_off', { p_charge_id: chargeId });
  if (error) {
    logQueryError('admin/booking-fees.confirmBookingIsOff', error, { chargeId });
    return { ok: false, message: 'That didn’t go through. Nothing was changed. Please try again.' };
  }
  const res = (data ?? {}) as { result?: string; bills?: unknown; waiting_centavos?: unknown; carried_centavos?: unknown; closed_centavos?: unknown };
  if (res.result === 'carried' || res.result === 'closed') {
    const { error: auditErr } = await admin.from('admin_audit_log').insert({
      action: res.result === 'closed' ? 'booking_fee_closed_booking_off' : 'booking_fee_carried_over',
      target_id: chargeId,
      actor_user_id: adminUserId,
      metadata: {
        table: 'booking_fee_charges',
        carried_centavos: carryCentavos(res.carried_centavos),
        // Which open bills it came off, and how much of each.
        bills: res.bills ?? [],
        waiting_centavos: carryCentavos(res.waiting_centavos),
        closed_centavos: carryCentavos(res.closed_centavos),
      },
    });
    if (auditErr) logQueryError('admin/booking-fees.confirmBookingIsOff.audit', auditErr);
  }
  revalidatePath('/admin/booking-fees');
  return carryConfirmed(res.result, readBookingOffPlan(res));
}

async function bookingIsNotOff(admin: SupabaseClient, chargeId: string, newBill: boolean, adminUserId: string): Promise<CarryFeeState> {
  const { data, error } = await admin.rpc('booking_fee_confirm_not_off', { p_charge_id: chargeId, p_new_bill: newBill });
  if (error) {
    logQueryError('admin/booking-fees.bookingIsNotOff', error, { chargeId });
    return { ok: false, message: 'That didn’t go through. Nothing was changed. Please try again.' };
  }
  const res = (data ?? {}) as { result?: string; due_at?: string; bills?: number; refunds?: number };
  if (res.result === 'order_closed') return { ...notOffConfirmed(res.result, null), ...(newBill ? {} : { needsNewBill: true as const }) };
  // A fee that was refunded meanwhile waits for "Forgive it" or "Bill it again": nothing is due, so the supplier is not told.
  if (res.result === 'due_again' || res.result === 'refund_waits') {
    const { error: auditErr } = await admin.from('admin_audit_log').insert({
      action: 'booking_fee_due_again_booking_not_off',
      target_id: chargeId,
      actor_user_id: adminUserId,
      metadata: { table: 'booking_fee_charges', due_at: res.due_at ?? null, bills: res.bills ?? null, refunds: res.refunds ?? null, new_bill: newBill },
    });
    if (auditErr) logQueryError('admin/booking-fees.bookingIsNotOff.audit', auditErr);
    if (res.result === 'due_again') await tellShopFeeIsDueAgain(admin, chargeId);
  }
  revalidatePath('/admin/booking-fees');
  return notOffConfirmed(res.result, res.due_at ?? null, res.refunds ?? 0);
}
