import type { SupabaseClient } from '@supabase/supabase-js';
import { eventWordsFromProfile } from '@/app/[slug]/_lib/event-words';
import { loadMarch } from '@/app/[slug]/_lib/loaders';
import { ENTOURAGE_ROLES } from '@/lib/entourage';
import { baziBirthDataEnabled } from '@/lib/bazi-birthdata';
import { isChineseWedding } from '@/lib/chinese-wedding';
import { parentsOffered, peopleLabels, splitStoredName } from '@/lib/details-your-event';
import { loadVenueBookings, resolveEventVenues } from '@/lib/event-venues';
import { resolveProfile, resolveRoleSetForEvent } from '@/lib/event-type-profile';
import type { EventDatePrecision } from '@/lib/events';
import { logQueryError } from '@/lib/supabase/error-detect';
import { HUB_DRAFT_FACT_COLUMNS, HUB_DRAFT_VENUE_COLUMNS } from '@/lib/hub-draft';

/**
 * ⚡ THE FACTS, APART FROM THE PAGES THAT DRAW THEM. \`readYourEventFacts\` is read
 * by Home's "Round N · x of y" (\`details-guided-progress.ts\`) as well as by the
 * Maker. It used to live beside \`loadYourEvent\`, whose JSX imports the Guest
 * list's entourage panel — so Home's server graph reached that panel's client
 * pieces and made Home a parent of the Details chunk (every page's webpack
 * runtime, \`check-bundle-size.mjs\`). Data only here; the JSX stays in
 * \`details-your-event-load.tsx\`.
 */

/** The event columns the "Your event" items read — each the column its existing screen reads. */
const YOUR_EVENT_COLUMNS =
  'event_type, display_name, bride_name, groom_name, region, mood_feel_key, event_date, event_date_precision, ' +
  // 📅 The couple's still-open date (EB-111) — so the Date row says the picked day, never "Not set".
  'date_mode, date_candidates, date_window_start, date_window_end, date_months, event_days, ' +
  'ceremony_type, secondary_ceremony_type, std_invitation_launch_date, ' +
  'std_film_ceremony_name, std_film_venue_name, std_film_venue_city, ceremony_venue_address, ' +
  'ceremony_venue_latitude, ceremony_venue_longitude, ' +
  // 👪 The parents' names on a christening (`lib/parent-names.ts`).
  'venue_name, venue_address, venue_latitude, venue_longitude, print_details';

type Row = {
  event_type: string | null;
  display_name: string | null;
  bride_name: string | null;
  groom_name: string | null;
  region: string | null;
  mood_feel_key: string | null;
  event_date: string | null;
  event_date_precision: string | null;
  date_mode: string | null;
  date_candidates: string[] | null;
  date_window_start: string | null;
  date_window_end: string | null;
  date_months: string[] | null;
  event_days: number | null;
  ceremony_type: string | null;
  secondary_ceremony_type: string | null;
  std_invitation_launch_date: string | null;
  std_film_ceremony_name: string | null;
  std_film_venue_name: string | null;
  std_film_venue_city: string | null;
  ceremony_venue_address: string | null;
  ceremony_venue_latitude: number | string | null;
  ceremony_venue_longitude: number | string | null;
  venue_name: string | null;
  venue_address: string | null;
  venue_latitude: number | string | null;
  venue_longitude: number | string | null;
  print_details: unknown;
};

const coercePrecision = (v: unknown): EventDatePrecision | null =>
  v === 'year' || v === 'month' || v === 'day' ? v : null;

/**
 * The FACTS "Your event" is drawn from — the event row, its type, the booked
 * venues and the walking order — and whether each item is filled in. The
 * navigator reads them through `loadYourEvent`; the pages that decide before
 * Details draws (the Maker opening on the guided "What's left", Home's "Round N
 * · x of y") read them HERE, the same read, so "done" can never differ between
 * the two (Details part 5). Null when the event row cannot be read.
 *
 * Nothing slow: the date finder's matrix is `loadYourEvent`'s alone.
 */
