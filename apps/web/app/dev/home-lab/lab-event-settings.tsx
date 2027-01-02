import { eventWordsFromProfile } from '@/app/[slug]/_lib/event-words';
import { WEDDING_PROFILE } from '@/lib/event-type-profile';
import { ceremonyTimeLabel } from '@/lib/ceremony-time-label';
import { setsTwoPlaces } from '@/lib/event-venues';
import { resolveRoleSet } from '@/lib/role-sets';
import { hasTwoNamedPeople } from '@/lib/two-named-people';
import { EventSettingsRows } from '@/app/dashboard/[eventId]/_components/event-settings-rows';
import type { YourEventInput } from '@/app/dashboard/[eventId]/launch/_components/details-your-event-parts';
import { HubDraftToolbar } from '@/app/dashboard/[eventId]/website/_components/hub-draft-bar';
import { ACCESS_LAB_ROWS } from '@/app/dev/details-lab/access-grant-lab';
import { ownAccessOf } from '@/lib/people-with-access';
import { COORDINATOR_AREAS } from '@/lib/delegate-areas';
import { LIMITED_AREAS } from '@/lib/coordinator-access-level';
import { parentsOffered, peopleLabels, yourEventDateDisplay, yourEventDateLabel } from '@/lib/details-your-event';
import type { LabTypedEvent } from './lab-event-type';

/**
 * 🧪 THE HOME LAB'S EVENT SETTINGS (`/dev/home-lab`) — the SAME rows the ⚙ draws (`EventSettingsRows`), on a fixture
 * wedding (Claire & Indalecio, 18 Dec, one typed reception, two parents), drawn by the lab page and handed to the ⚙ as
 * its rows, with the Maker's Undo · Apply toolbar on a one-change summary (no server action of its own — the action budget, `lint-server-action-budget.mjs`). Reads no database. The
 * editors' own saves still go to their real doors, which refuse the lab's made-up event — the lab shows the sheet, its
 * rows and their editors, not a save.
 */
export function labEventSettingsRows(eventId: string, asked = false, typed: LabTypedEvent | null = null) {
  const profile = WEDDING_PROFILE;
  const words = eventWordsFromProfile(profile);
  const input: YourEventInput = typed ? labTypedYourEvent(typed) : {
    kind: {
      words: { twoPeople: hasTwoNamedPeople(profile), solemn: words.solemn, eventWord: words.eventWord },
      offeredRoles: resolveRoleSet(profile.roleSetKey).offeredRoles,
    },
    facts: {
      names: ['Claire', 'Indalecio'],
      date: { value: '2026-12-18', dayPrecise: true },
      venueCount: 1,
      parentCount: 2,
      hostCount: 0,
      marchLines: 0,
    },
    names: {
      people: ['Bride', 'Groom'],
      initial: [
        { first: 'Claire', last: 'Buanhog' },
        { first: 'Indalecio', last: 'Casasola' },
      ],
      storedName: 'Claire & Indalecio',
      wholeForm: null,
    },
    oneName: null,
    date: {
      confirmedVendorCount: 0,
      dateDisplay: 'December 18, 2026',
      dateValue: '2026-12-18',
      label: 'Date',
      matrix: Promise.resolve(null),
      nudge: null,
    },
    venues: {
      resolved: [],
      slots: [
        {
          label: 'Reception',
          slot: 'reception',
          booked: null,
          columns: { name: 'std_film_venue_name', address: 'venue_address', lat: 'venue_latitude', lng: 'venue_longitude' },
          typed: 'The Garden at Tagaytay',
          address: '',
          pin: null,
          choice: { source: 'own' },
          photoUrls: {},
        },
      ],
      city: null,
    },
    march: { sections: [] },
  };
  return (
    <EventSettingsRows
      eventId={eventId}
      input={input}
      /* 🎂 A typed event is new: nobody is named on its invitation yet (the row draws only where its role set offers parents). */
      parents={
        typed
          ? []
          : [
              { guestId: null, name: 'Rosa Buanhog' },
              { guestId: null, name: 'Ramon Casasola' },
            ]
      }
      /* The Maker's own Undo · Apply — the client toolbar `HubDraftDock` mounts, on a one-change summary (the dock's
         server half reads the database, which the lab has none of). */
      dock={
        <HubDraftToolbar
          eventId={eventId}
          summary={{ hasChanges: true, changeCount: 1, proCount: 0, canUndo: true, changes: [] }}
          storeShell={false}
          priceLabel={null}
          proHref={null}
          ownsPro
        />
      }
      /* 👥 People with access — the details lab's fixture seats (a host, a Limited coordinator, a helper, a caterer). */
      /* `&asked=1` — 🪪 the helper asked the hosts for more on the Seat plan at 3:04 PM today (the line the host's notice
         lands on, owner 2026-10-31 "Ask the hosts"). */
      access={{
        measured: true,
        rows: asked ? ACCESS_LAB_ROWS.map((r) => (r.kind === 'helper' ? { ...r, asked: { areas: ['seat_plan'], at: labAskedAt() } } : r)) : ACCESS_LAB_ROWS,
        addable: [{ guestId: 'g-tito', name: 'Tito Ben' }],
        claims: null,
        flash: null,
      }}
      /* The moved Event Details parts that need no database to draw: Plan it myself and Put this away (the kind · area ·
         guests editor and the one code read the event, so the lab leaves them out). */
      more={{ settings: null, planMyself: false, oneCode: false, putAway: { archived: false, eventName: typed ? typed.displayName : 'Claire & Indalecio' } }}
    />
  );
}

