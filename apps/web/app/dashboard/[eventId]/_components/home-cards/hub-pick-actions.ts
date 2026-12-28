'use server';

/**
 * 🎛 "PICK WHAT SHOWS" — THE READ, ON THE TAP (owner 2026-10-25: the sheet chooses ONE stage — Save the Date ·
 * Invitation · The Day · Post Event). Reads the event's pin and the stage its date gives, nothing else; the WRITE is
 * the shipped `setLaunchPhase` (`website/editor/actions.ts`), the one the Maker's "Which version guests see" calls.
 *
 * 🔒 The Event Hub part on Edit — the question `setLaunchPhase` itself asks first, so the sheet never offers a choice
 * the viewer could not make. A failed read is said, never guessed (an unread pin is not "Automatic").
 */
import { venueTimezone } from '@/lib/event-clock.server';
import { clockRowOf } from '@/lib/event-clock';
import { createClient } from '@/lib/supabase/server';
import { mayChangePart } from '@/lib/host-gate';
import { resolveHubStage } from '@/lib/event-hub-control';
import { manualLaunchPhase } from '@/lib/invitation-widgets';
import type { HomeHubPickRead } from './hub-pick-types';

export async function readHomeHubPick(eventId: string): Promise<HomeHubPickRead> {
  if (typeof eventId !== 'string' || eventId.length === 0) return { ok: false, reason: 'unread' };
  if (!(await mayChangePart(eventId, 'invitations').catch(() => false))) return { ok: false, reason: 'not_host' };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('events')
    .select('launch_mode, manual_phase, event_date, event_date_precision, event_end_date, cleared_at, slug, std_invitation_launch_date, venue_latitude, venue_longitude')
    .eq('event_id', eventId)
    .maybeSingle();
  if (error || !data) return { ok: false, reason: 'unread' };
  const e = data as Record<string, string | null>;
  return {
    ok: true,
    pinned: manualLaunchPhase(e.launch_mode, e.manual_phase),
    byDate: resolveHubStage({
      measured: true,
      eventDate: e.event_date ?? null,
      datePrecision: e.event_date_precision ?? null,
      eventEndDate: e.event_end_date ?? null,
      clearedAt: e.cleared_at ?? null,
      venueTz: venueTimezone(clockRowOf(data)),
      slug: e.slug ?? null,
      invitationLaunchDate: e.std_invitation_launch_date ?? null,
    }),
  };
}