export async function readYourEventFacts({
  admin,
  eventId,
  parentCount,
  hostCount,
  drafted,
  draftedVenue,
}: {
  admin: SupabaseClient;
  eventId: string;
  parentCount: number;
  hostCount: number;
  /**
   * ✍ The couple's drafted `events` columns (the Event Hub draft). The names
   * typed in the Maker are drafted until Apply (owner 2026-10-01, "wait for
   * apply"), so the Maker shows them — and counts them done — as drafted. The
   * date never is (owner 2026-11-05): it is always the live row's.
   * Omitted = the live row (what a guest reads).
   */
  drafted?: Record<string, unknown>;
  /** 🏛 The draft's Venue-scene card choices (`widgets.venue_map.venue`) — shown as drafted. */
  draftedVenue?: unknown;
}) {
  const rowRes = await admin.from('events').select(YOUR_EVENT_COLUMNS).eq('event_id', eventId).maybeSingle();
  if (rowRes.error || !rowRes.data) {
    if (rowRes.error) logQueryError('LaunchPage.yourEvent', rowRes.error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const row = { ...(rowRes.data as unknown as Row) };
  // 📍 …and the venues typed in the Maker (owner 2026-10-04: venues wait for Apply too).
  for (const c of [...HUB_DRAFT_FACT_COLUMNS, ...HUB_DRAFT_VENUE_COLUMNS]) {
    // The draft holds only some keys of `print_details`: laid into the live ones, as the host's canvas does.
    if (drafted && c in drafted) (row as Record<string, unknown>)[c] = c === 'print_details' ? { ...((row.print_details as object | null) ?? {}), ...((drafted[c] as object | null) ?? {}) } : drafted[c];
  }
  // …and the place's other column says the same (`overlayHubDraftEvent`).
  if (drafted && 'std_film_venue_name' in drafted) row.venue_name = row.std_film_venue_name || null;

  const [profile, roleSet, bookings, march] = await Promise.all([
    resolveProfile(row.event_type ?? 'wedding'),
    resolveRoleSetForEvent(eventId),
    loadVenueBookings(admin, eventId, draftedVenue ?? undefined),
    /* 🚶 The march as the maker draws it — the couple's sides too, and the
       "Not walking" tray beside it (owner 2026-10-06). */
    loadMarch(admin, eventId),
  ]);
  const groups = march.walking;
  const words = eventWordsFromProfile(profile);
  const kind = { words, offeredRoles: roleSet.offeredRoles };

  const precision = row.event_date ? (coercePrecision(row.event_date_precision) ?? 'day') : null;
  const a = splitStoredName(row.bride_name);
  const b = splitStoredName(row.groom_name);
  const people = peopleLabels(profile.terminology.personA, profile.terminology.personB);
  const chinese = isChineseWedding(row);
  /* ⚠ Where the BaZi birth-data section is live, `updateEventMatchCriteria`
     purges birth data unless its consent box is posted — a names-only save
     would erase it. There the Names item is not offered (flag off in prod). */
  const namesWritable = people !== null && !(baziBirthDataEnabled() && chinese);
  /* A one-person event's Name is `display_name`, written alone through the
     same writer's `celebrant_name` door — no birth data near it — so it is
     always offered (owner 2026-09-29, "yes to all 4", item 3). */
  const nameWritable = people === null || namesWritable;
  const venues = resolveEventVenues(bookings, row);
  /* Walks with an entourage member in them — the couple alone is not "a march
     arranged" (the step's ✓ and its "N lines" mean the entourage, as before). */
  const printed = new Set<string>(ENTOURAGE_ROLES);
  const marchLines = groups.reduce((n, g) => n + g.rows.filter((r) => r.some((p) => p !== null && printed.has(p.role))).length, 0);

  return {
    row,
    words,
    kind,
    precision,
    bookings,
    groups,
    /** 🚶 The "Not walking" tray, built like the march; null = unread (never "nobody"). */
    notWalking: march.out,
    /** 🚶 The march itself could not be read (`loadMarch`'s `unread`) — said, never "Nobody walks yet". */
    marchUnread: march.unread === true,
    venues,
    people,
    chinese,
    namesWritable: nameWritable,
    names: [a, b] as const,
    facts: {
      names: [a.first, b.first] as const,
      oneName: people ? null : (row.display_name ?? ''),
      date: { value: row.event_date, dayPrecise: precision === 'day' },
      venueCount: venues.length,
      parentCount,
      /* 👪 THE INVITATION'S HOSTS ARE ITS PARENTS (owner, live walk 2026-10-05:
         the step showed "Ana & Marco · wedding planner external · <email>" — a
         dashboard co-host account, not a person the invitation names). Where the
         type prints parents, only they count; a collaborator account never makes
         the step "set". A type without parents keeps its Kindly-reply host. */
      hostCount: parentsOffered(kind) ? 0 : hostCount,
      marchLines,
    },
  };
}

