'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { GLOBAL_SETTINGS_TAGS } from '@/lib/global-settings-tags';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdminAction } from '@/lib/admin/require-admin';
import { adminCanRefusal } from '@/lib/admin/can.server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { carryCentavos, carryConfirmed } from '@/lib/booking-fee-carry';

export type ReviewMinState = { ok: boolean; message: string | null };

/**
 * The count at which a supplier is listed for review (owner 2026-10-12 #12:
 * admin-set, default 2, review only). It changes what the admin is SHOWN —
 * nothing is charged or sent. Audited like every other platform setting.
 */
export async function saveFeeReviewMin(_prev: ReviewMinState, formData: FormData): Promise<ReviewMinState> {
  const { userId: adminUserId } = await requireAdminAction();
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

export type CarryFeeState = { ok: boolean; message: string };

/**
 * ♻ THE BOOKING IS OFF, SO ITS PAID FEE CARRIES OVER (owner 24 Dec 2026). Only for a fee that did not move by itself:
 * the couple had already paid the supplier. The database hands the money on, once, to the shop's next booking fee
 * (`booking_fee_confirm_booking_off`); nothing is refunded and nobody is messaged. Audited.
 */
export async function confirmBookingIsOff(chargeId: string): Promise<CarryFeeState> {
  const { userId: adminUserId } = await requireAdminAction();
  const refused = await adminCanRefusal('payments', 'escalated');
  if (refused) return { ok: false, message: refused };
  if (!/^[0-9a-f-]{36}$/i.test(chargeId)) return carryConfirmed(undefined, 0);
  const admin = createAdminClient();
  const { data, error } = await admin.rpc('booking_fee_confirm_booking_off', { p_charge_id: chargeId });
  if (error) {
    logQueryError('admin/booking-fees.confirmBookingIsOff', error, { chargeId });
    return { ok: false, message: 'That didn’t go through. Nothing was changed. Please try again.' };
  }
  const res = (data ?? {}) as { result?: string; carried_centavos?: number | string };
  if (res.result === 'carried') {
    const { error: auditErr } = await admin.from('admin_audit_log').insert({
      action: 'booking_fee_carried_over',
      target_id: chargeId,
      actor_user_id: adminUserId,
      metadata: { table: 'booking_fee_charges', carried_centavos: carryCentavos(res.carried_centavos) },
    });
    if (auditErr) logQueryError('admin/booking-fees.confirmBookingIsOff.audit', auditErr);
  }
  revalidatePath('/admin/booking-fees');
  return carryConfirmed(res.result, res.carried_centavos);
}
