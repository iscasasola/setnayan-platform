import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { emitNotification } from '@/lib/notification-emit';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * Tell a SHOP, in the app only, how Setnayan answered something it sent (admin supplier slice, owner 2026-10-28):
 * a name / web-address request (Approve · Decline + reason) or a flagged service-card photo (Needs a fix + reason).
 *
 * ⛔ IN-APP ONLY. `supplier_request_answered` is NOT on the email allowlist (lib/notification-emit.ts) — owner rule
 * 2026-10-11: no new emails without his word. Fail-soft: the decision already committed; a lost notice is logged,
 * never thrown back over a decision that happened.
 *
 * The recipients are read from the SHOP row (its owner) and the request's own row (who asked), never from a form.
 */
export async function tellShopRequestAnswered(args: {
  vendorProfileId: string;
  title: string;
  body: string;
  relatedUrl?: string;
  /** Who asked, when it wasn't the owner: told too, while they still have a seat here. */
  askedBy?: string | null;
}): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from('vendor_profiles')
      .select('user_id')
      .eq('vendor_profile_id', args.vendorProfileId)
      .maybeSingle();
    if (error) {
      logQueryError('tellShopRequestAnswered', error, { vendor_profile_id: args.vendorProfileId }, 'graceful_degrade');
      return;
    }
    const owner = (data as { user_id?: string | null } | null)?.user_id;
    const to = new Set(owner ? [owner] : []);
    if (args.askedBy && args.askedBy !== owner) {
      const seat = await admin
        .from('vendor_team_members')
        .select('user_id')
        .eq('vendor_profile_id', args.vendorProfileId)
        .eq('user_id', args.askedBy)
        .is('deactivated_at', null)
        .maybeSingle();
      if (seat.error) logQueryError('tellShopRequestAnswered.asker', seat.error, { vendor_profile_id: args.vendorProfileId }, 'graceful_degrade');
      else if (seat.data) to.add(args.askedBy);
    }
    for (const userId of to)
      await emitNotification({
        userId,
        type: 'supplier_request_answered',
        title: args.title,
        body: args.body,
        relatedUrl: args.relatedUrl ?? '/vendor-dashboard',
      });
  } catch (e) {
    console.error('[supplier-request-notify] failed', e);
  }
}
