import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { askedOnce } from '@/lib/request-once';
import { logQueryError } from '@/lib/supabase/error-detect';
import { viewerAreaLevel, type EventViewer } from '@/lib/event-viewer';
import { ghostBoothChoice, type GhostBoothChoice } from '@/lib/ghost-booths';

/**
 * 🏷 THE GHOST BOOTHS' TWO READS, ASKED ONCE PER RENDER (U13, 7 Dec 2026).
 *
 * Guests › Seats draws the seat settings (the switch and each "Not needed") and the 3D room in ONE render, and both
 * need the same two rows. `askedOnce` (lib/request-once.ts) hands both askers one read — keyed by the viewer's client,
 * so it is never shared across people — and an error stays an error for every asker.
 *
 * The answer is `ghostBoothChoice` (lib/ghost-booths.ts): an unread half is `null`, never a default, so a refused or
 * RLS-filtered booking list draws no booth instead of advertising what the couple already booked.
 */
export async function readGhostBoothChoice(
  supabase: SupabaseClient,
  eventId: string,
  viewer: EventViewer,
  callSite: string,
): Promise<GhostBoothChoice> {
  const [bookings, prefs] = await Promise.all([
    askedOnce(supabase, 'event_vendors.category', [eventId], async () =>
      supabase.from('event_vendors').select('category').eq('event_id', eventId),
    ),
    askedOnce(supabase, 'event_floor_plan.ghost_booths', [eventId], async () =>
      supabase
        .from('event_floor_plan')
        .select('ghost_booths_enabled, ghost_booths_dismissed')
        .eq('event_id', eventId)
        .maybeSingle(),
    ),
  ]);
  if (bookings.error) logQueryError(`${callSite}.ghostBookings`, bookings.error, { event_id: eventId }, 'graceful_degrade');
  if (prefs.error) logQueryError(`${callSite}.ghostPrefs`, prefs.error, { event_id: eventId }, 'graceful_degrade');
  return ghostBoothChoice({
    bookings: { rows: (bookings.data as { category: string | null }[] | null) ?? null, error: bookings.error },
    prefs: {
      row: (prefs.data as { ghost_booths_enabled?: unknown; ghost_booths_dismissed?: unknown } | null) ?? null,
      error: prefs.error,
    },
    viewerReadsBookings: viewerAreaLevel(viewer, 'vendors') !== null,
  });
}
