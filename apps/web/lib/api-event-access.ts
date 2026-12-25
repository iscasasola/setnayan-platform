import type { SupabaseClient } from '@supabase/supabase-js';

import { fetchEventViewer, viewerAreaLevel } from '@/lib/event-viewer.server';
import { eventTimezoneFromCoords } from '@/lib/event-timezone.server';
import { venueForViewer, type VenueFields } from '@/lib/venue-disclosure';
import type { RsvpStatus } from '@/lib/guests';

/**
 * WHAT A KEY MAY READ OF AN EVENT — what its owner may read in the app, no more. The API reads with the server's rights,
 * so it asks here first: the key's owner is one more person on the event, not a new kind of reader.
 */

/** The guest list: the hosts, and a seat the hosts opened Guests for (the guest page's own question). */
export async function mayReadGuestList(admin: SupabaseClient, eventId: string, userId: string): Promise<boolean> {
  return viewerAreaLevel(await fetchEventViewer(admin, eventId, userId), 'guest_list') !== null;
}

/** The event as this member may see it: the address opens for a guest by the invitation's own rule (`venueIsOpen`). */
export async function eventForMember<T extends VenueFields & { event_date?: string | null }>(
  admin: SupabaseClient,
  event: T,
  member: { member_type: string; guest_id?: string | null } | null,
): Promise<T> {
  const isHost = member?.member_type === 'couple' || member?.member_type === 'coordinator';
  let rsvpStatus: RsvpStatus | null = null;
  if (!isHost && member?.guest_id) {
    // An unread reply stays null: the address waits.
    const { data, error } = await admin.from('guests').select('rsvp_status').eq('guest_id', member.guest_id).is('deleted_at', null).maybeSingle();
    if (error) console.error('[supabase-error] lib/api-event-access.ts · from:guests.select', error);
    rsvpStatus = (data?.rsvp_status as RsvpStatus | undefined) ?? null;
  }
  return venueForViewer(event, {
    isHost,
    rsvpStatus,
    eventDate: event.event_date ?? null,
    timeZone: eventTimezoneFromCoords(event.venue_latitude ?? null, event.venue_longitude ?? null),
  });
}
