import type { CSSProperties } from 'react';
import { VendorLocationMap } from '@/app/_components/vendor-location-map';
import { DirectionsMenu } from '@/app/_components/nav-links';
import type { EventRow } from '../_lib/types';
import { VENUE_WITHHELD_LINE } from '@/lib/venue-disclosure';
import { loneVenueLabel, venueLabelOf, type EventVenue } from '@/lib/event-venues';
import type { ScheduleBlockRow } from '@/lib/print-pieces';
import { ParishDrawingFigure, PinnedMap, VenueFullPhoto, VenueJourney, locatedVenueCount, venuePicture, venueStopTimes } from './venue-styles';

// ---------------------------------------------------------------------------
// Additional widgets (closing 0002 deferrals)
// ---------------------------------------------------------------------------

export function VenueWidget({
  event,
  sceneStyle = null,
  map = 'one',
  blocks = null,
}: {
  event: EventRow;
  /** 🎨 `photo-card` (this, the default) · `full-photo` · `journey` — `venue-styles.tsx`. */
  sceneStyle?: string | null;
  /** 🏛 The scene's Map switch (`venueMapOfRow`): one map for every place (default) or none. */
  map?: 'one' | 'none';
  /** The run of show — The journey reads each stop's time from it (`venueStopTimes`). */
  blocks?: readonly ScheduleBlockRow[] | null;
}) {
  // 2026-05-21 — coords-based deep links (Google Maps · Waze · Apple Maps)
  // when the event has a geocoded venue. Falls back to a text-search
  // Google Maps link when only venue_address is set. Hidden entirely if
  // both are missing.
  // Pahina (design 2026-07-25 §7): the venue reads as a recessed paper-deep
  // PLATE with a printed inner hairline frame, not another cream card. The old
  // decorative band mixed warn-/success- app tones into a wedding page — it is
  // now a palette-derived veil→gild wash (functional-color exile, §4).
  // Eyebrow carries no chapter numeral (owner 2026-09-25 "drop the numbers" —
  // no section renders one anymore) and `PublicEventDetails` can also appear
  // on the same page, so this label stays distinct on its title alone.
  //
  // 🗺 2026-08-24 (H-4 / AP-10) — A SECTION CALLED `venue_map` HAD NEVER SHOWN A
  // MAP. Where the streets belong, guests got a decorative gradient band and a
  // line of text: the couple could pin their venue exactly, and a relative
  // working out how to get there still saw no map anywhere on the invitation.
  // A real map takes its place the moment there are coordinates. (2026-09-30:
  // the band is gone entirely — with no photo and no map the card is clean
  // text; the band read as a picture that never loaded.)
  //
  // 🔑 RULE 0 — NOTHING IS DRAWN HERE. `VendorLocationMap` already ships and has
  // been on public shop pages since 2026-06-28 — since 2026-11-14 the approved
  // MAP CARD (OSM tiles as pictures, a corner credit, one bigger-map button; no
  // API key, no paid dependency). It self-guards on missing coordinates, so the
  // `hasCoords` test below is about which BACKDROP to paint, not about
  // protecting the map from bad input.
  //
  // ⛔ CSP: the card's tiles come from `https://tile.openstreetmap.org`, which
  // the report-only draft's `img-src` carries (the enforced policy is
  // frame-only). History: the old OSM EMBED spent its first two months as an
  // empty grey panel because its origin was missing from `frame-src` — a
  // blocked resource fails EXACTLY like a missing one.
  // `the-venue-shows-real-streets.test.ts` pins the host.
  //
  // 🏛💒 TWO VENUES (2026-09-27 · lib/event-venues.ts). A wedding has a ceremony
  // and a reception (DECISION_LOG 2026-09-03), and this scene read ONE venue off
  // the `events` row — so `cale-ice`, with a church and a hotel both booked,
  // drew "Add your venue." Each venue now gets its own plate, labelled
  // "Ceremony" / "Reception" (or "Ceremony & Reception" when they are one
  // place), each with its own map and directions. `event.venues` is attached by
  // page.tsx and withheld by `withheldVenue` like the event's own columns; a
  // caller that never loaded it falls back to the one venue on the event row.
  const venues: EventVenue[] = event.venues?.length ? event.venues : legacyVenues(event);
  const withheld = Boolean(event.venue_withheld);
  const showMap = map !== 'none';
  if (sceneStyle === 'full-photo') {
    return <VenueFullPhoto venues={venues} withheld={withheld} showMap={showMap} plateStyle={VENUE_CHIP_GROUND} />;
  }
  if (sceneStyle === 'journey') {
    return (
      <VenueJourney venues={venues} withheld={withheld} showMap={showMap} plateStyle={VENUE_CHIP_GROUND} times={venueStopTimes(blocks)} />
    );
  }

  // 🏛 PHOTO CARD — the default, today's look (VENUE STYLES APPROVED, 2026-09-30).
  // "Map: One map for both": with ONE located place its map stays inside its
  // card, exactly as shipped; with two or more, ONE map holds every pin above
  // the cards instead of a map per card. "No map": none anywhere.
  const sharedMap = showMap && locatedVenueCount(venues) > 1;

  return (
    <section className="space-y-4">
      <p className="pahina-eyebrow">
        <span>{venues.length > 1 ? 'The venues' : 'The venue'}</span>
      </p>
      {sharedMap ? <PinnedMap venues={venues} /> : null}
      {venues.map((venue) => (
        <VenuePlate key={venue.role} venue={venue} event={event} ownMap={showMap && !sharedMap} />
      ))}
      {/* 🔒 CLOSED UNTIL THEY REPLY (owner 2026-09-20 · lib/venue-disclosure.ts).
          The line is not decoration: an address that simply vanishes reads as a
          couple who has not booked a venue. It says which it is — once, under
          every venue, since one reply opens them all. */}
      {event.venue_withheld ? (
        <p className="text-sm leading-relaxed text-ink/80">{VENUE_WITHHELD_LINE}</p>
      ) : null}
    </section>
  );
}

