import { cache } from 'react';
import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import {
  isMissingRelationError,
  logQueryError,
} from '@/lib/supabase/error-detect';
import { anInvitationStillOnTheList } from '@/lib/event-board';
import { BOOKED_EVENT_VENDOR_STATUSES, isBookedStatus } from '@/lib/booked-status';
import { isTransientReadError, schemaBlipError, withSchemaRetry } from '@/lib/read-retry';

export type EventRow = {
  event_id: string;
  public_id: string;
  /** event_type_vocab key — DB-driven open vocabulary since the 2026-06-13
      cutover (admin-created at /admin/event-types), not a closed union. The
      old 7-value union here had already drifted (no debut / gender_reveal). */
  event_type: string;
  display_name: string;
  event_date: string | null;
  /**
   * Last day, when the celebration spans several (event-type-profile
   * `multiDay`). NULL on a one-day event and on every prod row today. Read by
   * `isFinishedEvent` so a wedding week does not move to the Finished shelf on
   * its first morning — the same "when did this end" the full-res retention
   * floor already uses.
   */
  event_end_date?: string | null;
  is_primary: boolean;
  archived: boolean;
  venue_name: string | null;
  venue_address: string | null;
  /**
   * Per-event monogram from iteration 0002 § Branding (locked 2026-05-13).
   * Both columns may be null — the dashboard chrome falls back to the
   * derived `M & J`-style monogram from `display_name` when text is null.
   */
  monogram_text: string | null;
  monogram_color: string | null;
  /**
   * Onboarding free-monogram design (owner-locked 2026-06-03 — the couple's
   * chosen {frame, font} preset persisted by app/onboarding/wedding). The
   * event switcher renders this as the couple's icon (letters-forward in the
   * chosen font + ink). Optional: older / non-onboarding events have neither.
   */
  monogram_frame_key?: string | null;
  monogram_font_key?: string | null;
  monogram_style?: string | null;
  /**
   * Cipher / Bespoke-AI custom mark (owner 2026-06-15: "show the custom SVG
   * everywhere"). When present it IS the couple's monogram — the chrome icon
   * renders it over the lettered design so there's one mark everywhere, not a
   * letters-in-chrome / SVG-on-hero split. Optional: most events have none.
   */
  monogram_custom_svg?: string | null;
  /**
   * Couple-UPLOADED monogram (owner rule 2026-06-15) — their own mark, stored as
   * render-ready SVG. Top priority: the chrome icon reads
   * `monogram_uploaded_svg ?? monogram_custom_svg`, so an upload overrules the
   * AI/Cipher mark AND the lettered lockup. Optional; NULL = no upload.
   */
  monogram_uploaded_svg?: string | null;
  /**
   * Setnayan AI subscription status · production column kept the
   * concierge_status name even after the 2026-05-24 8th-row spec lock
   * specced renaming to todays_focus_status (the rename never shipped
   * per [[feedback_setnayan_latest_spec_priority]] · latest shipped
   * state wins).
   *
   * Drives the DIY/Paid wizard surface bifurcation locked 2026-05-30:
   *   'diy' (default · free tier) → WIZARD_TASKS_DIY 9-card Foundation
   *   'trial' / 'active' (paid Setnayan AI) → WIZARD_TASKS_PAID full 65-card
   *   'expired' (lapsed paid) → falls back to WIZARD_TASKS_DIY
   *
   * Read by `getCarouselTasks` in apps/web/lib/wizard.ts. May be null
   * for legacy rows that pre-date the column · null is treated as
   * 'diy' (the safe default).
   */
  concierge_status: 'diy' | 'trial' | 'active' | 'expired' | null;
  /**
   * When the event row was created (`timestamptz`, NOT NULL in the base table).
   * Read as the checklist's RUNWAY ANCHOR: a task may never be due before the
   * plan existed, so `lib/checklist.checklistRunwayFor` compresses the template
   * offsets into the days between this stamp and the event date. Optional here
   * only so a caller that doesn't select it still typechecks — a missing value
   * degrades to "no compression", the pre-2026-08-01 behaviour.
   */
  created_at?: string | null;
  /**
   * Candidate days (`date[]`) and the planning window's opening day — the
   * date-as-OUTPUT columns the non-wedding types seed at creation while
   * `event_date` stays NULL until it locks.
   *
   * Selected here for ONE reason: `lib/checklist.checklistAnchorDateFor` needs
   * them to resolve the same deadline anchor the checklist page resolves, so a
   * launcher card and the page it links to can't disagree about what is
   * overdue. They are NOT a substitute for `event_date` anywhere else — the
   * launcher's own `isPast()`, the countdown, and day-of/recap mode all keep
   * reading the locked date, because a candidate is a guess and a guess must
   * not move an event into "day-of" or under "Completed".
   *
   * Both `SELECT`-granted to `authenticated` (verified against prod
   * 2026-08-01 via `has_column_privilege`) — a revoked column would error the
   * WHOLE `fetchUserEvents` read, and this query powers every dashboard.
   */
  date_candidates?: string[] | null;
  date_window_start?: string | null;
  /**
   * The event's PUBLIC ADDRESS (`setnayan.com/<slug>`) — read here for exactly
   * one reason: a person who was INVITED to an event cannot be sent to
   * `/dashboard/[eventId]`, which admits `member_type = 'couple'` only, so the
   * events board routes their card to `/{slug}` instead (lib/event-board.ts).
   *
   * NULLABLE, and one prod event is null today — a host who has not opened a
   * public page yet. Callers must handle null rather than build `/null`.
   *
   * `SELECT`-granted to `authenticated` AND `anon` (verified against prod
   * 2026-08-13 via `has_column_privilege`) — a revoked column would reject the
   * WHOLE `fetchUserEvents` query, and this read powers every dashboard.
   */
  slug?: string | null;
};

