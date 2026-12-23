import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { clockPartOpen, theDayClosed, type EventClockRow } from '@/lib/event-clock';
import { eventClockNow } from '@/lib/event-clock.server';

import { albumDoorPublished } from './album-door.server';

import { loadDoorwayFacts } from './loaders';
import { hiddenPartDoors } from './part-door.server';
import type { FixedPart } from '@/lib/stage-scenes';
import { resolveRoomLinks, type RoomKey, type RoomLink } from './room-links';

/**
 * GATHER THE FACTS EVERY ROOM NEEDS, ONCE.
 *
 * Six rooms each need the same handful of answers — is there seating, are there
 * gifts, is the album out, is the event happening. Asking each room to fetch
 * them itself would mean six copies of the same reads and six chances for one
 * of them to drift into asking a slightly different question. That drift is
 * exactly how the money-gift door and the money-gift PAGE ended up applying two
 * different visibility rules.
 *
 * `loadDoorwayFacts` already answers the seating and gift halves and is
 * `React.cache`d, so this adds only the album and the live-hub windows.
 *
 * ⚠ `pabuyaViewerAllowed` is NOT resolved here and must be passed in. It needs
 * the guest-session cookie, and cookie reads may never enter a cached loader —
 * the hard rule at the top of `loaders.ts`, and the reason `resolveGuestDoorways`
 * takes it as a parameter too.
 */
export async function loadRoomLinks(input: {
  event: {
    event_id: string;
    slug: string | null;
    event_type?: string | null;
    event_date?: string | null;
  } & Partial<Omit<EventClockRow, 'event_date'>> & { venue_latitude?: number | null; venue_longitude?: number | null };
  current: RoomKey | null;
  guestToken?: string | null;
  /** The money-gift page's OWN visibility answer, resolved by the caller. */
  pabuyaViewerAllowed: boolean;
}): Promise<RoomLink[]> {
  const admin = createAdminClient();
  const { event } = input;

  const [facts, partsOff, recapPublished] = await Promise.all([
    loadDoorwayFacts(admin, event.event_id, event.event_type ?? null),
    // 👁 The parts the couple hid on this stage ("What guests see") — their doors leave this rail too. A read that
    // FAILED withholds both doors rather than drawing one to a page the couple may have closed: a missing link costs
    // a tap, a wrong one shows what they hid. The rail must not take its page down, so it does not throw here.
    hiddenPartDoors(admin, event.event_id).catch((): ReadonlySet<FixedPart> => new Set<FixedPart>(['seat', 'gifts'])),
    // The album door's fact, shared with the live hub and the public event-day
    // bar. Its fail-closed read (a link to a dead end is worse than no link,
    // and a guest turned away once stops tapping) now lives in ONE place so
    // those two surfaces inherit it instead of inventing their own gate — see
    // `album-door.server.ts`.
    albumDoorPublished(event.event_id),
  ]);

  // The live hub's entry exists only while The Day is open — the ONE clock (owner ruling 2, 10 Nov 2026: /[slug]/hub
  // closes at 06:00 the morning after the last day, like everything else). It used to be "live ‖ post" of a window
  // with no zone and no last day: noon the day before until two and a half days later, in the server's UTC.
  //
  // ⚠ An event with NO DATE is not "happening now" — it is unscheduled; the clock's date stage is never The Day then.
  const clock = event.event_date ? eventClockNow({ ...event, event_date: event.event_date }) : null;
  const liveHubOpen = clock ? clockPartOpen(clock, 'hub') : false;

  return resolveRoomLinks({
    slug: event.slug,
    current: input.current,
    guestToken: input.guestToken ?? null,
    seatingSurfaceEnabled: facts.seatingSurfaceEnabled,
    seatingPublished: facts.seatingPublished && !partsOff.has('seat'),
    dayOver: clock ? theDayClosed(clock) : false,
    venueRoomPosted: facts.venueRoomPosted,
    pabuyaRouteEnabled: facts.pabuyaRouteEnabled,
    enabledEgiftCount: partsOff.has('gifts') ? 0 : facts.enabledEgiftCount,
    pabuyaViewerAllowed: input.pabuyaViewerAllowed,
    recapPublished,
    liveHubOpen,
  });
}
