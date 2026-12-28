import { EVENT_CLOCK_COLUMNS } from '@/lib/event-clock';
import { knownEventDay } from '@/lib/event-date-words';
import type { SupabaseClient } from '@supabase/supabase-js';

import { fetchEventViewer, viewerAreaLevel } from '@/lib/event-viewer.server';
import { eventTimezoneFromCoords } from '@/lib/event-timezone.server';
import { venueIsOpen } from '@/lib/venue-disclosure';
import type { RsvpStatus } from '@/lib/guests';

/**
 * WHAT A KEY MAY READ OF AN EVENT — what its owner may read in the app, no more. The API reads with the server's rights,
 * so it asks here first: the key's owner is one more person on the event, not a new kind of reader.
 */

/** The guest list: the hosts, and a seat the hosts opened Guests for (the guest page's own question). */
export async function mayReadGuestList(admin: SupabaseClient, eventId: string, userId: string): Promise<boolean> {
  return viewerAreaLevel(await fetchEventViewer(admin, eventId, userId), 'guest_list') !== null;
}

/** The event's street address as this member may read it: a guest's opens by the invitation's own rule (`venueIsOpen`). */
export async function addressForMember(
  admin: SupabaseClient,
  event: { event_id: string; event_date: string | null; venue_address: string | null },
  member: { member_type: string; guest_id: string | null } | null,
): Promise<string | null> {
  if (member?.member_type === 'couple' || member?.member_type === 'coordinator') return event.venue_address;
  // The venue's day is told by its pin; an unread reply or pin leaves the address waiting on Manila's day.
  const [reply, pin] = await Promise.all([
    member?.guest_id
      ? admin.from('guests').select('rsvp_status').eq('guest_id', member.guest_id).is('deleted_at', null).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    admin.from('events').select(EVENT_CLOCK_COLUMNS).eq('event_id', event.event_id).maybeSingle(),
  ]);
  for (const r of [reply, pin]) if (r.error) console.error('[supabase-error] lib/api-event-access.ts · addressForMember', r.error);
  const open = venueIsOpen({
    rsvpStatus: (reply.data?.rsvp_status as RsvpStatus | undefined) ?? null,
    eventDate: knownEventDay(event.event_date, pin.data?.event_date_precision),
    timeZone: eventTimezoneFromCoords(pin.data?.venue_latitude ?? null, pin.data?.venue_longitude ?? null),
  });
  return open ? event.venue_address : null;
}