export type EventWithRole = EventRow & {
  member_type: 'couple' | 'guest' | 'vendor' | 'coordinator';
  /** #7b: TRUE = this membership was auto-surfaced (not an explicit join). */
  auto_surfaced?: boolean;
};

type MembershipQueryRow = {
  member_type: EventWithRole['member_type'];
  auto_surfaced?: boolean | null;
  /** The guest row this membership was saved from (null for most hosts). */
  guest_id?: string | null;
  /** That row, read under the caller's RLS — null once it is removed. */
  seat?: { guest_id: string } | { guest_id: string }[] | null;
  events: EventRow | EventRow[] | null;
};

/**
 * Fetches every event the signed-in user is a member of. Returns the rows
 * sorted with primary events first, then by event date ascending.
 *
 * RLS already filters to the current user via Pattern B + Pattern A overlap;
 * the `.eq('user_id', userId)` is a defense-in-depth narrowing.
 *
 * Wrapped in React `cache()` so the outer dashboard layout and the per-event
 * layout (which both need the switcher list) share a single round-trip per
 * request. Cache key is (supabase, userId, memberType); the cached Supabase
 * client (lib/supabase/server.ts) keeps the first arg identity-stable so
 * the dedupe actually fires.
 */
export const fetchUserEvents = cache(async (
  supabase: SupabaseClient,
  userId: string,
  memberType?: EventWithRole['member_type'],
): Promise<EventWithRole[]> => {
  const { events, error } = await readUserEvents(supabase, userId, memberType);
  if (error) return logUserEventsDegrade(error, userId, memberType);
  return events;
});

/**
 * `fetchUserEvents`, except that a schema-cache BLIP which outlasted the retry
 * window THROWS `SchemaBlipError` instead of degrading to `[]` — for the
 * surfaces where an empty list becomes a redirect or a "nothing here" (Home,
 * EventLayout's guest door). Every other error degrades exactly as
 * `fetchUserEvents` does. Same cached read, so calling both costs one trip.
 * 🛡 lib/read-retry.test.ts.
 */
export async function fetchUserEventsOrReconnect(
  supabase: SupabaseClient,
  userId: string,
  memberType?: EventWithRole['member_type'],
): Promise<EventWithRole[]> {
  const { events, error, status } = await readUserEvents(supabase, userId, memberType);
  if (error && isTransientReadError(error, status)) {
    logQueryError('fetchUserEvents', error, { user_id: userId, member_type: memberType ?? null }, 'will_throw');
    throw schemaBlipError('fetchUserEvents', error);
  }
  if (error) return logUserEventsDegrade(error, userId, memberType);
  return events;
}

/**
 * 👻 DID THE BOARD'S READ ANSWER? (Build 5 Lane H, the empty look.) `fetchUserEvents` degrades to `[]` on every
 * non-blip error — RLS denial included — so `[]` alone cannot say "none". This asks the SAME cached read whether it
 * errored: zero extra trips. A greyed-out "Example" is drawn only when this is `false`, never beside a refused read.
 */
export async function userEventsReadRefused(
  supabase: SupabaseClient,
  userId: string,
  memberType?: EventWithRole['member_type'],
): Promise<boolean> {
  const { error } = await readUserEvents(supabase, userId, memberType);
  return Boolean(error);
}

/**
 * The one read behind both. A schema-cache blip is retried for a few seconds
 * (`withSchemaRetry`) before anyone decides what its failure means.
 */
const readUserEvents = cache(async (
  supabase: SupabaseClient,
  userId: string,
  memberType?: EventWithRole['member_type'],
): Promise<{ events: EventWithRole[]; error: PostgrestError | null; status: number | null }> => {
  /* ⚡ ONE TRIP FOR THE THREE PERSONAL SHELVES (measured 2026-10-16). The events board, the
     account chrome and the event layout ask for 'couple', 'guest' and 'coordinator' in the same
     render — three identical embedded reads of `event_members`, differing only in one filter,
     on EVERY page and every prefetch. They now share one read of the three and split it here:
     the same rows (the filter moved from the URL to this line), the same error for each caller
     (it was the same table, policy and query), the same order (the sort is stable). 'vendor'
     and "every membership" keep their own read — a supplier can hold hundreds of client rows
     that no couple surface should pay for. 🔒 lib/the-shelves-share-one-read.test.ts */
  if (memberType && PERSONAL_SHELVES.includes(memberType)) {
    const all = await readPersonalShelves(supabase, userId);
    if (all.error) return all;
    return { ...all, events: all.events.filter((e) => e.member_type === memberType) };
  }
  const { data, error, status } = await withSchemaRetry(() => buildUserEventsQuery(supabase, userId, memberType));
  if (error) return { events: [], error, status: status ?? null };
  return { events: shapeUserEvents(data), error: null, status: status ?? null };
});

const PERSONAL_SHELVES: readonly EventWithRole['member_type'][] = ['couple', 'guest', 'coordinator'];

const readPersonalShelves = cache(async (
  supabase: SupabaseClient,
  userId: string,
): Promise<{ events: EventWithRole[]; error: PostgrestError | null; status: number | null }> => {
  const { data, error, status } = await withSchemaRetry(() =>
    buildUserEventsQuery(supabase, userId, undefined, PERSONAL_SHELVES),
  );
  if (error) return { events: [], error, status: status ?? null };
  return { events: shapeUserEvents(data), error: null, status: status ?? null };
});

