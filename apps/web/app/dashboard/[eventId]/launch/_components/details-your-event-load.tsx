import type { SupabaseClient } from '@supabase/supabase-js';
import { withoutWhoSaidNo } from '@/lib/said-no.server';
import { parentNamesOffered, yourEventDateDisplay, yourEventDateLabel } from '@/lib/details-your-event';
import { VENUE_ROLE_LABEL, setsTwoPlaces, standingVenueBookings, type VenueSlotKey } from '@/lib/event-venues';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { siteMediaServeRef } from '@/lib/site-media-ref';
import { getConfirmedVendorCount } from '@/lib/events';
import { askTheirDays } from '@/lib/picks-on-days.server';
import { buildScheduleMatrix, schedulePicksFromVendors, type ScheduleMatrix } from '@/lib/schedule-matrix';
import { fetchEventVendors } from '@/lib/vendors';
import { ChineseSpecialistNudge } from '../../date-selection/_components/chinese-specialist-nudge';
import type { YourEventInput } from './details-your-event-parts';
import type { VenueSlot } from './details-your-event';
import { marchSections, marchTray, printedSectionOrder } from '@/lib/march-sections';
import type { MarchStep } from '@/lib/march-drag';
import { marchAsDrafted } from '@/lib/march-as-drafted';
import { readYourEventFacts } from './details-your-event-facts';
import { loadEntourageSectionOrder, loadEventNameStyle } from '@/app/[slug]/_lib/loaders';
import { nameStyleOfPrintDetails } from '@/lib/name-style';
import { storedParentNamesOf } from '@/lib/parent-names';
import { coord } from '@/lib/event-venues';
import { readLiveCeremony } from '@/lib/ceremony-time.server';
import { ceremonyTimeBox } from '@/lib/ceremony-time';
import { ceremonyTimeLabel } from '@/lib/ceremony-time-label';

/**
 * Everything Details › Your event reads, for the couple's own Maker (Details
 * part 2a). Null — and the group is simply not drawn — when the event row
 * cannot be read: an item must never show an empty box over a name it failed
 * to read, which would then SAVE that emptiness.
 *
 * The date finder's matrix is handed on still LOADING (a promise the "Help me
 * choose" panel reads), so the suppliers' calendars never hold up the Maker.
 */
