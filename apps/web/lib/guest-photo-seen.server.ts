import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';

/** 👁 This guest opened this photo of them, in Memories: the first time only (`photo_tags.seen_at`). Never throws — a
 *  missed mark never costs a guest their photo. `guestId` comes from their pass, never from the request. */
export async function markPhotoSeen(
  admin: SupabaseClient,
  i: { eventId: string; guestId: string; sourceTable: 'papic_photos' | 'papic_guest_captures'; sourceId: string },
): Promise<void> {
  try {
    const { error } = await admin
      .from('photo_tags')
      .update({ seen_at: new Date().toISOString() })
      .eq('event_id', i.eventId)
      .eq('guest_id', i.guestId)
      .eq('source_table', i.sourceTable)
      .eq('source_id', i.sourceId)
      .is('removed_at', null)
      .is('seen_at', null);
    if (error) logQueryError('markPhotoSeen', error, { event_id: i.eventId }, 'graceful_degrade');
  } catch {
    // The photo is already on their screen.
  }
}
