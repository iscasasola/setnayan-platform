import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { routes } from '@/lib/routes';
import { emitNotification, type EmitNotificationArgs } from '@/lib/notification-emit';
import { reportSettledWords } from '@/lib/force-majeure';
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
 * ⚠ NEVER for what only the owner or a Shop Manager may see: the booking fee, the plan, gifts bought, refunds, a delivery
 * dispute. Those keep `emitNotification` with the owner alone. A problem the hosts report has its own list (`tellShopOfReport`).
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

/** Who in the shop hears about a reported problem: the owner, every live Shop Manager and whoever holds the client. */
export async function readReportPeople(args: { vendorProfileId: string; eventId: string }): Promise<{ owner: string | null; people: Set<string>; eventName: string }> {
  const admin = createAdminClient();
  const [shop, managers, event, holders] = await Promise.all([
    admin.from('vendor_profiles').select('user_id').eq('vendor_profile_id', args.vendorProfileId).maybeSingle(),
    admin.from('vendor_team_members').select('user_id').eq('vendor_profile_id', args.vendorProfileId).in('role', ['owner', 'admin']).is('deactivated_at', null),
    admin.from('events').select('display_name').eq('event_id', args.eventId).maybeSingle(),
    readClientHolders(admin, args),
  ]);
  for (const r of [shop, managers, event]) if (r.error) logQueryError('readReportPeople', r.error, { vendor_profile_id: args.vendorProfileId, event_id: args.eventId }, 'graceful_degrade');
  const owner = (shop.data as { user_id: string | null } | null)?.user_id ?? null;
  const people = new Set([owner, ...((managers.data ?? []) as Array<{ user_id: string | null }>).map((m) => m.user_id), ...holders].filter((id): id is string => Boolean(id)));
  const eventName = (event.data as { display_name: string | null } | null)?.display_name?.trim() || 'One of your clients';
  return { owner, people, eventName };
}

/**
 * A PROBLEM THE HOSTS REPORTED TO SETNAYAN about one booking: the owner, every live Shop Manager and whoever holds the client
 * are told, once each. The owner's copy is emailed as it always was; everybody else's stays in the app. What it is about is said; what the hosts wrote never is (they read that on the form).
 */
export async function tellShopOfReport(args: {
  vendorProfileId: string;
  eventId: string;
  about: string | null;
  except?: string | null;
  /** A report about the delivery (`lib/booking-report.ts`): the shop reads the hosts' words on the client, and nobody is emailed. */
  theyReadIt?: boolean;
}): Promise<void> {
  const { owner, people, eventName } = await readReportPeople(args);
  for (const userId of people) {
    if (userId === args.except) continue;
    await emitNotification({
      userId,
      eventId: args.eventId,
      type: 'dispute_filed',
      title: `${eventName} reported a problem`,
      body: `${args.about ? `${args.about}. ` : ''}They sent it to Setnayan, who looks at it and writes to you if anything is needed. ${args.theyReadIt ? 'What they wrote is on the client’s page, and you' : 'You'} can talk to them in your chat.`,
      relatedUrl: routes.vendorDashboard.clients.detail(args.eventId),
      ...(userId === owner && !args.theyReadIt ? {} : { inAppOnly: true }),
    });
  }
}

/**
 * SETNAYAN SETTLED THAT PROBLEM: the same people of the shop hear how, in the app. `note` is what the hosts read too; the
 * desk's box says so to whoever writes it (`REPORT_NOTE_IS_READ_BY`).
 */
export async function tellShopReportSettled(args: { vendorProfileId: string; eventId: string; outcome: string; note: string | null; except?: string | null }): Promise<void> {
  const { people, eventName } = await readReportPeople(args);
  for (const userId of people) {
    if (userId === args.except) continue;
    await emitNotification({
      userId,
      eventId: args.eventId,
      type: 'dispute_resolved',
      ...reportSettledWords({ eventName, outcome: args.outcome, note: args.note }),
      relatedUrl: routes.vendorDashboard.clients.detail(args.eventId),
      inAppOnly: true,
    });
  }
}

/** THE HOSTS SAY IT IS SORTED: everybody who heard of the report hears that it is closed, once, in the app. */
export async function tellShopItIsSorted(args: { vendorProfileId: string; eventId: string; except?: string | null }): Promise<void> {
  const { people, eventName } = await readReportPeople(args);
  for (const userId of people) {
    if (userId === args.except) continue;
    await emitNotification({
      userId,
      eventId: args.eventId,
      type: 'completion_accepted',
      title: `${eventName} say it’s sorted`,
      body: 'They got everything, and the problem they reported is closed.',
      relatedUrl: routes.vendorDashboard.clients.detail(args.eventId),
      inAppOnly: true,
    });
  }
}