export async function loadYourEvent({
  supabase,
  admin,
  eventId,
  mayShowStdFilm,
  parentCount,
  hostCount,
  helpFirst = false,
  drafted,
  draftedVenue,
  draftedMarch,
  venuePro,
}: {
  supabase: SupabaseClient;
  admin: SupabaseClient;
  eventId: string;
  /** The Save-the-Date applies to this event type (its city line is shown). */
  mayShowStdFilm: boolean;
  parentCount: number;
  hostCount: number;
  /** Open Date on "Help me choose" (`?date=help` — where /find-date lands). */
  helpFirst?: boolean;
  /** The Event Hub draft's `events` columns — the names and the date are shown as drafted. */
  drafted?: Record<string, unknown>;
  /** 🏛 The draft's Venue-scene card choices — the venues are shown as drafted. */
  draftedVenue?: unknown;
  /**
   * 🚶 The Wedding March's drafted moves — the march is shown as drafted. `null`
   * = the draft could not be read (the maker says so); absent = this page does
   * not draw the march.
   */
  draftedMarch?: MarchStep[][] | null;
  /** ⛪ Event Pro as the viewer is shown it — the venue card's "Our drawing ◆" mark. */
  venuePro?: { owns: boolean; storeShell: boolean };
}): Promise<YourEventInput | null> {
  const [base, confirmedVendorCount, nameStyle, liveCeremony, savedSections] = await Promise.all([
    readYourEventFacts({ admin, eventId, parentCount, hostCount, drafted, draftedVenue }),
    getConfirmedVendorCount(supabase, eventId).catch(() => 0),
    // 🔤 The Name style ▾ under the Names (owner 2026-09-30) — the same cached read the entourage uses.
    loadEventNameStyle(admin, eventId),
    // 🕒 The Schedule's Ceremony start (owner 2026-10-04) — unread is "none yet", never a guess written back.
    readLiveCeremony(admin, eventId).catch(() => null),
    // 🚶 The section order the march's header drag steps through (the same cached read the entourage uses).
    loadEntourageSectionOrder(admin, eventId),
  ]);
  /* ⏰ A Time-TBA ceremony shows "Time TBA" in an empty box — never its placeholder 00:00 (`ceremonyTimeBox`). */
  const { time: ceremonyTime, tba: ceremonyTba } = ceremonyTimeBox(drafted?.ceremony_time, liveCeremony);
  /* …shown as DRAFTED when the couple picked one in the Maker (owner 2026-10-01,
     "in event hub maker will only take effect when pressed apply"). */
  const shownNameStyle = drafted && 'print_details' in drafted ? nameStyleOfPrintDetails(drafted.print_details) : nameStyle;
  if (!base) return null;
  const { row, words, kind, precision, bookings, groups, notWalking, marchUnread, venues, people, chinese, namesWritable } = base;
  const [a, b] = base.names;

  // The shipped Find your date's own read — the couple's suppliers against the days considered.
  const matrix: Promise<ScheduleMatrix | null> = fetchEventVendors(supabase, eventId)
    .then((vendors) => withoutWhoSaidNo(supabase, eventId, vendors))
    .then((vendors) =>
      buildScheduleMatrix({ admin, eventDate: row.event_date, precision, picks: schedulePicksFromVendors(vendors) }, askTheirDays(admin, eventId, vendors)),
    )
    .catch((e: unknown) => {
      console.error('[details] the date finder could not be built:', e instanceof Error ? e.message : e);
      return null;
    });

  // 🏛📷 Each card's source and photo (owner 2026-09-30): the supplier AS
  // OFFERED (before an "Enter your own" choice), the couple's choice, and every
  // photo it can show, signed once here for the panel's thumbnails.
  const offered = bookings.offered ?? { ceremony: bookings.ceremony, reception: bookings.reception };
  const choices = bookings.choices ?? {};
  const sign = async (refs: readonly (string | null | undefined)[]) =>
    Object.fromEntries(
      (
        await Promise.all(
          [...new Set(refs.filter((r): r is string => Boolean(r)))].map(async (r) => [
            r,
            await displayUrlForStoredAsset(siteMediaServeRef(r)).catch(() => null),
          ]),
        )
      ).filter((e): e is [string, string] => Boolean(e[1])),
    );
  const pinOf = (lat: unknown, lng: unknown) => {
    const la = coord(lat);
    const lo = coord(lng);
    return la != null && lo != null ? { lat: la, lng: lo } : null;
  };
  const slotFor = async (
    slot: VenueSlotKey,
    base: Omit<VenueSlot, 'slot' | 'booked' | 'choice' | 'photoUrls'>,
  ): Promise<VenueSlot> => {
    const b = offered[slot];
    const choice = choices[slot] ?? {};
    const photoUrls = await sign([...(b?.photos ?? []), choice.supplierPhoto, choice.ownPhoto]);
    return {
      ...base,
      slot,
      booked: b
        ? {
            name: b.name,
            address: b.address,
            photos: (b.photos ?? []).filter((r) => photoUrls[r]),
            pin: pinOf(b.latitude, b.longitude),
            /* 📍 Whose pin this is, and the booking a manual card's pin is saved through (owner 2026-10-22). */
            pinFrom: b.pinFrom ?? null,
            vendorId: b.vendorId ?? null,
            standsInstead: standingVenueBookings({ ceremony: null, reception: null, [slot]: b }, row)[slot] ? null : base.typed.trim() || (slot === 'reception' && row.venue_name?.trim()) || base.address.trim() || 'the place you typed',
          }
        : null,
      choice,
      photoUrls,
    };
  };
  const slots: VenueSlot[] = setsTwoPlaces(row.event_type, words.twoPeople)
    ? await Promise.all([
        slotFor('ceremony', {
          label: VENUE_ROLE_LABEL.ceremony,
          columns: CEREMONY_COLUMNS,
          typed: row.std_film_ceremony_name ?? '',
          address: row.ceremony_venue_address ?? '',
          pin: pinOf(row.ceremony_venue_latitude, row.ceremony_venue_longitude),
        }),
        slotFor('reception', {
          label: VENUE_ROLE_LABEL.reception,
          columns: RECEPTION_COLUMNS,
          typed: row.std_film_venue_name ?? '',
          address: row.venue_address ?? '',
          pin: pinOf(row.venue_latitude, row.venue_longitude),
        }),
      ])
    : [
        await slotFor('reception', {
          label: 'Venue',
          columns: RECEPTION_COLUMNS,
          typed: row.std_film_venue_name ?? '',
          address: row.venue_address ?? '',
          pin: pinOf(row.venue_latitude, row.venue_longitude),
        }),
      ];

  return {
    kind,
    facts: base.facts,
    oneName: people
      ? null
      : {
          initial: row.display_name ?? '',
          // No person-noun: a wake's "celebrant" word is the family, not the
          // person the page is named for — so the hint names the places instead.
          hint: `Guests read it on your ${words.eventWord} page, on every print and on every pass.`,
        },
    nameStyle: shownNameStyle,
    /* 👪 Read with the event's own row: unread, the whole group is not drawn, so no empty box can save over the names. */
    parentNames: parentNamesOffered(kind) ? { saved: storedParentNamesOf(row.print_details) } : null,
    names:
      namesWritable && people
        ? { people, initial: [a, b], storedName: row.display_name, wholeForm: null }
        : null,
    date: {
      confirmedVendorCount,
      // 📅 The locked day, else the day(s) the couple picked (EB-111) — the header already reads them as the date.
      dateDisplay: yourEventDateDisplay(row, precision),
      dateValue: row.event_date && precision === 'day' ? row.event_date : null,
      label: yourEventDateLabel(words),
      matrix,
      nudge: chinese ? <ChineseSpecialistNudge /> : null,
      helpFirst,
      ceremonyTime,
      ceremonyTba,
      /* 🕒 Only a type whose program has a ceremony (or a Schedule the host gave one) gets the box, in its own words. */
      ceremonyLabel: ceremonyTimeLabel(row.event_type, Boolean(liveCeremony && (liveCeremony.time || liveCeremony.tba))),
    },
    venues: {
      resolved: venues,
      slots,
      city: mayShowStdFilm ? (row.std_film_venue_city ?? '') : null,
      ...(venuePro ? { pro: venuePro } : {}),
    },
    /* 🚶 …shown as DRAFTED (owner 2026-10-06, "Wait for apply"): the live march
       with the couple's drafted moves laid on (`marchAsDrafted`). */
    march: marchAsDrafted(
      {
        sections: marchSections(groups),
        // A section whose people are all in the tray still prints — it is still a step the header drag passes.
        printed: printedSectionOrder([...groups, ...(notWalking ?? [])], savedSections),
        // 🚶 The "Not walking" tray; null = it could not be read (said, never drawn as empty).
        out: notWalking ? marchTray(notWalking) : null,
      },
      draftedMarch,
      marchUnread,
    ),
  };
}

/** 📍 Where each venue card's own details draft into (`HUB_DRAFT_VENUE_COLUMNS`). */
const CEREMONY_COLUMNS = {
  name: 'std_film_ceremony_name',
  address: 'ceremony_venue_address',
  lat: 'ceremony_venue_latitude',
  lng: 'ceremony_venue_longitude',
} as const;
const RECEPTION_COLUMNS = {
  name: 'std_film_venue_name',
  address: 'venue_address',
  lat: 'venue_latitude',
  lng: 'venue_longitude',
} as const;