/**
 * 🏠 THE EVENTS ON YOUR HOME — every event My Home's Yours list holds: the ones you host (`couple`), help with
 * (`coordinator`) or are invited to (`guest`). The SAME cached read the Yours list is built from (`readPersonalShelves`,
 * via `fetchUserEventsOrReconnect` for each of the three), so it costs nothing extra on a render that already read it,
 * and two pages can never disagree about which events are yours.
 *
 * Discover reads it to leave those events out (owner 2 Dec 2026, DECISION_LOG "DISCOVER IS 'EVERYTHING ELSE'"):
 * Discover never repeats what Home shows. A refused read is `{ ok: false }` — never an empty set, which would let
 * your own events back onto Discover. 🔒 `lib/discover-is-everything-else.test.ts`.
 */
export async function readYoursEventIds(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ ok: true; ids: ReadonlySet<string> } | { ok: false }> {
  const { events, error } = await readPersonalShelves(supabase, userId);
  if (error) return { ok: false };
  return { ok: true, ids: new Set(events.map((e) => e.event_id)) };
}

function buildUserEventsQuery(
  supabase: SupabaseClient,
  userId: string,
  memberType?: EventWithRole['member_type'],
  memberTypes?: readonly EventWithRole['member_type'][],
) {
  let query = supabase
    .from('event_members')
    .select(
      `member_type,
       auto_surfaced,
       guest_id,
       seat:guests!event_members_guest_id_fkey ( guest_id ),
       events:event_id (
         event_id,
         public_id,
         event_type,
         display_name,
         event_date,
         event_end_date,
         is_primary,
         archived,
         venue_name,
         venue_address,
         monogram_text,
         monogram_color,
         monogram_frame_key,
         monogram_font_key,
         monogram_style,
         monogram_custom_svg,
         monogram_uploaded_svg,
         concierge_status,
         created_at,
         date_candidates,
         date_window_start,
         slug
       )`,
    )
    .eq('user_id', userId);

  if (memberType) {
    query = query.eq('member_type', memberType);
  } else if (memberTypes) {
    query = query.in('member_type', [...memberTypes]);
  }
  // Account auto-surface (#7b): hide events the guest opted OUT of — a "no"
  // (declined or left) stamps event_members.hidden_at. Normal memberships have
  // hidden_at NULL, so this only ever filters opted-out auto-surfaced rows.
  return query.is('hidden_at', null);
}

function logUserEventsDegrade(
  error: PostgrestError,
  userId: string,
  memberType?: EventWithRole['member_type'],
): EventWithRole[] {
  // Graceful-degrade on missing-relation — this query is load-bearing
  // for the entire /dashboard/[eventId]/* layout (it powers the event
  // switcher). A missing column (e.g. `monogram_text` added 2026-05-13
  // — pushed long ago — but parallel risk for any future events table
  // ADD COLUMN) would crash every authenticated dashboard page, not
  // just the surface that triggered it. Empty switcher list is the
  // safer fallback than a hard crash; the current event still renders
  // via the parent layout's separate `.from('events').single()` query.
  if (isMissingRelationError(error)) {
    logQueryError(
      'fetchUserEvents',
      error,
      { user_id: userId, member_type: memberType ?? null },
      'graceful_degrade',
    );
    return [];
  }
  // 6th-pass hotfix 2026-05-23 — collapse to graceful-degrade-always.
  //
  // PR #404 (3rd pass) had this branch RE-THROW for "real bugs" (RLS
  // denial / auth expiry / network failure), with structured Sentry
  // context preserved before the throw. Sweep #1 of the 5-way parallel
  // investigation traced Sentry digest 3284377371 to THIS specific
  // throw — the layout-level `fetchUserEvents` on a Promise.all that
  // bubbles to the same error.tsx as any page-level throw, crashing
  // EVERY /dashboard/[eventId]/* surface (guests page included).
  //
  // PR #416 (5th pass) collapsed `fetchGuestsByEvent` to graceful-
  // degrade-always but left this layout-level throw intact — owner
  // hit digest 3284377371 again as predicted.
  //
  // The pragmatic move after 5 passes: empty event switcher >
  // crashed event-scoped tree. The layout's separate single-event
  // SELECT still works to render the current event; only the switcher
  // dropdown's "other events" list becomes empty when this fires.
  // The structured Sentry breadcrumb still surfaces the root cause
  // for follow-up triage.
  logQueryError(
    'fetchUserEvents',
    error,
    { user_id: userId, member_type: memberType ?? null },
    'graceful_degrade',
  );
  return [];
}

function shapeUserEvents(data: unknown): EventWithRole[] {
  const rows = (data ?? []) as unknown as MembershipQueryRow[];

  const events: EventWithRole[] = rows
    // A removed guest row is not an invitation any more — never a
    // "You're invited" card onto a hub that says "not on the guest list".
    .filter((row) =>
      anInvitationStillOnTheList({
        member_type: row.member_type,
        guest_id: row.guest_id,
        seat: Array.isArray(row.seat) ? row.seat[0] : row.seat,
      }),
    )
    .flatMap((row) => {
      const eventArray = Array.isArray(row.events)
        ? row.events
        : row.events
          ? [row.events]
          : [];
      return eventArray.map((e) => ({
        ...e,
        member_type: row.member_type,
        auto_surfaced: row.auto_surfaced ?? false,
      }));
    })
    .sort((a, b) => {
      if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
      if (a.event_date && b.event_date) return a.event_date.localeCompare(b.event_date);
      if (a.event_date) return -1;
      if (b.event_date) return 1;
      return 0;
    });

  return events;
}

// Post-wedding grace window before an event flips to "expired" on the
// event-switcher carousel and on per-feature App Store-detail surfaces.
// Mirrors EXPIRATION_GRACE_DAYS in lib/add-on-state.ts — keep both in sync.
const EVENT_EXPIRATION_GRACE_DAYS = 90;

