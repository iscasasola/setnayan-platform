import { cache } from 'react';
import { createAdminClient } from '@/lib/supabase/admin';
import { resolveEffectiveVisibility } from '@/lib/launch-save-the-date';
import { RESERVED_SLUGS } from '@/lib/reserved-slugs';
import { ACCOUNT_PUBLIC_ID } from '@/lib/person-page-link';
import type { EventDatePrecision } from '@/lib/events';
import {
  resolveProfile as resolveEventTypeProfile,
  surfaceEnabled,
  type EventTypeProfile,
} from '@/lib/event-type-profile';
import { wholeSlug } from '@/lib/whole-slug';

// Shared resolver for the public account profile at setnayan.com/u/[user-slug].
//
// The definition of "a public chapter" (an event this profile is allowed to
// surface) is load-bearing and reused in THREE places that MUST agree:
//   • the page body + generateMetadata (app/u/[userSlug]/page.tsx)
//   • the personalized OG card (app/api/og/u/[slug]/route.ts)
//   • the settings share-doorway gate (dashboard/(account)/profile/page.tsx)
// Keeping it here (one cache()-wrapped resolver) guarantees "≥1 public chapter"
// means the same thing in every gate — a name/hero never leaks anywhere the
// others would have hidden it.

export type PublicProfileEvent = {
  event_id: string;
  slug: string | null;
  display_name: string | null;
  event_date: string | null;
  venue_name: string | null;
  event_type: string | null;
  archived: boolean | null;
  landing_page_visibility: 'public' | 'unlisted' | 'private' | null;
  scheduled_launch_at: string | null;
  landing_page_hero_image_url: string | null;
  monogram_text: string | null;
  monogram_color: string | null;
  monogram_style: string | null;
  monogram_font_key: string | null;
  monogram_frame_key: string | null;
  monogram_custom_svg: string | null;
  monogram_uploaded_svg: string | null;
  /* The celebration's own typeface — see EVENT_FIELDS for why this one column
     and not the three private ones. Read by `resolveCelebrationIdentity`. */
  std_theme: string | null;
  std_film_accent_hex: string | null;
  invite_theme: string | null;
  /* The last day of a celebration that spans several days. `isFinishedEvent`
     reads it so a multi-day event is not "past" on its morning. Zero prod rows
     carry one today, so adding it is behaviour-neutral now and correct the
     first time somebody sets a range — the same reasoning that module records. */
  event_end_date: string | null;
  /* How much of `event_date` is actually known. The poster refuses to print a
     weekday below day precision — see EVENT_FIELDS for the live prod row that
     makes this a correctness column rather than a nicety. */
  event_date_precision: EventDatePrecision | null;
};

/** The account columns the profile reads — one list for both lookups (by slug, by public handle). */
const PROFILE_USER_COLUMNS =
  'user_id, display_name, first_name, last_name, slug, public_profile_enabled, followers_count, profile_view_count, profile_photo_url, profile_focal_x, profile_focal_y, profile_zoom';

export type PublicProfileUser = {
  user_id: string;
  display_name: string | null;
  /** The account's own name parts (`users.first_name` / `last_name`) — the name when no display name is set. */
  first_name: string | null;
  last_name: string | null;
  slug: string | null;
  public_profile_enabled: boolean | null;
  /** The stored ref — an `r2://…` object or a passthrough URL, NOT an <img src>. */
  profile_photo_url: string | null;
  /** The photo's align + zoom (owner 2026-11-06: "yes, use the same control" — the logo's frame). NULL = default. */
  profile_focal_x: number | null;
  profile_focal_y: number | null;
  profile_zoom: number | null;
  /** Public aggregate audience numbers (no graph exposure). */
  followers_count: number;
  profile_view_count: number;
};

export type ResolvedPublicProfile = {
  user: PublicProfileUser;
  /** The events this profile is ever allowed to surface — effectively-public
   *  AND website-enabled-by-type. Empty ⇒ "no public chapter". */
  publicWebsiteEvents: PublicProfileEvent[];
};

