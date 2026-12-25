import type { SupabaseClient } from '@supabase/supabase-js';
import { isAdminProfile } from '@/lib/admin/admin-predicate';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * MAY THIS PERSON ACT FOR THIS EVENT — add a file to its folders, or open its checkout?
 *
 * Asked by `/api/upload` (a folder that names an event) and `/api/pay-rail`. The answer is the event's host side: a host
 * or a coordinator, somebody holding an accepted seat, or Setnayan staff delivering to it. Being able to open the event is
 * a different question, and nobody else has a screen that files anything under an event's own folders: guests add photos
 * through their camera seat, their own profile, a chat or a group, and suppliers through their shop's folders.
 *
 * Every read runs on the CALLER's client, so it can only ever find the caller's own rows. A read that fails is a no.
 */
export async function mayActForEvent(supabase: SupabaseClient, userId: string, eventId: string): Promise<boolean> {
  const [member, seats, profile] = await Promise.all([
    supabase.from('event_members').select('member_type').eq('event_id', eventId).eq('user_id', userId).maybeSingle(),
    supabase.rpc('current_moderator_event_ids'),
    supabase.from('users').select('is_internal, is_team_member, account_type').eq('user_id', userId).maybeSingle(),
  ]);
  if (member.error) logQueryError('mayActForEvent.member', member.error, { event_id: eventId }, 'graceful_degrade');
  if (seats.error) logQueryError('mayActForEvent.seats', seats.error, { event_id: eventId }, 'graceful_degrade');
  if (profile.error) logQueryError('mayActForEvent.profile', profile.error, {}, 'graceful_degrade');

  const type = member.error ? null : ((member.data as { member_type: string } | null)?.member_type ?? null);
  if (type === 'couple' || type === 'coordinator') return true;
  if (!seats.error && ((seats.data as string[] | null) ?? []).includes(eventId)) return true;
  return !profile.error && isAdminProfile(profile.data);
}

/**
 * MAY THIS PERSON ACT FOR THIS SHOP — add a file to its folders (`/api/upload`, a folder that names a shop)?
 *
 * The shop's owner, anyone with a live seat on its team, or Setnayan staff. Same rule as an event: being able to open the
 * shop's page is a different question. Every read answers for the CALLER only; a read that fails is a no.
 */
export async function mayActForShop(supabase: SupabaseClient, userId: string, shopId: string): Promise<boolean> {
  const [own, seats, profile] = await Promise.all([
    supabase.from('vendor_profiles').select('vendor_profile_id').eq('vendor_profile_id', shopId).eq('user_id', userId).maybeSingle(),
    supabase.rpc('current_vendor_ids', { min_role: 'viewer' }),
    supabase.from('users').select('is_internal, is_team_member, account_type').eq('user_id', userId).maybeSingle(),
  ]);
  if (own.error) logQueryError('mayActForShop.own', own.error, { vendor_profile_id: shopId }, 'graceful_degrade');
  if (seats.error) logQueryError('mayActForShop.seats', seats.error, { vendor_profile_id: shopId }, 'graceful_degrade');
  if (profile.error) logQueryError('mayActForShop.profile', profile.error, {}, 'graceful_degrade');

  if (!own.error && own.data) return true;
  if (!seats.error && ((seats.data as string[] | null) ?? []).includes(shopId)) return true;
  return !profile.error && isAdminProfile(profile.data);
}
