import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';

/** A vote to take a manager off a shop's team: the shop and the person. */
export type RemovalVote = { shopId: string; userId: string };

/** The open vote, when it is one to remove somebody. Null for any other vote, and when it could not be read. */
export async function openRemovalVote(supabase: SupabaseClient, motionId: string): Promise<RemovalVote | null> {
  const { data, error } = await supabase
    .from('vendor_admin_motions')
    .select('vendor_profile_id, target_user_id, kind')
    .eq('motion_id', motionId)
    .eq('status', 'open')
    .maybeSingle();
  if (error) logQueryError('team-vote-removal.openRemovalVote', error);
  if (!data || data.kind !== 'remove') return null;
  return { shopId: data.vendor_profile_id as string, userId: data.target_user_id as string };
}

/**
 * Did the vote take the person off the team?
 *
 * 🔑 The vote's row belongs to the person's seat, so it goes with the seat: a removal that passed answers an EMPTY row,
 * never 'executed'. The team itself is asked. A vote still open or refused, or a team that could not be read (the
 * voter's own seat is always on it, so an empty list is a list we could not see), is a no — nobody is signed out on a guess.
 */
export async function removedByVote(
  supabase: SupabaseClient,
  removal: RemovalVote,
  answer: { status?: string | null } | null,
): Promise<boolean> {
  if (answer?.status === 'open' || answer?.status === 'rejected') return false;
  const { data, error } = await supabase
    .from('vendor_team_members')
    .select('user_id')
    .eq('vendor_profile_id', removal.shopId);
  if (error || !data) {
    if (error) logQueryError('team-vote-removal.removedByVote', error);
    return false;
  }
  return data.length > 0 && !data.some((m) => m.user_id === removal.userId);
}