/*
 * ⚠ THIS SELECT FEEDS A PUBLIC PAGE. Every column here must be anon-readable —
 * check `supabase/security/exposure-surface.baseline.txt` before adding one.
 *
 * ONE identity column — `std_theme`, added 2026-09-23 — and the count is
 * deliberate. The cover art needs ZERO new columns: `eventCardTreatment()` in
 * lib/event-card-art.ts derives a stable wash and crop from the `event_id` this
 * select already carries. What the cover cannot do is tell his two WEDDINGS
 * apart: measured, they land on hues 204 and 214, ten degrees from each other,
 * so both read blue side by side. `std_theme` is the couple's own Save-the-Date
 * typeface, and two blue covers in different fonts read as two celebrations
 * where two blue covers in one font read as a rendering bug.
 *
 * `event_end_date` joined for the Coming-up/Past split (owner 2026-09-23,
 * "split coming up from past"): `isFinishedEvent` needs it to avoid calling a
 * multi-day celebration finished on its first morning. Also `anon=S`.
 *
 * `std_film_accent_hex` and `invite_theme` joined 2026-09-23 for the approved
 * poster design: the sheet colour IS the accent (wine #9a244f, gold #9b7e00),
 * and `invite_theme` ('capiz') is what draws the panes. They are not decoration
 * — without them every poster falls to the same house stock.
 *
 * ⚠ `invite_theme` IS `anon=-` IN THE BASELINE, UNLIKE THE OTHER TWO, and that
 * was checked rather than waved through. It is already rendered on the couple's
 * own PUBLIC site — `app/[slug]/_lib/hub-look.ts` selects it, as do the public
 * recap and pabuya pages — so the information is public already and the grant
 * governs direct PostgREST reads, not secrecy. Adding it here exposes nothing a
 * visitor cannot already see by opening the celebration itself.
 *
 * `event_date_precision` joined 2026-09-23 with the poster artwork, and it is
 * a CORRECTNESS column, not a decorative one. The poster sets the weekday on
 * its own line — and prod holds a row where that would be a fabrication:
 *
 *     Song Desk Test Night   event_date 2026-08-01   event_date_precision year
 *
 * A real, complete-looking date under a precision saying only the year is
 * known. Without this column the poster announces a Saturday nobody chose.
 * `anon=SIU` — already fully public.
 *
 * `site_bg_color` and `site_button_color` were tried and
 * REMOVED: the cover carries the colour now, so an accent edge was a second
 * answer to a question already answered, and every column on a public read has
 * to pay for itself.
 *
 * ⛔ `moodboard_theme_name` and `story_cover_kind`/`_ref` are deliberately NOT
 * here — all three are `anon=-` in that baseline. One of them would have looked
 * good on the card; they are private fields.
 *
 * ⚠ THAT BAN LIST USED TO NAME `invite_theme` TOO, four paragraphs after the
 * one above explaining why it had been ADDED. Both were true when written and
 * the later change did not reach the earlier list, so one docblock said a
 * column was present and absent at once — and a reader checking the ban would
 * have found it in `EVENT_FIELDS` and had to guess which half was current.
 */
const EVENT_FIELDS =
  'event_id, slug, display_name, event_date, venue_name, event_type, archived, landing_page_visibility, scheduled_launch_at, landing_page_hero_image_url, monogram_text, monogram_color, monogram_style, monogram_font_key, monogram_frame_key, monogram_custom_svg, monogram_uploaded_svg, std_theme, std_film_accent_hex, invite_theme, event_end_date, event_date_precision';

/** The minimum an event row must carry to be put through the public gate. */
export type PublicGateEventFields = {
  slug: string | null;
  event_type: string | null;
  landing_page_visibility: 'public' | 'unlisted' | 'private' | null;
  scheduled_launch_at: string | null;
};

