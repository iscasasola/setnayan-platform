import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { BOOKED_EVENT_VENDOR_STATUSES } from './booked-status';
import { ENTOURAGE_COLUMNS } from './entourage';
import { emitNotification } from './notification-emit';
import { helperLinkAnswer, type HelperLinkAnswer } from './helper-link';
import { peopleWithAccessHref } from './people-with-access-href';
import { logQueryError } from './supabase/error-detect';

/** What the link says to this account. `unread` = it could not be checked, and nothing is claimed. `shopDoor` = the door is their shop's. */
export async function readHelperLinkAnswer(
  admin: SupabaseClient,
  seat: { event_id: string; guest_id: string },
  userId: string,
): Promise<{ answer: HelperLinkAnswer | 'unread'; shopDoor: boolean }> {
  const [own, saved, mine, team] = await Promise.all([
    admin.from('event_members').select('member_type, guest_id').eq('event_id', seat.event_id).eq('user_id', userId).maybeSingle(),
    admin.from('event_members').select('user_id').eq('event_id', seat.event_id).eq('guest_id', seat.guest_id).maybeSingle(),
    admin.from('vendor_profiles').select('vendor_profile_id').eq('user_id', userId),
    admin.from('vendor_team_members').select('vendor_profile_id').eq('user_id', userId).is('deactivated_at', null),
  ]);
  const shops = [...(mine.data ?? []), ...(team.data ?? [])].map((s) => s.vendor_profile_id as string);
  const booked = shops.length
    ? await admin.from('event_vendors').select('vendor_id').eq('event_id', seat.event_id).in('marketplace_vendor_id', shops).in('status', [...BOOKED_EVENT_VENDOR_STATUSES]).limit(1)
    : { data: [], error: null };
  const error = own.error ?? saved.error ?? mine.error ?? team.error ?? booked.error;
  if (error) {
    logQueryError('readHelperLinkAnswer', error, { eventId: seat.event_id }, 'graceful_degrade');
    return { answer: 'unread', shopDoor: false };
  }
  const inABookedShop = (booked.data ?? []).length > 0;
  return {
    answer: helperLinkAnswer({
      seatGuestId: seat.guest_id,
      own: own.data as { member_type: string; guest_id: string | null } | null,
      savedTo: (saved.data?.user_id as string | null | undefined) ?? null,
      userId,
      inABookedShop,
    }),
    shopDoor: inABookedShop && !['couple', 'coordinator'].includes(own.data?.member_type as string),
  };
}

/** Every host reads which account took the link, in the app only (`cohost_added` is on no email list). */
export async function tellTheHostsAHelperJoined(admin: SupabaseClient, seat: { event_id: string; guest_id: string }, userId: string): Promise<void> {
  const [hosts, guest, who] = await Promise.all([
    admin.from('event_members').select('user_id').eq('event_id', seat.event_id).eq('member_type', 'couple'),
    admin.from('guests').select(ENTOURAGE_COLUMNS).eq('guest_id', seat.guest_id).maybeSingle(),
    admin.from('users').select('display_name, email').eq('user_id', userId).maybeSingle(),
  ]);
  const error = hosts.error ?? guest.error ?? who.error;
  if (error) logQueryError('tellTheHostsAHelperJoined', error, { eventId: seat.event_id }, 'graceful_degrade');
  const g = guest.data as { display_name: string | null; first_name: string | null; last_name: string | null } | null;
  const name = g?.display_name?.trim() || [g?.first_name, g?.last_name].filter(Boolean).join(' ').trim() || 'Your helper';
  const account = who.data?.display_name?.trim() || who.data?.email;
  for (const h of hosts.data ?? []) {
    if (!h.user_id) continue;
    await emitNotification({
      userId: h.user_id as string,
      type: 'cohost_added',
      title: `${name} joined to help`,
      body: account ? `Joined as ${account}. Not the right person? Remove them in People with access.` : 'See who it is in People with access.',
      relatedUrl: peopleWithAccessHref(seat.event_id),
      eventId: seat.event_id,
    });
  }
}
