import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { emitNotification, type EmitNotificationArgs } from '@/lib/notification-emit';
import { holdersOfTheClient } from '@/lib/shop-notice-people';

/**
 * WHO IN A SHOP HEARS ABOUT ONE CLIENT: the shop's owner, and whoever holds that client (owner 27 Aug: the staff who
 * handles the event handles it fully, the owner keeps oversight).
 *
 * "Holds" is read, never guessed. A person the conversation is with (`covering_member_id`, else `handled_by_member_id`)
 * is the holder. With nobody named there, it is each Account or Branch Manager the client's card or a hand-over gives it
 * to, by the database's own rule (`chat_shop_team_user_ids`). A paused or removed seat is on neither list, and a Helper,
 * Marketing or Event Crew seat never is.
 *
 * ⚠ NEVER for what only the owner or a Shop Manager may see: the booking fee, the plan, gifts bought, refunds, disputes.
 * Those keep `emitNotification` with the owner alone.
 */
export async function readClientHolders(admin: SupabaseClient, args: { vendorProfileId: string; eventId: string }): Promise<string[]> {
  const [team, seats, thread] = await Promise.all([
    admin.rpc('chat_shop_team_user_ids', { p_vendor_profile_id: args.vendorProfileId, p_event_id: args.eventId }),
    admin
      .from('vendor_team_members')
      .select('vendor_team_member_id, user_id, role')
      .eq('vendor_profile_id', args.vendorProfileId)
      .is('deactivated_at', null),
    admin
      .from('chat_threads')
      .select('covering_member_id, handled_by_member_id')
      .eq('event_id', args.eventId)
      .eq('vendor_profile_id', args.vendorProfileId)
      .eq('kind', 'supplier')
      .limit(1)
      .maybeSingle(),
  ]);
  const refused = team.error ?? seats.error ?? thread.error;
  // A read that fails tells the owner alone, as before: narrower, never somebody the client is not with.
  if (refused) {
    logQueryError('readClientHolders', refused, { vendor_profile_id: args.vendorProfileId, event_id: args.eventId }, 'graceful_degrade');
    return [];
  }
  const t = thread.data as { covering_member_id: string | null; handled_by_member_id: string | null } | null;
  return holdersOfTheClient({
    seats: (seats.data ?? []) as Array<{ vendor_team_member_id: string; user_id: string; role: string }>,
    withClient: ((team.data ?? []) as Array<string | null>).filter((id): id is string => typeof id === 'string'),
    handlerSeat: t?.covering_member_id ?? t?.handled_by_member_id ?? null,
  });
}

export type ShopNoticeArgs = Omit<EmitNotificationArgs, 'userId' | 'eventId'> & {
  vendorProfileId: string;
  eventId: string;
  /** The shop's owner, already read by the caller. */
  userId: string;
  /** Where the holder answers this, when it is not where the owner does (the owner's Today lists every client). */
  holderUrl?: string;
  /** Somebody who did this themselves is not told of it. */
  except?: string | null;
};

/**
 * One notice about one client: to the owner, and to whoever holds the client. Never twice to one person. The owner's copy is
 * what it always was, email included; the holder's stays in the app (`inAppOnly`).
 */
export async function emitShopNotice(args: ShopNoticeArgs): Promise<void> {
  const { vendorProfileId, holderUrl, except, userId, ...notice } = args;
  const holders = await readClientHolders(createAdminClient(), { vendorProfileId, eventId: args.eventId }).catch((e: unknown) => {
    console.error('[emitShopNotice] who holds the client could not be read:', e);
    return [] as string[];
  });
  if (userId !== except) await emitNotification({ ...notice, userId });
  for (const holder of holders) {
    if (holder === userId || holder === except) continue;
    await emitNotification({ ...notice, relatedUrl: holderUrl ?? notice.relatedUrl, userId: holder, inAppOnly: true });
  }
}
