'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { emitNotification } from '@/lib/notification-emit';
import {
  FLAG_STATUS_LABEL,
  isResolutionAction,
  type ResolutionAction,
} from '@/lib/force-majeure';

// Shared admin gate (require-admin.ts) — identical contract to the local
// requireAdmin this file used to duplicate (login redirect · Forbidden throw).
import { requireAdminAction as requireAdmin } from '@/lib/admin/require-admin';
import { decideBookingEnd } from '@/lib/booking-end.server';
import { routes } from '@/lib/routes';
import { createClient } from '@/lib/supabase/server';
import { tellShopReportSettled } from '@/lib/shop-notice.server';

/**
 * "Is this booking over?" The two sides didn't agree, or nobody answered in 3 days. The database decides on the admin's own
 * session, with a reason both sides read. It says nothing about the shop's booking fee: that is answered on Booking fees.
 */
async function decideEndAsk(formData: FormData, userId: string) {
  const askId = nullIfBlank(formData.get('ask_id')) ?? '';
  const ended = formData.get('booking_end') === 'ended';
  const reason = nullIfBlank(formData.get('reason')) ?? '';
  const back = (ok: boolean, msg: string): never =>
    redirect(ok ? `/admin/force-majeure?saved=1&msg=${encodeURIComponent(msg)}` : `/admin/force-majeure?error=1&msg=${encodeURIComponent(msg)}#booking-end-${encodeURIComponent(askId)}`);
  if (reason.length < 3) back(false, 'Write why. Both sides read it.');
  const { result } = await decideBookingEnd(await createClient(), { askId, ended, reason: reason.slice(0, 1000) });
  if (result === 'ended' || result === 'stands') {
    const { error } = await createAdminClient().from('admin_audit_log').insert({
      action: result === 'ended' ? 'booking_ended_by_setnayan' : 'booking_end_ask_refused',
      target_id: askId,
      actor_user_id: userId,
      metadata: { table: 'booking_end_asks', reason: reason.slice(0, 1000) },
    });
    if (error) console.error('[force-majeure] the audit row was not written:', error.message);
    revalidatePath('/admin/force-majeure');
    revalidatePath('/admin/booking-fees');
    back(true, result === 'ended' ? 'The booking ended. Both sides were told.' : 'The booking stands. Both sides were told.');
  }
  back(false, END_REFUSED[result] ?? 'That didn’t go through. Nothing changed. Try again.');
}

const END_REFUSED: Record<string, string> = {
  reason_needed: 'Write why. Both sides read it.',
  your_own_booking: 'You are on one side of this booking, so another admin has to answer it.',
  still_with_them: 'The two sides still have time to answer. Nothing changed.',
  already_closed: 'This was answered already. Nothing changed.',
  not_found: 'This ask is gone. Reload the page.',
  day_came: 'The day has come, so this booking can’t be ended here. Nothing changed.',
  not_booked: 'This booking is not booked any more. Nothing changed.',
  not_yours: 'You can’t answer this one. Nothing changed.',
};

function nullIfBlank(raw: FormDataEntryValue | null): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim();
  return t.length > 0 ? t : null;
}

/**
 * "Take ownership" — sets the admin handler and moves a still-`open` flag
 * to `under_review`. Idempotent: re-clicking just rewrites the same handler.
 * Re-taking ownership of a resolved row is allowed but doesn't change
 * status (admin may be re-opening their notes); a resolution action is
 * required to flip the status back to a resolution lane.
 */
export async function takeOwnership(formData: FormData) {
  const { userId } = await requireAdmin();
  const flagId = formData.get('flag_id');
  if (typeof flagId !== 'string' || flagId.length === 0) {
    throw new Error('Invalid input');
  }

  const admin = createAdminClient();

  // Promote to `under_review` only if the flag is still `open`. Anything
  // already resolved keeps its existing status; we just overwrite the handler.
  const { data: existing } = await admin
    .from('force_majeure_flags')
    .select('status')
    .eq('flag_id', flagId)
    .maybeSingle();

  const payload: Record<string, string | null> = {
    admin_handler_user_id: userId,
  };
  if (existing && (existing.status as string) === 'open') {
    payload.status = 'under_review';
  }

  const { error } = await admin
    .from('force_majeure_flags')
    .update(payload)
    .eq('flag_id', flagId);
  if (error) throw new Error(error.message);

  revalidatePath(`/admin/force-majeure/${flagId}`);
  revalidatePath('/admin/force-majeure');
}