/**
 * 🎂 EVENT SETTINGS FOR AN EVENT OF ANOTHER TYPE (`?type=`, `lab-event-type.ts`) — composed the way the real loader
 * composes it (`readYourEventFacts` → `loadYourEvent`), from the type's profile: the words (`eventWordsFromProfile`),
 * the role set's offered roles, a two-person Names item only where the type names two people (`peopleLabels` — else
 * the one Name box over `display_name`), the date's label (`yourEventDateLabel`), and ONE "Venue" card where the type
 * has no ceremony + reception pair. A new event: one typed venue, nobody on the invitation, no march.
 */
function labTypedYourEvent(typed: LabTypedEvent): YourEventInput {
  const profile = typed.profile;
  const words = eventWordsFromProfile(profile);
  const kind = { words, offeredRoles: resolveRoleSet(profile.roleSetKey).offeredRoles };
  const people = peopleLabels(profile.terminology.personA, profile.terminology.personB);
  const row = { event_date: typed.eventDate, date_mode: null, date_candidates: null, date_window_start: null, date_window_end: null, event_days: null };
  const reception = {
    slot: 'reception' as const,
    booked: null,
    columns: { name: 'std_film_venue_name', address: 'venue_address', lat: 'venue_latitude', lng: 'venue_longitude' } as const,
    // The place typed at sign-up; a wake's is left for the family to enter.
    typed: words.solemn ? '' : 'The Garden at Tagaytay',
    address: '',
    pin: null,
    choice: { source: 'own' as const },
    photoUrls: {},
  };
  return {
    kind,
    facts: {
      names: ['', ''],
      oneName: people ? null : typed.displayName,
      date: { value: typed.eventDate, dayPrecise: true },
      venueCount: words.solemn ? 0 : 1,
      parentCount: 0,
      hostCount: parentsOffered(kind) ? 0 : 1,
      marchLines: 0,
    },
    names: people ? { people, initial: [{ first: '', last: '' }, { first: '', last: '' }], storedName: typed.displayName, wholeForm: null } : null,
    oneName: people ? null : { initial: typed.displayName, hint: `Guests read it on your ${words.eventWord} page, on every print and on every pass.` },
    date: {
      confirmedVendorCount: 0,
      dateDisplay: yourEventDateDisplay(row, 'day'),
      dateValue: typed.eventDate,
      label: yourEventDateLabel(words),
      matrix: Promise.resolve(null),
      nudge: null,
      // 🕒 The ceremony-time box as the loader decides it: a new event's Schedule is the type's seeded program.
      ceremonyLabel: ceremonyTimeLabel(profile.eventType, false),
    },
    venues: {
      resolved: [],
      slots: setsTwoPlaces(profile.eventType, words.twoPeople)
        ? [
            { ...reception, label: 'Ceremony', slot: 'ceremony' as const, columns: { name: 'std_film_ceremony_name', address: 'ceremony_venue_address', lat: 'ceremony_venue_latitude', lng: 'ceremony_venue_longitude' } as const, typed: '' },
            { ...reception, label: 'Reception' },
          ]
        : [{ ...reception, label: 'Venue' }],
      city: null,
    },
    march: { sections: [] },
  };
}

/**
 * 🪪 A HELPER'S ⚙ ON THE LAB (`/dev/home-lab?as=helper|coordinator&settings=1`, owner 2026-10-31): the SAME rows the
 * action hands a helper — "Your access" alone, read-only (`ownAccessOf`, the builder the action calls) — on fixture
 * seats: a limited helper (every part View, the grant `setGuestAccess` writes) and the hired coordinator on the default
 * coordinator grant (`COORDINATOR_AREAS`). The fixture wedding is 18 Dec, so the last day reads 25 Dec.
 */
/** `eventDate` — the lab event's own day (`?type=` moves it), so "until …" follows that event, not the wedding fixture's 18 Dec. */
export function labYourAccessRows(eventId: string, as: 'helper' | 'coordinator', asked = false, eventDate = '2026-12-18') {
  const yours = ownAccessOf({
    roleSubtype: as === 'coordinator' ? 'wedding_planner_external' : 'viewer',
    permissions: {
      edit_all: false,
      checkout: false,
      invite_hosts: false,
      remove_hosts: false,
      areas: as === 'coordinator' ? { ...COORDINATOR_AREAS } : { ...LIMITED_AREAS },
    },
    window: { eventDate, eventEndDate: null, precision: 'day' },
  });
  // `&asked=1` — the button after a Send: a fixed moment today, 3:04 PM Philippine time (the Send itself goes to the real
  // door, which refuses the lab's made-up event — the lab shows the sheet, not a send).
  const askedAt = asked ? labAskedAt() : null;
  return <EventSettingsRows eventId={eventId} input={null} parents={null} dock={null} yours={yours} yoursAskedAt={askedAt} />;
}

/** The lab's one moment of asking — 3:04 PM today, Philippine time. */
function labAskedAt(): string {
  return `${new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })}T15:04:00+08:00`;
}
