/**
 * apps/web/lib/venue-disclosure.ts
 *
 * WHERE THE WEDDING IS, IS FOR PEOPLE WHO HAVE ANSWERED.
 *
 * Owner ruling 2026-09-20: the street address, the map and the directions open
 * once a guest has replied — not before. Asked for as part of the Event Hub
 * arrival work, where the research showed this turns the one control on the
 * page into a key rather than a chore, and keeps a venue off a link that gets
 * forwarded around.
 *
 * WHAT IS WITHHELD, AND WHAT IS NOT. The venue NAME stays visible: an
 * invitation that cannot say where it is reads as broken, and the name is what
 * a guest recognises. What closes is the precise location — `venue_address`
 * and the coordinates, which between them drive the map embed and every
 * directions link. `VenueWidget` already hides its map and its deep links when
 * both are absent, so withholding here closes every one of those surfaces
 * without a second rule written anywhere else.
 *
 * 🔒 FAILS CLOSED, BY CONSTRUCTION. `app/[slug]/page.tsx` builds ONE props
 * object shared by every render branch, and that object now carries the
 * WITHHELD event. A branch that says nothing about the venue therefore shows
 * nothing; only the guest branch, which knows the reply, opens it. A future
 * branch added without reading this file inherits the closed state, which is
 * the safe direction.
 *
 * ⚠ AND IT OPENS ON THE DAY REGARDLESS. A guest who never replied and is in a
 * car on 18 December must not meet a locked address. `venueIsOpen` therefore
 * also opens from the event day onward, so this can never strand somebody en
 * route. That is deliberate and not a hole: by then the wedding is happening,
 * and the cost of being wrong is somebody missing it.
 *
 * Pure: no I/O, the clock is passed in, so every rule below is executed by a
 * test rather than described by a comment.
 */

import type { RsvpStatus } from '@/lib/guests';
import type { EventVenue } from '@/lib/event-venues';

/** A reply is any answer the guest actually gave. 'pending' is not an answer. */
export function hasReplied(status: RsvpStatus | null | undefined): boolean {
  return status === 'attending' || status === 'declined' || status === 'maybe';
}

/**
 * Is the event day here, IN THE VENUE'S OWN TIMEZONE?
 *
 * 🔴 THE WALL-CLOCK-VS-INSTANT CLASS, CAUGHT BY CI ON 2026-09-20. The first
 * version read the SERVER's calendar (`now.getFullYear()` and friends). Vercel
 * runs in UTC, so 7am in Manila on the wedding day is still 17 December there —
 * and the rule that exists so nobody is locked out while travelling would have
 * opened the address EIGHT HOURS LATE, during the ceremony. The same class as
 * the supplier Today page that read a day behind (DECISION_LOG 2026-09-10).
 *
 * The zone is the caller's to supply, from the venue's coordinates
 * (`eventTimezoneFromCoords`), because only the caller has them. It defaults to
 * Manila rather than to the server: this product's weddings are in the
 * Philippines, and a wrong-but-local default beats a wrong-and-invisible one.
 */
export const DEFAULT_VENUE_TZ = 'Asia/Manila';