/**
 * Apply one of the six resolution actions to a flag. Captures resolution
 * notes (required for refund/partial-credit, optional otherwise to stay
 * out of the admin's way) and stamps resolved_at = now() so the SLA
 * countdown stops in the queue view.
 *
 * Also notifies the couple_user_id so they see the resolution land in
 * their notifications drawer and (if Resend is configured) their inbox.
 */
export async function resolveFlag(formData: FormData) {
  const { userId } = await requireAdmin();
  if (formData.get('booking_end')) return decideEndAsk(formData, userId);
  const flagId = formData.get('flag_id');
  const action = formData.get('action');
  const notes = nullIfBlank(formData.get('resolution_notes'));

  if (typeof flagId !== 'string' || flagId.length === 0) {
    throw new Error('Invalid input');
  }
  // A8·E-13: a refusal is said on the flag's own page (the app-wide `?error=` + `msg` toast) — a production build
  // hides a thrown server-action message behind the crash page.
  const refuse: (msg: string) => never = (msg) =>
    redirect(`/admin/force-majeure/${encodeURIComponent(flagId)}?error=1&msg=${encodeURIComponent(msg)}`);
  if (!isResolutionAction(action)) {
    refuse('Pick how it was resolved, then press again.');
  }
  // Encourage notes for the financial outcomes so there's an audit trail.
  if ((action === 'refund_issued' || action === 'partial_credit') && !notes) {
    refuse(`${FLAG_STATUS_LABEL[action as ResolutionAction]} needs notes — record the amount + payment channel.`);
  }

  const admin = createAdminClient();
  const newStatus: ResolutionAction = action;
  const { data: updated, error } = await admin
    .from('force_majeure_flags')
    .update({
      status: newStatus,
      resolution_notes: notes,
      resolved_at: new Date().toISOString(),
      admin_handler_user_id: userId, // ensure the resolver is on the row
    })
    .eq('flag_id', flagId)
    // A8·E-2: a resolved flag is closed to re-resolution (like resolveDispute's
    // open-only guard) — otherwise a second press overwrites the refund record
    // and tells the couple again.
    .is('resolved_at', null)
    .select('flag_id, public_id, event_id, couple_user_id, event_vendor_id')
    .maybeSingle();
  if (error) refuse('Couldn’t save the resolution. Nothing changed. Try again.');
  if (!updated) refuse('This flag is already resolved. Nothing was changed.');

  // Notify the couple. The notification type list is small; `order_quoted`
  // already serves "admin update needs your attention" elsewhere in the app.
  if (updated?.couple_user_id) {
    try {
      await emitNotification({
        userId: updated.couple_user_id as string,
        type: 'order_quoted',
        title: `Your dispute ${updated.public_id} is ${FLAG_STATUS_LABEL[newStatus].toLowerCase()}`,
        body:
          notes ??
          `An admin reviewed your flag and applied the following resolution: ${FLAG_STATUS_LABEL[newStatus]}.`,
        relatedUrl: routes.dashboard.disputes(updated.event_id as string),
      });
    } catch (e) {
      console.error('[force-majeure] couple notification failed:', e);
    }
  }

  // The supplier it was about hears the same outcome and the same words. One the hosts added themselves has no shop to tell.
  if (updated?.event_vendor_id) {
    try {
      const { data: booking, error: bookingError } = await admin
        .from('event_vendors')
        .select('marketplace_vendor_id')
        .eq('vendor_id', updated.event_vendor_id as string)
        .maybeSingle();
      if (bookingError) console.error('[force-majeure] the reported booking could not be read:', bookingError.message);
      const shop = (booking as { marketplace_vendor_id: string | null } | null)?.marketplace_vendor_id;
      if (shop) await tellShopReportSettled({ vendorProfileId: shop, eventId: updated.event_id as string, outcome: FLAG_STATUS_LABEL[newStatus], note: notes, except: updated.couple_user_id as string | null });
    } catch (e) {
      console.error('[force-majeure] supplier notification failed:', e);
    }
  }

  revalidatePath(`/admin/force-majeure/${flagId}`);
  revalidatePath('/admin/force-majeure');
}
