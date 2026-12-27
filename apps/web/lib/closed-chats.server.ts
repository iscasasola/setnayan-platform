import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { closedChatsWords } from '@/lib/closed-chats';
import type { ModeratorPermissions } from '@/lib/delegate-areas';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readSupplierSeatKind } from '@/lib/supplier-seat.server';

/** Why the event's supplier chats are closed to this person, in words; null = they are not (or it could not be read). */
export async function readClosedChatsWords(supabase: SupabaseClient, eventId: string, userId: string): Promise<string | null> {
  const [supplierSeat, seat] = await Promise.all([
    readSupplierSeatKind(eventId, userId),
    supabase
      .from('event_moderators')
      .select('role_subtype, permissions_json')
      .eq('event_id', eventId)
      .eq('user_id', userId)
      .not('accepted_at', 'is', null)
      .is('removed_at', null)
      .maybeSingle(),
  ]);
  if (seat.error) logQueryError('readClosedChatsWords', seat.error, { event_id: eventId }, 'graceful_degrade');
  const own = seat.data as { role_subtype: string; permissions_json: ModeratorPermissions | null } | null;
  return closedChatsWords({ supplierSeat, roleSubtype: own?.role_subtype ?? null, permissions: own?.permissions_json ?? null });
}