/**
 * Returns TRUE when the event has passed its post-wedding grace cutoff,
 * matching the App Store-detail page's "expired" state (lib/add-on-state.ts).
 * Archived events are NOT classified as expired here — the dashboard layout
 * filters archived events out of the switcher upstream.
 */
export function isEventExpiredForSwitcher(
  event: Pick<EventRow, 'event_date'>,
): boolean {
  if (!event.event_date) return false;
  const eventDate = new Date(event.event_date);
  if (Number.isNaN(eventDate.getTime())) return false;
  const cutoff = new Date(eventDate);
  cutoff.setDate(cutoff.getDate() + EVENT_EXPIRATION_GRACE_DAYS);
  return cutoff.getTime() < Date.now();
}

/**
 * Sort the events feed for the chrome event-switcher carousel:
 *   1. Active events first — primary first, then event_date ascending.
 *   2. Expired events pushed to the end — newest-expired first,
 *      oldest-expired last (i.e. event_date descending), so the oldest
 *      expired event lands at the rightmost / final slot.
 *
 * Owner directive 2026-05-17 — "Expired Events will be at the right most
 * of the lists. (oldest expired is the farthest)."
 */
export function sortEventsForSwitcher<T extends EventRow>(events: T[]): T[] {
  const active: T[] = [];
  const expired: T[] = [];
  for (const e of events) {
    if (isEventExpiredForSwitcher(e)) expired.push(e);
    else active.push(e);
  }
  active.sort((a, b) => {
    if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
    if (a.event_date && b.event_date) return a.event_date.localeCompare(b.event_date);
    if (a.event_date) return -1;
    if (b.event_date) return 1;
    return 0;
  });
  expired.sort((a, b) => {
    if (a.event_date && b.event_date) return b.event_date.localeCompare(a.event_date);
    if (a.event_date) return -1;
    if (b.event_date) return 1;
    return 0;
  });
  return [...active, ...expired];
}

/**
 * ANY calendar date (a DATE column), rendered without a timezone anywhere near it.
 *
 * ── THE RULE, ONCE, FOR ALL 61 OF THEM ──────────────────────────────────────
 * A DATE column is a day on a calendar: no time, no zone. `new Date('2026-12-12')`
 * turns it into midnight UTC, which is the EVENING OF THE 11th anywhere west of
 * Greenwich — so a due date, a wedding day or a proposal expiry reads a day early
 * to a reader in the Americas or Europe. Filipino weddings have exactly those
 * readers: the relatives booking flights.
 *
 * This parses the digits and renders them. There is no instant involved at any
 * point, so there is nothing for a timezone to shift.
 *
 * ⚠ Do NOT use this for a timestamp (`timestamptz`). A real instant SHOULD move
 * with the reader — that is what it is for. This is only for a value that names
 * a day.
 *
 * `new Date(`${iso}T00:00:00`)` is the other correct idiom and several surfaces
 * already use it — it pins the value to local midnight, so the calendar day
 * survives. Both work; this one is preferred because it cannot be written
 * half-right.
 */
export function formatCalendarDate(
  iso: string | null | undefined,
  opts: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric' },
  locale = 'en-PH',
): string {
  if (typeof iso !== 'string' || iso.length === 0) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return '';
  const [, y, mo, d] = m;
  // A LOCAL date built from the parts — the day the value names, whatever zone
  // the reader is in.
  return new Date(Number(y), Number(mo) - 1, Number(d)).toLocaleDateString(locale, opts);
}

/**
 * The event's date, as a long form ("December 12, 2026").
 *
 * ── WHY THE PARTS ARE PARSED BY HAND ────────────────────────────────────────
 * `events.event_date` is a **DATE** column — a calendar day, with no time and
 * no timezone. `new Date('2026-12-12')` turns it into midnight UTC, which is
 * the evening of **11 December** anywhere west of Greenwich. Rendered there,
 * a 12 December wedding read as **11 December**.
 *
 * That is not a rounding error to a Filipino family: the relatives most likely
 * to be reading a save-the-date on a US phone are exactly the ones flying in.
 * It appeared on the save-the-date card, the invitation and the countdown, and
 * it was invisible to everyone testing from the Philippines — and to CI, which
 * runs in UTC.
 *
 * `formatEventDateWithPrecision` directly below has always done this correctly
 * and says why in its own comment. This function, with 41 call sites to that
 * one's 6, never got the same treatment.
 */