/** The one venue a caller that never loaded `event.venues` still knows about. */
function legacyVenues(event: EventRow): EventVenue[] {
  return [
    {
      role: 'both',
      name: event.venue_name ?? null,
      address: event.venue_address ?? null,
      latitude: event.venue_latitude ?? null,
      longitude: event.venue_longitude ?? null,
      label: loneVenueLabel(event.event_type),
    },
  ];
}

/**
 * 🔆 THE DIRECTIONS STAND ON THE PLATE (owner 2026-09-30, "I cannot see the
 * venues properly"). The directions (`NavLinksRow`'s chips then, `DirectionsMenu`'s ▾ since 2026-10-21) paint
 * `bg-cream` — the PAGE ground —
 * with the PLATE's ink. Wherever the page and the plate differ in lightness (a
 * dark background under a light mood-board plate, a light background under a
 * dark theme's plate) that pair measured 1.0–1.1 : 1. Re-grounding `--color-cream`
 * to the plate paper for this plate (nothing else on it paints with cream) makes
 * the chips the plate's own colour, held apart by their hairline border. Measured by
 * `lib/the-venue-cards-are-readable.test.ts`.
 */
const VENUE_CHIP_GROUND = { '--color-cream': 'var(--color-paper-deep)' } as CSSProperties;

/**
 * 🖼 ONE FRAME (final check A4-B05 (b), approved drawing § 01): the photo-card venue's photo and its words share the
 * plate's one hairline edge. The plate's printed inner frame (`.pahina-plate::after`) drew a second bordered box
 * inside the card — a frame in a frame — so it is switched off here through its own knob, `--pahina-frame-opacity`.
 */
const VENUE_PLATE_STYLE = { ...VENUE_CHIP_GROUND, '--pahina-frame-opacity': '0' } as CSSProperties;

