import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { emitNotification } from '@/lib/notification-emit';
import { giftStoreHref } from '@/lib/agree-gifts';
import { giftStopWords } from '@/lib/gift-stop-words';
import { customerCardHref } from '@/lib/upcoming-schedule-door';

const GIFT_PAGE = '/vendor-dashboard/shop/promote';

/**
 * A TEAMMATE WAS STOPPED AT THE YES BECAUSE THE SHOP HAS NO GIFT LEFT, and they may not buy one: the owner is told, once
 * per booking ask. Pressing again says nothing more; a new ask of the same couple is told again. The door is the gift page with the
 * client's page as the way back. Never throws: the answer on the screen does not wait for it.
 */
export async function tellOwnerTheGiftIsMissing(args: { eventVendorId: string; shopId: string; eventId: string; actorId: string; giftCode: string | null }): Promise<void> {
  try {
    const admin = createAdminClient();
    const [shop, ask, event, actor] = await Promise.all([
      admin.from('vendor_profiles').select('user_id').eq('vendor_profile_id', args.shopId).maybeSingle(),
      admin.from('event_vendors').select('lock_requested_at').eq('vendor_id', args.eventVendorId).maybeSingle(),
      admin.from('events').select('display_name').eq('event_id', args.eventId).maybeSingle(),
      admin.from('users').select('display_name').eq('user_id', args.actorId).maybeSingle(),
    ]);
    const owner = (shop.data as { user_id: string | null } | null)?.user_id ?? null;
    const askedAt = (ask.data as { lock_requested_at: string | null } | null)?.lock_requested_at ?? null;
    if (!owner || !askedAt || owner === args.actorId) {
      if (shop.error || ask.error) logQueryError('tellOwnerTheGiftIsMissing', shop.error ?? ask.error, { event_vendor_id: args.eventVendorId }, 'graceful_degrade');
      return;
    }
    const told = await admin
      .from('notifications')
      .select('notification_id')
      .eq('user_id', owner)
      .eq('event_id', args.eventId)
      .eq('type', 'lock_request_received')
      .like('related_url', `${GIFT_PAGE}%`)
      .gte('created_at', askedAt)
      .limit(1);
    // Not known whether it was said: a second notice is worse than the one the teammate can give in person.
    if (told.error) return logQueryError('tellOwnerTheGiftIsMissing.told', told.error, { event_vendor_id: args.eventVendorId }, 'graceful_degrade');
    if ((told.data ?? []).length > 0) return;
    await emitNotification({
      userId: owner,
      type: 'lock_request_received',
      ...giftStopWords({
        teammate: (actor.data as { display_name: string | null } | null)?.display_name ?? null,
        couple: (event.data as { display_name: string | null } | null)?.display_name ?? null,
      }),
      relatedUrl: giftStoreHref(args.giftCode, customerCardHref(args.eventId, 'details')),
      eventId: args.eventId,
      inAppOnly: true,
    });
  } catch (e) {
    console.error('[tellOwnerTheGiftIsMissing] failed:', e);
  }
}