export function formatEventDate(iso: string | null, locale = 'en-US'): string {
  if (!iso) return '';
  const [yearStr, monthStr, dayStr] = iso.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  // Fall back to the old parse for anything that is not a plain calendar day,
  // so a caller passing a full timestamp is not silently mangled.
  if (!year || !month || !day) {
    const loose = new Date(iso);
    if (Number.isNaN(loose.getTime())) return '';
    return loose.toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' });
  }
  // A LOCAL date built from the parts: the day the couple picked survives
  // whatever timezone the reader happens to be in.
  return new Date(year, month - 1, day).toLocaleDateString(locale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

/**
 * Task #39 (2026-05-22) — render the event date with precision-aware
 * phrasing. Year precision reads as "Sometime in 2027"; month precision
 * reads as "August 2027"; day precision reads as the full long form
 * ("Friday, August 15, 2027"). For year/month modes, event_date stores
 * the first-day-of-range placeholder ('2027-01-01' / '2027-08-01') so we
 * parse parts manually to avoid timezone drift on the DATE column.
 *
 * Returns empty string when iso is null. The "Date to be confirmed"
 * empty-state copy is handled at the call site so the literal isn't
 * duplicated across surfaces.
 */
export type EventDatePrecision = 'year' | 'month' | 'day';

export function formatEventDateWithPrecision(
  iso: string | null,
  precision: EventDatePrecision,
  locale = 'en-US',
): string {
  if (!iso) return '';
  // Parse parts manually to avoid timezone drift on the DATE column.
  const [yearStr, monthStr, dayStr] = iso.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (!year || !month || !day) return iso;

  if (precision === 'year') {
    return `Sometime in ${year}`;
  }
  if (precision === 'month') {
    const d = new Date(year, month - 1, 1);
    return d.toLocaleDateString(locale, { year: 'numeric', month: 'long' });
  }
  // precision === 'day'
  const d = new Date(year, month - 1, day);
  return d.toLocaleDateString(locale, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

/**
 * Task #39 — countdown phrasing per precision. Day-precision returns the
 * canonical "N days to go" / "today!" / "N days ago" string (matches the
 * existing WelcomeHeader behavior). Month-precision returns "in N months"
 * approximate. Year-precision returns "this year" if same calendar year,
 * "in N months" if next year is < 12 months away, or null when the year
 * is too distant for a meaningful countdown (the precision itself is
 * already the countdown signal).
 */
export function formatEventCountdown(
  iso: string | null,
  precision: EventDatePrecision,
  now: Date = new Date(),
): string | null {
  if (!iso) return null;
  const [yearStr, monthStr, dayStr] = iso.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (!year || !month || !day) return null;

  if (precision === 'day') {
    const event = new Date(year, month - 1, day);
    event.setHours(0, 0, 0, 0);
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const ms = event.getTime() - today.getTime();
    const days = Math.round(ms / 86_400_000);
    if (days > 0) return `${days} day${days === 1 ? '' : 's'} to go`;
    if (days === 0) return 'today!';
    const absDays = Math.abs(days);
    return `${absDays} day${absDays === 1 ? '' : 's'} ago`;
  }

  if (precision === 'month') {
    const event = new Date(year, month - 1, 1);
    const today = new Date(now.getFullYear(), now.getMonth(), 1);
    const months =
      (event.getFullYear() - today.getFullYear()) * 12 + (event.getMonth() - today.getMonth());
    if (months > 0) return `in ${months} month${months === 1 ? '' : 's'}`;
    if (months === 0) return 'this month';
    const absMonths = Math.abs(months);
    return `${absMonths} month${absMonths === 1 ? '' : 's'} ago`;
  }

  // precision === 'year'
  const nowYear = now.getFullYear();
  if (year === nowYear) return 'this year';
  if (year === nowYear + 1) {
    // Approximate months to start of next year — never less than 1.
    const monthsToYearStart = 12 - now.getMonth();
    return `in ${monthsToYearStart} month${monthsToYearStart === 1 ? '' : 's'}`;
  }
  if (year < nowYear) return `${nowYear - year} year${nowYear - year === 1 ? '' : 's'} ago`;
  // Year is 2+ years away — precision itself is the countdown. Skip.
  return null;
}

/**
 * Task #39 — precision ranking for the refine-only ratchet. Higher value
 * means more precise. Used to gate widening when confirmed vendors exist.
 */
export const PRECISION_ORDER: Record<EventDatePrecision, number> = {
  year: 0,
  month: 1,
  day: 2,
};

/**
 * Task #41 (2026-05-22) — is this event_date "in the past" given its
 * precision? Past wedding dates are nonsensical (a wedding either hasn't
 * happened yet or has already happened — there's no editing-back-in-time).
 *
 * "Past" is precision-aware: for year precision we accept the whole year
 * as still-future until Dec 31 of that year has passed; for month
 * precision we accept the whole month until its last day has passed; for
 * day precision we accept today and reject earlier days.
 *
 * Used by:
 *   - updateEventDate server action — defense-in-depth rejection of past
 *     submissions even if the client `min` attributes are bypassed.
 *   - Event home polish — surface a muted warning chip on existing events
 *     whose date is already in the past (e.g. the "Bonbon and Chihuahua"
 *     event that originally surfaced this bug 2026-05-22).
 */
export function isEventDateInPast(
  iso: string | null,
  precision: EventDatePrecision,
  now: Date = new Date(),
): boolean {
  if (!iso) return false;
  const [yearStr, monthStr, dayStr] = iso.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (!year || !month || !day) return false;

  // Effective "last day still considered future" per precision.
  let effective: Date;
  if (precision === 'year') {
    effective = new Date(year, 11, 31);
  } else if (precision === 'month') {
    // Last day of the given month: day 0 of next month.
    effective = new Date(year, month, 0);
  } else {
    effective = new Date(year, month - 1, day);
  }
  effective.setHours(0, 0, 0, 0);

  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  return effective.getTime() < today.getTime();
}

/** A stored precision, or null when it is not one of the three. */
export function eventDatePrecisionOf(v: unknown): EventDatePrecision | null {
  return v === 'year' || v === 'month' || v === 'day' ? v : null;
}

/**
 * 🗓 THE DATE'S GATES, AS ONE ANSWER — read by the event's one date door,
 * `updateEventDate`, which every place a couple sets the date posts to (owner
 * 2026-11-05, "it shouldn't rely on the hub" — the Event Hub's Apply no longer
 * writes a date). One rule:
 *
 *   · `in_past` — the new date has already gone by at its precision (Task #41);
 *   · `locked`  — the day moves while a supplier is booked (Task #37);
 *   · `widens`  — the same day, made LESS precise while a supplier is booked
 *     (Task #39's refine-only ratchet: year → month → day, never back).
 *
 * `confirmedVendorCount` is only asked when `eventDateChangeIsGoverned` says
 * the change could need it. Null = the change may be written.
 */
export type EventDateRefusal = 'in_past' | 'locked' | 'widens';

type DateFact = { date: string | null; precision: unknown };

/** Would moving `prior` → `next` need the booked-supplier count? (A first date never does.) */
export function eventDateChangeIsGoverned(prior: DateFact, next: { date: string | null; precision: EventDatePrecision }): boolean {
  if (!prior.date) return false;
  const priorPrecision = eventDatePrecisionOf(prior.precision) ?? 'year';
  return next.date !== prior.date || PRECISION_ORDER[next.precision] < PRECISION_ORDER[priorPrecision];
}

export function eventDateRefusal(
  prior: DateFact,
  next: { date: string | null; precision: EventDatePrecision },
  confirmedVendorCount: number,
  now: Date = new Date(),
  /**
   * 🗓 THE BOOKED SUPPLIERS HAVE CLEARED THIS DATE (owner 2026-10-02, Q8; and
   * the clashing-date flow 2026-10-01): every booked supplier can do the new
   * day — or every one whose calendar clashes answered Move. Only then does a
   * date with booked suppliers move (`dateMoveClearance`, lib/date-change.ts,
   * asked by `updateEventDate` through `dateApplyClearance`). The blanket "a
   * booked supplier's date can't move" is relaxed for THAT case only: a wider
   * precision (`widens`) and a day gone by (`in_past`) are refused whatever the
   * suppliers said, and a caller that does not ask keeps the lock.
   */
  cleared = false,
): EventDateRefusal | null {
  if (next.date && isEventDateInPast(next.date, next.precision, now)) return 'in_past';
  if (confirmedVendorCount <= 0 || !eventDateChangeIsGoverned(prior, next)) return null;
  const dateChanged = next.date !== prior.date;
  if (!dateChanged) return 'widens';
  if (!cleared) return 'locked';
  return PRECISION_ORDER[next.precision] < PRECISION_ORDER[eventDatePrecisionOf(prior.precision) ?? 'year'] ? 'widens' : null;
}

/**
 * Vendor statuses that count as a confirmed commitment for the
 * date-edit + ceremony-type-edit gates on event home (iteration 0021
 * § 10 / § 11 / § 13 + Task #37).
 *
 * Mirrors the spec language ("≥1 confirmed vendor") against the actual
 * `vendor_status` enum from 20260513100000_iteration_0006_vendors.sql.
 * `considering` and `shortlisted` are exploratory — a host can still
 * change the date / wedding type freely. `contracted` onwards means an
 * actual booking commitment that would be disrupted by a unilateral
 * change, so the edit flips to support-mediated negotiation per § 10.1.
 */
export const CONFIRMED_VENDOR_STATUSES = BOOKED_EVENT_VENDOR_STATUSES; // C2: the one set, `lib/booked-status.ts`

export type ConfirmedVendorStatus = (typeof CONFIRMED_VENDOR_STATUSES)[number];

/**
 * Count of vendors on this event whose status is at-or-past 'contracted'.
 * Returns 0 on error so the chrome never crashes the event page; the
 * downstream UI will simply render the unlocked state, which is the
 * conservative default (worst case: host edits → server action's own
 * idempotent guard catches the conflict).
 */
export async function getConfirmedVendorCount(
  supabase: SupabaseClient,
  eventId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from('event_vendors')
    .select('vendor_id', { count: 'exact', head: true })
    .eq('event_id', eventId)
    .in('status', CONFIRMED_VENDOR_STATUSES as unknown as string[]);
  if (error) console.error('[supabase-error] lib/events.ts · from:event_vendors.select', error);
  if (error) return 0;
  return count ?? 0;
}

// ----------------------------------------------------------------------------
// Reception anchor — "ground 0" for vendor distance (CLAUDE.md 2026-06-02
// directive 3 · owner: "reception will be ground 0 for the distance of other
// vendors"). The reception venue (event_vendors.category='venue') is the
// origin every other vendor's distance is measured from;
// events.venue_latitude/venue_longitude hold it (the anchor schema + the
// initial first-saved-wins population were locked 2026-05-20).
//
// These helpers re-anchor it to the reception the couple actually commits to
// — a LOCKED reception over a 'considering' one, stable first-saved among
// considering — and resolve coords from EITHER a marketplace pick
// (vendor_profiles.hq_*) OR an admin-seeded venue (venue_directory.hq_*),
// which the original inline first-saved path in saveVendorToPicks missed.
// ----------------------------------------------------------------------------

export type ReceptionAnchor = {
  lat: number;
  lng: number;
  /** locked = reception is contracted+; considering = a provisional pick. */
  source: 'locked' | 'considering';
} | null;

/** event_vendors.category value for the reception venue. */
const RECEPTION_CATEGORY = 'venue';

/**
 * Resolve the reception venue the couple is anchoring distance on, reading
 * coords across RLS (needs an admin/service client, like the wizard-rec +
 * category-search reads). Priority: a LOCKED reception (most-recently locked)
 * → else the oldest 'considering' reception (stable first-saved-wins so the
 * anchor doesn't thrash while the couple is still exploring). Skips picks
 * whose coords can't be resolved. Returns null when no reception pick has
 * coords, and never throws (returns null on any read error).
 */
export async function resolveReceptionAnchor(
  admin: SupabaseClient,
  eventId: string,
): Promise<ReceptionAnchor> {
  try {
    const { data: picks, error } = await admin
      .from('event_vendors')
      .select(
        'status, marketplace_vendor_id, source_venue_directory_id, created_at, updated_at',
      )
      .eq('event_id', eventId)
      .eq('category', RECEPTION_CATEGORY)
      .is('archived_at', null);
    if (error) console.error('[supabase-error] lib/events.ts · from:event_vendors.select', error);
    if (error || !picks || picks.length === 0) return null;

    type Pick = {
      status: string | null;
      marketplace_vendor_id: string | null;
      source_venue_directory_id: string | null;
      created_at: string | null;
      updated_at: string | null;
    };
    const rows = picks as Pick[];

    // Ordered candidates: locked first (most-recent lock), then considering
    // (oldest first — stable anchor while the couple is still exploring).
    const locked = rows
      .filter((r) => isBookedStatus(r.status))
      .sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''));
    const considering = rows
      .filter((r) => !(isBookedStatus(r.status)))
      .sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''));
    const ordered: Array<{ pick: Pick; source: 'locked' | 'considering' }> = [
      ...locked.map((pick) => ({ pick, source: 'locked' as const })),
      ...considering.map((pick) => ({ pick, source: 'considering' as const })),
    ];

    // Batch-resolve coords for both id sets (one read each).
    const marketIds = [
      ...new Set(rows.map((r) => r.marketplace_vendor_id).filter((v): v is string => !!v)),
    ];
    const dirIds = [
      ...new Set(rows.map((r) => r.source_venue_directory_id).filter((v): v is string => !!v)),
    ];

    const marketCoords = new Map<string, { lat: number; lng: number }>();
    if (marketIds.length > 0) {
      const { data } = await admin
        .from('vendor_profiles')
        .select('vendor_profile_id, hq_latitude, hq_longitude')
        .in('vendor_profile_id', marketIds);
      for (const v of data ?? []) {
        const row = v as {
          vendor_profile_id: string;
          hq_latitude: number | null;
          hq_longitude: number | null;
        };
        if (row.hq_latitude != null && row.hq_longitude != null) {
          marketCoords.set(row.vendor_profile_id, { lat: row.hq_latitude, lng: row.hq_longitude });
        }
      }
    }
    const dirCoords = new Map<string, { lat: number; lng: number }>();
    if (dirIds.length > 0) {
      const { data } = await admin
        .from('venue_directory')
        .select('venue_directory_id, hq_latitude, hq_longitude')
        .in('venue_directory_id', dirIds);
      for (const v of data ?? []) {
        const row = v as {
          venue_directory_id: string;
          hq_latitude: number | null;
          hq_longitude: number | null;
        };
        if (row.hq_latitude != null && row.hq_longitude != null) {
          dirCoords.set(row.venue_directory_id, { lat: row.hq_latitude, lng: row.hq_longitude });
        }
      }
    }

    for (const { pick, source } of ordered) {
      const c =
        (pick.marketplace_vendor_id
          ? marketCoords.get(pick.marketplace_vendor_id)
          : undefined) ??
        (pick.source_venue_directory_id
          ? dirCoords.get(pick.source_venue_directory_id)
          : undefined);
      if (c) return { lat: c.lat, lng: c.lng, source };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Re-anchor + persist events.venue_latitude/longitude from the current
 * reception picks. Call after a reception venue is locked or a reception pick
 * is removed so "ground 0" follows the couple's actual chosen reception (not
 * just the first they saved). When no reception pick has resolvable coords,
 * leaves the existing anchor untouched (preserves an onboarding/admin fallback
 * rather than blanking distance chips). Best-effort: never throws — a failed
 * re-anchor must not fail the lock/delete it follows. Returns the resolved
 * anchor (or null when nothing changed).
 */
export async function recomputeReceptionAnchor(
  admin: SupabaseClient,
  eventId: string,
): Promise<ReceptionAnchor> {
  const anchor = await resolveReceptionAnchor(admin, eventId);
  if (!anchor) return null;
  try {
    await admin
      .from('events')
      .update({ venue_latitude: anchor.lat, venue_longitude: anchor.lng })
      .eq('event_id', eventId);
  } catch {
    /* best-effort — a failed re-anchor must not fail the caller. */
  }
  return anchor;
}

// ----------------------------------------------------------------------------
// resolvePrimaryHostEvent (2026-05-22 — Task #46)
// ----------------------------------------------------------------------------
// Returns the user's primary event_id across BOTH host membership models:
//
//   (a) event_members.member_type='couple'  → legacy V1 creator path
//   (b) event_moderators (active, primary-host role_subtype) → iteration
//       0048 multi-host invite path (PR #183, 2026-05-20)
//
// Background: the original 0021 model treated "couple" as the only host
// concept. Iteration 0048 (CLAUDE.md 2026-05-19 row 425 + 2026-05-20 row
// 448) introduced event_moderators with 13 role_subtypes and the host-
// invite flow at /host/accept/[token] writes ONLY to event_moderators,
// NOT event_members. Server actions that gate on event_members alone
// (saveVendorToPicks · others) return
// 'no_primary_event' for invited hosts even though they're legitimate
// hosts on a real event.
//
// Returns null when the user has no active membership in either table.
// Throws on real DB errors so the action layer can surface a specific
// message instead of a misleading 'no_primary_event'.
// ----------------------------------------------------------------------------

// Role subtypes that grant "primary host" status — equivalent to the
// legacy member_type='couple' for plan-ownership purposes. Excludes
// viewer / family_helper / ninong / ninang / maid_of_honor / man_of_honor / best_man /
// best_woman —
// those roles can co-plan but aren't the canonical event-owner host.
// Per iteration 0048 spec § Permission templates, only these subtypes
// default to full edit+checkout permissions.
const PRIMARY_HOST_ROLE_SUBTYPES = [
  'bride',
  'groom',
  'partner1',
  'partner2',
  'parent_of_bride',
  'parent_of_groom',
  'wedding_planner_external',
] as const;

export type PrimaryHostResolution = {
  event_id: string;
  source: 'event_members' | 'event_moderators';
};

/**
 * Resolves the host's primary event across both membership models.
 * Pass the admin client when called from a server action — RLS on
 * event_moderators is restrictive in V1.2 Phase A and would otherwise
 * hide moderator-only rows from the very query trying to surface them.
 */
/**
 * Does this user HOST this specific event?
 *
 * ── WHY THIS EXISTS (measured 2026-09-08) ──────────────────────────────────
 * `saveVendorToPicks` ignored the event it was called from and wrote to
 * whatever `resolvePrimaryHostEvent` returned. On the bench — which is scoped
 * to ONE event by its own URL — that means inquiring about a supplier from
 * event A's bench could write the pick into event B, silently and correctly as
 * far as any test was concerned.
 *
 * It surfaced on a real account holding TWO events flagged `is_primary = true`
 * (nothing enforces one): a wedding and a "Movie Night". The resolver sorts
 * primaries first and takes `sorted[0]` — a stable sort over an unordered
 * query — so which one won was effectively arbitrary per request. The same
 * coin toss pointed /explore at a `date` marketplace and told the owner
 * "Date vendors are being recruited" while a verified wedding band sat in it.
 *
 * 🔑 A CALLER THAT KNOWS ITS EVENT MUST NOT RE-DERIVE ONE. Passing the id is
 * the fix; this function is what makes passing it SAFE, because an id from a
 * form is a claim until it is checked.
 *
 * Mirrors `resolvePrimaryHostEvent`'s two membership models deliberately —
 * legacy `event_members.member_type = 'couple'` and the iteration-0048
 * `event_moderators` host roles — so the two cannot disagree about who hosts
 * an event. Archived events are not hosted by anyone for this purpose.
 */
export async function userHostsEvent(
  client: SupabaseClient,
  userId: string,
  eventId: string,
): Promise<boolean> {
  if (!userId || !eventId) return false;

  const { data: memberRows, error: memErr } = await client
    .from('event_members')
    .select('event_id, events:event_id(archived)')
    .eq('user_id', userId)
    .eq('member_type', 'couple')
    .eq('event_id', eventId);
  if (memErr) throw new Error(`event_members lookup failed: ${memErr.message}`);
  for (const row of memberRows ?? []) {
    const ev = (Array.isArray(row.events) ? row.events[0] : row.events) as
      | { archived: boolean }
      | null;
    if (ev && !ev.archived) return true;
  }

  const { data: modRows, error: modErr } = await client
    .from('event_moderators')
    .select('event_id, events:event_id(archived)')
    .eq('user_id', userId)
    .eq('event_id', eventId)
    .is('removed_at', null)
    .not('accepted_at', 'is', null)
    .in('role_subtype', PRIMARY_HOST_ROLE_SUBTYPES as unknown as string[]);
  if (modErr) throw new Error(`event_moderators lookup failed: ${modErr.message}`);
  for (const row of modRows ?? []) {
    const ev = (Array.isArray(row.events) ? row.events[0] : row.events) as
      | { archived: boolean }
      | null;
    if (ev && !ev.archived) return true;
  }

  return false;
}

export async function resolvePrimaryHostEvent(
  client: SupabaseClient,
  userId: string,
): Promise<PrimaryHostResolution | null> {
  // (a) Legacy couple membership.
  const { data: memberRows, error: memErr } = await client
    .from('event_members')
    .select('event_id, events:event_id(event_id, is_primary, archived)')
    .eq('user_id', userId)
    .eq('member_type', 'couple');
  if (memErr) {
    throw new Error(`event_members lookup failed: ${memErr.message}`);
  }

  // (b) event_moderators (iteration 0048 multi-host invite path).
  const { data: modRows, error: modErr } = await client
    .from('event_moderators')
    .select(
      'event_id, role_subtype, events:event_id(event_id, is_primary, archived)',
    )
    .eq('user_id', userId)
    .is('removed_at', null)
    .not('accepted_at', 'is', null)
    .in('role_subtype', PRIMARY_HOST_ROLE_SUBTYPES as unknown as string[]);
  if (modErr) {
    throw new Error(`event_moderators lookup failed: ${modErr.message}`);
  }

  type EventStub = { event_id: string; is_primary: boolean; archived: boolean };
  type Candidate = { event: EventStub; source: PrimaryHostResolution['source'] };
  const candidates: Candidate[] = [];

  for (const row of memberRows ?? []) {
    const ev = (Array.isArray(row.events) ? row.events[0] : row.events) as
      | EventStub
      | null;
    if (ev && !ev.archived) {
      candidates.push({ event: ev, source: 'event_members' });
    }
  }

  for (const row of modRows ?? []) {
    const ev = (Array.isArray(row.events) ? row.events[0] : row.events) as
      | EventStub
      | null;
    if (ev && !ev.archived) {
      candidates.push({ event: ev, source: 'event_moderators' });
    }
  }

  if (candidates.length === 0) return null;

  // De-dupe by event_id (a couple-creator who later got invited as
  // moderator would appear in both lists). Prefer the event_members
  // entry as the canonical source.
  const byEventId = new Map<string, Candidate>();
  for (const c of candidates) {
    const existing = byEventId.get(c.event.event_id);
    if (!existing) {
      byEventId.set(c.event.event_id, c);
    } else if (
      existing.source === 'event_moderators' &&
      c.source === 'event_members'
    ) {
      byEventId.set(c.event.event_id, c);
    }
  }

  const sorted = [...byEventId.values()].sort((a, b) =>
    a.event.is_primary === b.event.is_primary ? 0 : a.event.is_primary ? -1 : 1,
  );

  const winner = sorted[0];
  if (!winner) return null;
  return { event_id: winner.event.event_id, source: winner.source };
}