function VenuePlate({ venue, event, ownMap }: { venue: EventVenue; event: EventRow; ownMap: boolean }) {
  const hasCoords = venue.latitude != null && venue.longitude != null;
  // ⛪ The parish's drawing (`lib/parish-drawings.ts`), when the couple PICKED
  // it, takes the photo's place: drawn on the plate, above the name — one
  // picture per card. Never on its own (owner 2026-10-16).
  const { drawing, photoUrl } = venuePicture(venue);
  return (
    <div data-venue-role={venue.role}>
      {/* 🏛📷 THE VENUE'S PHOTO (owner 2026-09-30): the booked supplier's own
          public photo, or the couple's upload — chosen in the Maker's Venue
          panel (`lib/event-venues.ts` `venuePhotoFor`). It shows before a reply:
          a picture of the place tells a guest no more than its name, which they
          already read. With no photo there is NO band — the old tinted gradient
          read as a picture that failed to load. */}
      {photoUrl ? (
        <figure className="relative aspect-[16/9] overflow-hidden border border-b-0 border-ink/10 bg-ink/5" data-venue-photo="">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photoUrl}
            alt={venue.name ? `${venue.name}` : 'The venue'}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
          />
        </figure>
      ) : null}
      {hasCoords && ownMap ? (
        <VendorLocationMap
          latitude={venue.latitude ?? null}
          longitude={venue.longitude ?? null}
          // A non-identifying label. On a PRIVATE event the venue name is not
          // secret from someone already reading the invitation — this plate
          // renders the name in the heading two lines below — so passing it is
          // no wider a disclosure than the block it sits in. With no name we
          // say "the venue" rather than the component's vendor-shaped default.
          label={venue.name ?? 'the venue'}
          flush
          deferUntilNear
        />
      ) : null}
      <div className="pahina-plate space-y-3" style={VENUE_PLATE_STYLE}>
        {drawing ? <ParishDrawingFigure drawing={drawing} /> : null}
        {/* The label is words a guest reads, so it takes the plate's ink — the
            gild is a decor metal and measured 1.76 : 1 here (cale-ice, 2026-09-30). */}
        <p className="font-mono text-[0.66rem] uppercase tracking-[0.28em] text-ink/80">
          {venueLabelOf(venue)}
        </p>
        {/* "Venue to be confirmed" is only honest when nothing locates the
            venue. With a pin on the map it contradicts the map directly above
            it, so the heading steps aside and the map answers the question.
            🔒 And a WITHHELD venue is not an unconfirmed one (owner 2026-09-26,
            cale-ice: pin set, guest not yet replied → the page said "Venue to be
            confirmed"). `withheldVenue` clears the pin, so without this the
            heading would claim the couple has no venue; the withheld line under
            the plates says the true thing — it opens when they reply. */}
        {venue.name ? (
          <h3 className="font-pahina text-2xl font-light leading-snug tracking-tight text-ink">
            {venue.name}
          </h3>
        ) : hasCoords || event.venue_withheld ? null : (
          <h3 className="font-pahina text-2xl font-light leading-snug tracking-tight text-ink">
            Venue to be confirmed
          </h3>
        )}
        {venue.address ? (
          <p className="text-sm leading-relaxed text-ink/80">{venue.address}</p>
        ) : null}
        {/* ⚠ THE DIRECTIONS GO WITH THE ADDRESS. `DirectionsMenu` falls back
            to a maps search when there is no pin, so leaving it mounted for a
            withheld venue would hand out a search for the venue by name — the
            withheld fact, one tap later.
            🧭 ONE BUTTON, NOT THREE CHIPS: three side-by-side chips (26 px tall, the Hub button walk) → one
            "Directions ▾" dropdown (2026-10-21) → since 2026-11-14 one "Get directions" button whose sheet lists
            the map apps (`DirectionsMenu`, the styled cards' own, reused). */}
        {event.venue_withheld ? null : <DirectionsMenu venue={venue} />}
      </div>
    </div>
  );
}
