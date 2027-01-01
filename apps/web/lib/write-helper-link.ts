import type { SupabaseClient } from '@supabase/supabase-js';
import { HELPER_LINK_DAYS, HELPER_SEAT_KIND } from './helper-link';

/**
 * 🔗 One live link a seat. A link that still runs is kept, so a second press hands out the same one; a new one is made only after it
 * ran out. Token, day sent and last day go in one write, and only while the seat still waits: nobody in it, not taken away, a
 * limited helper's. Nothing else of the seat is written.
 */
export async function writeHelperLink(admin: SupabaseClient, eventId: string, guestId: string, newToken: () => string): Promise<'made' | 'not_waiting' | 'failed'> {
  const waiting = () =>
    admin
      .from('event_moderators')
      .select('moderator_id, invitation_token, invitation_expires_at')
      .eq('event_id', eventId)
      .eq('guest_id', guestId)
      .eq('role_subtype', HELPER_SEAT_KIND)
      .is('user_id', null)
      .is('removed_at', null)
      .maybeSingle();
  const { data: seat, error } = await waiting();
  if (error) return 'failed';
  if (!seat) return 'not_waiting';
  const now = Date.now();
  if (seat.invitation_token && seat.invitation_expires_at && Date.parse(seat.invitation_expires_at) > now) return 'made';
  let write = admin
    .from('event_moderators')
    .update({
      invitation_token: newToken(),
      invitation_sent_at: new Date(now).toISOString(),
      invitation_expires_at: new Date(now + HELPER_LINK_DAYS * 86_400_000).toISOString(),
      updated_at: new Date(now).toISOString(),
    })
    .eq('moderator_id', seat.moderator_id)
    .eq('role_subtype', HELPER_SEAT_KIND)
    .is('user_id', null)
    .is('removed_at', null);
  // Two hosts pressing at once: the second write finds the first one's link and keeps it.
  write = seat.invitation_token ? write.eq('invitation_token', seat.invitation_token) : write.is('invitation_token', null);
  const { data: written, error: writeError } = await write.select('moderator_id');
  if (writeError) return 'failed';
  if (written?.length) return 'made';
  const { data: after, error: afterError } = await waiting();
  if (afterError) return 'failed';
  return after?.invitation_token ? 'made' : 'not_waiting';
}
