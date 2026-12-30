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
import { routes } from '@/lib/routes';
import { tellShopReportSettled } from '@/lib/shop-notice.server';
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