export function eventDayHasArrived(
  eventDate: string | null | undefined,
  now: Date = new Date(),
  timeZone: string = DEFAULT_VENUE_TZ,
): boolean {
  if (!eventDate) return false;
  const day = String(eventDate).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  let today: string;
  try {
    // `en-CA` renders YYYY-MM-DD, which compares as a string.
    today = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    today = new Intl.DateTimeFormat('en-CA', {
      timeZone: DEFAULT_VENUE_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  }
  return today >= day;
}

export type VenueViewer = {
  /** A signed-in host, coordinator or moderator of this event. */
  isHost?: boolean;
  /** The viewer's own RSVP, when the viewer is a guest of this event. */
  rsvpStatus?: RsvpStatus | null;
  /** The event's calendar date, `YYYY-MM-DD`. */
  eventDate?: string | null;
  /** The VENUE's timezone — see `eventDayHasArrived`. Defaults to Manila. */
  timeZone?: string;
  now?: Date;
};

/** The whole rule, in one place. */
export function venueIsOpen(viewer: VenueViewer): boolean {
  if (viewer.isHost) return true;
  if (hasReplied(viewer.rsvpStatus)) return true;
  return eventDayHasArrived(viewer.eventDate, viewer.now ?? new Date(), viewer.timeZone);
}

/** The fields that carry the precise location. */
export type VenueFields = {
  venue_address?: string | null;
  /** The ceremony's typed street address — closes with `venue_address`. */
  ceremony_venue_address?: string | null;
  /** The ceremony's own map pin (20271263730696) — closes with it. */
  ceremony_venue_latitude?: number | string | null;
  ceremony_venue_longitude?: number | string | null;
  venue_latitude?: number | null;
  venue_longitude?: number | null;
  venue_withheld?: boolean;
  /** The ceremony + reception venues (`lib/event-venues.ts`). Each one's
   *  address and pin close under the SAME rule as the event's own. */
  venues?: readonly EventVenue[];
};

/**
 * Return the event with its precise location closed, and a flag saying so —
 * the flag is what lets a surface say "it opens when you reply" instead of
 * rendering an unexplained gap, which is this repo's whole objection to
 * absence that renders like emptiness.
 *
 * Never mutates: the caller may still hold the open row for a host surface.
 */
export function withheldVenue<T extends VenueFields>(event: T): T {
  return {
    ...event,
    venue_address: null,
    // 🏠 The ceremony's own typed address closes under the same rule (2026-09-29).
    ...('ceremony_venue_address' in event ? { ceremony_venue_address: null } : {}),
    // 📍 …and so does its own pin (2026-10-04).
    ...('ceremony_venue_latitude' in event ? { ceremony_venue_latitude: null } : {}),
    ...('ceremony_venue_longitude' in event ? { ceremony_venue_longitude: null } : {}),
    venue_latitude: null,
    venue_longitude: null,
    // 🏛💒 BOTH venues close, never just the one the event columns describe
    // (2026-09-27). A wedding has a ceremony and a reception; withholding one
    // address and handing out the other would be the same leak one scroll
    // further down. Only the NAME survives — the same line as `venue_name`.
    ...(event.venues
      ? {
          venues: event.venues.map((v) => ({
            ...v,
            address: null,
            latitude: null,
            longitude: null,
          })),
        }
      : {}),
    venue_withheld: true,
  };
}

/**
 * The event as THIS viewer may see it: open when the one rule (`venueIsOpen`) says so, closed (`withheldVenue`)
 * otherwise. The invitation page's shared props go through it with only `isHost` — a host (event_members /
 * moderators, the page's `ownerCapability`) sees the venue they set, everyone else the closed row (re-walk
 * 2026-11-14: the host's own hub said "The address and directions open as soon as you reply." to the host).
 */
export function venueForViewer<T extends VenueFields>(event: T, viewer: VenueViewer): T {
  return venueIsOpen(viewer) ? event : withheldVenue(event);
}

/** What a viewer who has not replied is told where the map would be. */
export const VENUE_WITHHELD_LINE = 'The address and directions open as soon as you reply.';

// ── THE SCHEDULE'S OWN PLACES (owner, 25 Dec 2026 Manila) ───────────────────
//
// The page kept the venue's address behind a reply while its schedule printed
// whatever place the host typed beside each part — often the street address.
// The typed place now closes and opens with the venue: the SAME `venueIsOpen`,
// never a second rule. The text itself is dropped on the server, so nothing a
// browser receives holds it; `place_withheld` says only that a place exists.

/** What a schedule says once, in place of the places it is keeping. */
export const SCHEDULE_PLACES_WITHHELD_LINE = 'The place of each part opens as soon as you reply.';
/** The same, where one part stands alone. */
export const PLACE_AFTER_REPLY = 'Place opens after you reply';

/** Every column of a schedule row that says where. */
export type SchedulePlaceFields = {
  location?: string | null;
  spot?: string | null;
  travel_from?: string | null;
  travel_to?: string | null;
  /** A task's own place. */
  place?: string | null;
  /** This row has a place, and this viewer may not read it yet. */
  place_withheld?: boolean;
};

const PLACE_KEYS = ['location', 'spot', 'travel_from', 'travel_to', 'place'] as const;

/** The rows with every typed place dropped. Never mutates. */
export function withheldPlaces<T extends object>(rows: readonly T[]): (T & { place_withheld?: boolean })[] {
  return rows.map((row) => {
    const closed = { ...row } as Record<string, unknown>;
    let had = false;
    for (const key of PLACE_KEYS) {
      if (!(key in closed)) continue;
      if (typeof closed[key] === 'string' && (closed[key] as string).trim()) had = true;
      closed[key] = null;
    }
    if (had) closed.place_withheld = true;
    return closed as T & { place_withheld?: boolean };
  });
}

/** The schedule as THIS viewer may see it — open exactly when the venue is (`venueIsOpen`). */
export function placesForViewer<T extends object>(rows: readonly T[], viewer: VenueViewer): (T & { place_withheld?: boolean })[] {
  return venueIsOpen(viewer) ? [...rows] : withheldPlaces(rows);
}

// ── THE SAVE-THE-DATE FILM'S PLACE LINE (2026-09-27) ────────────────────────
//
// The film prints one small line under the reception name — "Tagaytay", say.
// It used to be built in the loader as `std_film_venue_city ?? venue_address`
// and handed to the film for EVERY viewer, beside the gate rather than through
// it: a stranger holding a forwarded link would have read the street address
// in the film (and in its "add to calendar" location) while the Venue scene
// below it correctly said the address opens on a reply. Nobody was exposed —
// no event had `venue_address` set when this was found — so it was a leak
// waiting for its first address.
//
// The line is now two halves, and only one of them can ever be an address:
//
//   1. `stdFilmOwnCity` — the Save-the-Date's OWN "City or area" field. City
//      level, typed by the couple for the film, fine for anyone. Read in the
//      loader from the raw row.
//   2. `stdFilmPlaceLine` — the fallback to the street address, read from the
//      event the page ALREADY gated (`withheldVenue` / `venueIsOpen` in
//      `app/[slug]/page.tsx`). No second rule: a withheld row has no address
//      to fall back to, so the film says the city or nothing.

/** Whitespace- and case-blind, so a copied address still counts as one. */
function samePlace(a: string, b: string): boolean {
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
  return norm(a) === norm(b);
}

/**
 * The Save-the-Date's own city/area, fine to show anyone — or null.
 *
 * ⚠ NOT BLINDLY `std_film_venue_city`. Until 2026-09-27 the builder's
 * "Autofill" button copied the event's street address into this field, and
 * "Render" saved it. A city field holding the street address IS the street
 * address, so it is dropped here — `stdFilmPlaceLine`'s gated fallback still
 * shows it to a viewer who is allowed it.
 */
export function stdFilmOwnCity(row: {
  std_film_venue_city?: string | null;
  venue_address?: string | null;
}): string | null {
  const city = row.std_film_venue_city?.trim();
  if (!city) return null;
  const address = row.venue_address?.trim();
  if (address && samePlace(city, address)) return null;
  return city;
}

/**
 * The film's place line for THIS viewer: the couple's own city when set, else
 * the street address — but only as the page's gate left it. Pass the event the
 * page handed to the render (withheld or open), never the raw row.
 */
export function stdFilmPlaceLine(
  ownCity: string | null | undefined,
  gatedEvent: Pick<VenueFields, 'venue_address' | 'venue_withheld'>,
): string | null {
  const city = ownCity?.trim();
  if (city) return city;
  if (gatedEvent.venue_withheld) return null;
  return gatedEvent.venue_address?.trim() || null;
}