/**
 * THE public gate — "would /[slug] actually render this event to a stranger?"
 *
 * Both halves are load-bearing and must be applied TOGETHER:
 *   (a) effectively-public visibility (so 'unlisted' / 'private' / pre-launch
 *       events never surface), and
 *   (b) the event type enables the public 'website' surface (generic / simple
 *       types don't, so listing one would point at a 404).
 *
 * 🔑 ONE GATE, NOT N CHECKS. This used to be inlined in resolvePublicProfile
 * only. `resolveMutualStoryDays` (lib/person-life-stories.ts) needs the exact
 * same question answered about events the viewer does NOT own, and a second
 * hand-written copy is a second chance to forget half of it — the lesson the
 * guest photo-wall cost (three surfaces each asking their own version). Every
 * caller asks HERE.
 */
export async function filterPubliclyVisibleEvents<T extends PublicGateEventFields>(
  events: T[],
): Promise<T[]> {
  const withSlug = events.filter((e) => !!e.slug);
  if (withSlug.length === 0) return [];
  // Resolve once per distinct event_type (resolveEventTypeProfile is React-cached)
  // — and all of them together: one type's answer never waits on another's.
  const types = [...new Set(withSlug.map((e) => e.event_type ?? ''))];
  const profiles = await Promise.all(types.map((et) => resolveEventTypeProfile(et)));
  const byType = new Map(types.map((et, i) => [et, profiles[i] as EventTypeProfile]));
  return filterPubliclyVisibleEventsGiven(events, (et) => byType.get(et) ?? null);
}

/**
 * THE SAME GATE, with each event type's profile handed in — for a caller that
 * already holds them (the home page works them out from the public rows it
 * remembers). Both halves are applied here, together, for both callers; this is
 * where the rule is written. Pure: no read, no session.
 *
 * A type whose profile is not handed in is NOT listed — the safe direction.
 */
export function filterPubliclyVisibleEventsGiven<T extends PublicGateEventFields>(
  events: T[],
  profileOf: (eventType: string) => EventTypeProfile | null,
): T[] {
  const withSlug = events.filter((e): e is T & { slug: string } => !!e.slug);
  if (withSlug.length === 0) return [];
  const websiteByType = new Map<string, boolean>();
  for (const et of new Set(withSlug.map((e) => e.event_type ?? ''))) {
    const profile = profileOf(et);
    websiteByType.set(et, profile ? surfaceEnabled(profile, 'website') : false);
  }
  return withSlug.filter(
    (e) =>
      resolveEffectiveVisibility(e) === 'public' &&
      (websiteByType.get(e.event_type ?? '') ?? false),
  );
}

/**
 * 🔒 A REFUSED READ IS NOT "NO SUCH PROFILE" AND NOT "NOTHING PUBLIC" (final check A1-070, 25 Nov 2026). Every read
 * here used to ignore its error: a failed user read became a 404, a failed memberships or events read became
 * "Nothing public to show yet", and both pages are kept for 60 s, so the wrong state was served to others too. A
 * refused read now throws this, so the page shows the error screen and the cached copy keeps its last good version.
 */
export class PublicProfileReadError extends Error {
  constructor(what: string, cause: unknown) {
    super(`public profile read failed: ${what}`);
    this.name = 'PublicProfileReadError';
    this.cause = cause;
  }
}

