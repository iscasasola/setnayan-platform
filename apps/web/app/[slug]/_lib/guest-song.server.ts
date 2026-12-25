import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * 🎵 THE SONG THIS GUEST ALREADY ASKED FOR (guest walk, 25 Dec 2026): opening the reply again showed an empty song box,
 * as if the first one had never arrived. Their OWN newest request on this event, and nobody else's. A song they send
 * again unchanged stays one request (`event_song_requests_one_per_song`).
 *
 * A read that fails is logged and answers null: the box is then empty, and an empty box asks nothing and removes nothing.
 */
export async function readGuestSong(
  admin: SupabaseClient,
  eventId: string,
  guestId: string,
): Promise<{ title: string; artist: string } | null> {
  const { data, error } = await admin
    .from('event_song_requests')
    .select('created_at, songs(title, artist)')
    .eq('event_id', eventId)
    .eq('guest_id', guestId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    logQueryError('readGuestSong', error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const song = (data as unknown as { songs: { title: string | null; artist: string | null } | null } | null)?.songs;
  return song?.title ? { title: song.title, artist: song.artist ?? '' } : null;
}