// Wrapped in cache() so every caller in one request (page body +
// generateMetadata; or the OG route) shares a single set of queries.
export const resolvePublicProfile = cache(async function resolvePublicProfile(
  userSlugRaw: string,
): Promise<ResolvedPublicProfile | null> {
  const userSlug = (userSlugRaw ?? '').toLowerCase();
  // A path segment that's a reserved word is never a user profile.
  if (!userSlug || RESERVED_SLUGS.has(userSlug)) return null;

  const admin = createAdminClient();
  /*
    🔑 THE SLUG FIRST, THEN THE ACCOUNT'S PUBLIC HANDLE (owner 2026-10-25, People: "i should be able to see
    it because they have account already"). Most accounts have NO slug — the 2027-04 backfill ran once and
    only the sign-up "you" step sets one after it (18 of 27 accounts had none on 2026-10-25) — so a page
    keyed on the slug alone left most people with no page at all. `users.public_id` (S89U-…) is already
    the public handle People acts on; `/u/S89U-…` resolves through it and the page forwards to the slug
    whenever one exists. Every gate below (enabled · public events · chapters) is unchanged — this only
    widens which ADDRESS finds the account, never what a stranger is shown at it.
  */
  const byPublicId = ACCOUNT_PUBLIC_ID.test(userSlugRaw ?? '');
  const { data: userRow, error: userError } = await admin
    .from('users')
    .select(
      /*
        ⚖ `profile_photo_url` IS ON A PUBLIC READ, BY OWNER RULING 2026-09-23.
        Asked whether turning the public profile ON counts as consent to publish
        the photo, he answered: "yes, turning it on is the consent". So the
        switch is the consent, and the page shows the face of an account that
        opted in.

        ⛔ `share_profile_photo_with_hosts` IS NOT READ HERE AND MUST NOT BE.
        It is a SEPARATE, NARROWER consent — "whether the couple running an event
        you have joined may see your photo" — opt-in, defaulting to OFF, owner
        2026-09-20. Two consents about one photo with different audiences stay
        two; folding them would make one column do two jobs and quietly widen
        the narrower one.
      */
      PROFILE_USER_COLUMNS,
    )
    .ilike('slug', wholeSlug(userSlug))
    .maybeSingle();
  if (userError) throw new PublicProfileReadError('users by slug', userError);
  let row = userRow;
  if (!row && byPublicId) {
    const byId = await admin
      .from('users')
      .select(PROFILE_USER_COLUMNS)
      .eq('public_id', (userSlugRaw ?? '').toUpperCase())
      .maybeSingle();
    if (byId.error) throw new PublicProfileReadError('users by public id', byId.error);
    row = byId.data;
  }
  if (!row) return null;
  return finishResolve(admin, row);
});

async function finishResolve(
  admin: ReturnType<typeof createAdminClient>,
  userRow: Record<string, unknown>,
): Promise<ResolvedPublicProfile> {
  const user: PublicProfileUser = {
    user_id: userRow.user_id as string,
    display_name: (userRow.display_name as string | null) ?? null,
    first_name: (userRow.first_name as string | null) ?? null,
    last_name: (userRow.last_name as string | null) ?? null,
    slug: (userRow.slug as string | null) ?? null,
    public_profile_enabled:
      (userRow.public_profile_enabled as boolean | null) ?? null,
    profile_photo_url: (userRow.profile_photo_url as string | null) ?? null,
    profile_focal_x: (userRow.profile_focal_x as number | null) ?? null,
    profile_focal_y: (userRow.profile_focal_y as number | null) ?? null,
    profile_zoom: (userRow.profile_zoom as number | null) ?? null,
    followers_count: Number(userRow.followers_count ?? 0),
    profile_view_count: Number(userRow.profile_view_count ?? 0),
  };

  // Events this account owns (couple member), that have a public slug.
  const { data: memberships, error: membershipsError } = await admin
    .from('event_members')
    .select('event_id')
    .eq('user_id', user.user_id)
    .eq('member_type', 'couple');
  if (membershipsError) throw new PublicProfileReadError('event_members', membershipsError);
  const eventIds = (memberships ?? []).map((m) => m.event_id as string);
  const { data: events, error: eventsError } =
    eventIds.length === 0
      ? { data: [], error: null }
      : await admin.from('events').select(EVENT_FIELDS).in('event_id', eventIds);
  if (eventsError) throw new PublicProfileReadError('events', eventsError);

  const all = (events ?? []) as PublicProfileEvent[];
  // Mirror the /[slug] target's BOTH gates — see filterPubliclyVisibleEvents.
  const publicWebsiteEvents = await filterPubliclyVisibleEvents(all);

  return { user, publicWebsiteEvents };
}

/** Newest public chapter (by event_date desc, nulls last) — the OG card's hero
 *  source + the profile's representative celebration. Null when there are none. */
export function mostRecentPublicChapter(
  events: PublicProfileEvent[],
): PublicProfileEvent | null {
  if (events.length === 0) return null;
  return [...events].sort((a, b) => {
    const da = a.event_date ?? '';
    const db = b.event_date ?? '';
    if (da === db) return 0;
    if (!da) return 1;
    if (!db) return -1;
    return db.localeCompare(da);
  })[0]!;
}

