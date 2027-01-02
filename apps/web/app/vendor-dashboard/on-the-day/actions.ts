'use server';

import type { SupabaseClient } from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';
import { shopRefusal, someRefused } from '@/lib/shop-refusal';
import { BOOKING_NOT_READ, readBookedFor, resolveSongDeskAccess } from '@/lib/song-desk-gate';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { NOT_BOOKED_HERE, notBookedWords } from '@/lib/crew-days.server';
import { dayReach, dayChangeRefusal, readDayReach, ROLE_NOT_READ_NOTHING_SAVED } from '@/lib/vendor-role';
import { DAY_IS_NOT_YOURS, TOOLS_ARE_CHOSEN_BY } from '@/lib/vendor-duties';
import { fetchVendorRoomEvents } from '@/lib/vendor-room-access';
import { saveDayOfOverride } from '@/lib/vendor-dayof-config';
import { resolveModules } from '@/lib/vendor-dayof-modules';
import { readHubToolSuggestions } from '@/lib/hub-tool-suggestions.server';
import { isDataPrivacyControlActive } from '@/lib/data-privacy-controls';
import { limitedHelperRefusal } from '@/lib/host-gate';
import { PLAYLIST_SLOT_TYPES } from '@/lib/playlist';
import { nextSetPosition } from '@/lib/vendor-sets';
import {
  buildVendorStatusDraft,
  normalizeRequestBody,
  type DayRequestRow,
  type DayRequestStatus,
} from '@/lib/day-requests';
import { shopCoordinatesEvent } from '@/lib/coordinator-trade';
import { callerEventFeeBlocksAction } from '@/lib/caller-event-fee-gate.server';
import { eventFeeBlocksAction } from '@/lib/vendor-event-fee-access.server';
import { ENTRY_QTY_MAX, ENTRY_ROWS_MAX, nextPosition, parseHubToolEntryOp, swapWithNeighbour } from '@/lib/hub-tool-entries';

/** The eleven canonical moments — a set's anchor must be one of them. */
const VALID_PLAYLIST_SLOTS = new Set<string>(PLAYLIST_SLOT_TYPES);

/**
 * The taxonomy tiles this vendor is actually BOOKED under on this event, or
 * null when the brief can't say — in which case callers fall back to the
 * vendor's full `services[]`, the same best-effort the live console uses.
 */
/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║  THE SONG DESK GATE — one definition, because it is now the paywall.      ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 *
 * Owner-locked 2026-07-30: guest song requests are ALWAYS ON, and **seeing the
 * requests** is the paid part. That moved the sale off the open/close switch and
 * onto the inbox, so migration 20271020224218 removed the booked-vendor leg from
 * `event_song_requests_read` / `_decide` — booked is not paid, and RLS is
 * row-level so it can never ask the paid question.
 *
 * Everything an act does with its song desk therefore comes through here:
 * signed in → owns the profile → booked on this event → HOLDS `song_desk` →
 * service_role. Three callers share this one gate rather than keeping three
 * copies of the check, because three copies of a paywall is three chances for
 * one of them to drift open.
 *
 * WHY THE ENTITLEMENT STAYS IN TYPESCRIPT (settled by PR #3876, restated because
 * it is the reason this function exists at all):
 * `resolveVendorSpecializationAccessForVendor` folds in the admin free-window
 * promotion and the mid-event lapse. A SQL copy of those rules would drift from
 * the copy every render path already uses, and a drifting paywall fails open.
 *
 * ⚠ THE FRAME IS NOT AUTHORISATION. `resolveVendorSpecializationAccess` is
 * imported by the render path (`vendor-dayof-frame.ts` · `specialization-slot.tsx`
 * · `live/[eventId]/page.tsx`); a mounted component proves nothing about a query.
 * That gap WAS the PR #3876 defect. Do not add a fourth caller that re-implements
 * this — call it.
 *
 * ⚠ OWNER PATH ONLY, deliberately, and unchanged from PR #3876: a day-of
 * *grantee* (crew) cannot pause requests or decide them. Widening that is a
 * product call, not a side effect of a security fix.
 */
type SongDeskGate =
  | {
      ok: true;
      supabase: Awaited<ReturnType<typeof createClient>>;
      profile: { vendor_profile_id: string; services: string[] };
      /** The tiles this vendor is booked under — reused by callers that seed a
       *  `vendor_dayof_configs` row, so the brief is fetched once. */
      eventTiles: string[] | null;
    }
  | { ok: false; error: string };

async function requireSongDeskAct(eventId: string, changes = false): Promise<SongDeskGate> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Not signed in.' };

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return { ok: false, error: 'No supplier profile.' };
  // The desk's writes run with the server's rights, so who may work this day is asked first.
  if (changes && !(await dayReach(supabase, user.id, profile.vendor_profile_id, eventId))) return { ok: false, error: DAY_IS_NOT_YOURS };

  const bookings = await fetchVendorRoomEvents(supabase, profile.vendor_profile_id);
  if (!bookings.some((b) => b.eventId === eventId)) return { ok: false, error: await notBookedWords(supabase, profile.vendor_profile_id, eventId) };

  // The DECISION lives in lib/song-desk-gate.ts with the identity as an
  // argument. Everything above this line is the part that can only happen in a
  // request — resolving WHO is asking. Everything below it is a rule, and a
  // rule that only a logged-in browser can evaluate is a rule nothing can
  // check: that is why the song desk was unreachable through 8 PRs of green
  // part-level tests. The interconnection probe now calls the same function.
  const access = await resolveSongDeskAccess(
    supabase,
    profile.vendor_profile_id,
    profile.services,
    eventId,
    bookings.map((b) => b.eventId),
  );
  if (!access.ok) return { ok: false, error: access.error };
  // The booking fee unlocks the event (owner, 2026-09-20): booked and holding `song_desk` is not enough while the
  // shop's fee for THIS event is unsettled. A refused or missing fee read returns null (fail open).
  const feeBlocked = await eventFeeBlocksAction(profile.vendor_profile_id, eventId);
  if (feeBlocked) return { ok: false, error: feeBlocked };

  return { ok: true, supabase, profile, eventTiles: access.eventTiles };
}

/** One guest request, as the act's inbox reads it. */
export type ActSongRequest = {
  requestId: string;
  title: string;
  /** May be '' — a guest can type a title with no artist. */
  artist: string;
  /** 'guest' = an RSVP'd wedding guest · 'open' = a scanned walk-in. */
  origin: 'guest' | 'open';
  /** The name they gave, or '' when they gave none. */
  requesterName: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
};

/**
 * The act's request inbox — the surface the owner made the paid part.
 *
 * Reads as service_role because {@link requireSongDeskAct} has already answered
 * every question RLS used to answer, plus the one it could not (did you pay).
 * Ordered pending-first then newest-first: on a venue floor the undecided rows
 * are the only ones anyone can act on, which is the same opinion `buildSongDesk`
 * applies to gaps.
 *
 * Never throws: a denied gate or a refused read answers no rows AND `said`, the
 * sentence the inbox shows in place of "Nothing asked yet" — a list we could not
 * read is not an empty room, and guests may be standing there waiting.
 */
export async function fetchActSongRequests(eventId: string): Promise<{ rows: ActSongRequest[]; said: string | null }> {
  const gate = await requireSongDeskAct(eventId);
  if (!gate.ok) return { rows: [], said: gate.error };

  const { data, error } = await createAdminClient()
    .from('event_song_requests')
    .select('request_id, origin, requester_name, status, created_at, songs(title, artist)')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false });
  if (error) console.error('[supabase-error] app/vendor-dashboard/on-the-day/actions.ts · from:event_song_requests.select', error);
  if (error || !data) return { rows: [], said: 'We couldn’t load the room’s requests just now. Refresh to see them.' };

  const rows = (data as unknown[]).flatMap((row) => {
    const r = row as {
      request_id: string;
      origin: string;
      requester_name: string | null;
      status: string;
      created_at: string;
      songs: unknown;
    };
    const song = (Array.isArray(r.songs) ? r.songs[0] : r.songs) as
      | { title?: string; artist?: string }
      | undefined;
    const title = song?.title?.trim();
    if (!title) return []; // a request with no resolvable song is not a row anyone can act on
    return [
      {
        requestId: r.request_id,
        title,
        artist: song?.artist?.trim() ?? '',
        origin: r.origin === 'open' ? ('open' as const) : ('guest' as const),
        requesterName: r.requester_name?.trim() ?? '',
        status:
          r.status === 'accepted'
            ? ('accepted' as const)
            : r.status === 'declined'
              ? ('declined' as const)
              : ('pending' as const),
        createdAt: r.created_at,
      },
    ];
  });

  // Pending first, then newest — a stable two-key sort so the list does not
  // reshuffle under the act's thumb between renders.
  const rank = (s: ActSongRequest['status']) => (s === 'pending' ? 0 : 1);
  rows.sort((a, b) => rank(a.status) - rank(b.status) || b.createdAt.localeCompare(a.createdAt));
  return { rows, said: null };
}

/**
 * Accept or decline one request.
 *
 * ACCEPT IS THE SETLIST (owner, 2026-07-27) and accepting does NOT file the song
 * into a set (owner, 2026-07-30) — a request lands mid-song, and making a
 * musician answer "which set?" in that moment is a decision they do not need. So
 * this writes a status and nothing else: no ordering table, no `played` state.
 *
 * 🔒 WHO DECIDED IS SET BY THE SERVER (2026-10-04, migration 20271263384666).
 * This takes NO vendor profile and NO timestamp from the browser: the profile is
 * the one {@link requireSongDeskAct} resolved from the caller's own session, and
 * `decided_at` is the database clock. The write goes through
 * `decide_song_request` — the ONLY writer of the decision columns, service_role
 * only — which re-asserts `event_id` beside the primary key, refuses a shop with
 * no booking on the event, and raises on zero rows rather than reporting
 * success. `authenticated` holds no UPDATE on the table any more: any event
 * member (guests included) could previously PATCH these columns directly.
 */
export async function decideActSongRequest(
  eventId: string,
  requestId: string,
  decision: 'accepted' | 'declined',
): Promise<{ ok: boolean; error?: string }> {
  const gate = await requireSongDeskAct(eventId, true);
  if (!gate.ok) return { ok: false, error: gate.error };

  const { error } = await createAdminClient().rpc('decide_song_request', {
    p_event_id: eventId,
    p_request_id: requestId,
    p_decision: decision,
    p_vendor_profile_id: gate.profile.vendor_profile_id,
  });
  if (error) {
    logQueryError('decideActSongRequest (decide_song_request)', error, { event_id: eventId, request_id: requestId });
    return { ok: false, error: 'That didn’t save. Try again.' };
  }

  revalidatePath(`/vendor-dashboard/on-the-day/live/${eventId}`);
  return { ok: true };
}

/**
 * Persist the vendor's day-of module override for one booking.
 *
 * The client sends the full set of module ids it wants ON for `eventId`. We:
 *   1. Authenticate the vendor and confirm they are actually BOOKED on the event
 *      (defence-in-depth on top of the RLS insert gate).
 *   2. Intersect the requested set with the modules AVAILABLE to the vendor's
 *      family for THIS event's booked tiles — an override can never enable a
 *      module the vendor's category doesn't offer.
 *   3. Upsert the sparse `vendor_dayof_configs` row.
 */
export async function saveDayOfModules(
  eventId: string,
  requested: string[],
): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Not signed in.' };

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return { ok: false, error: 'No supplier profile.' };

  const bookings = await fetchVendorRoomEvents(supabase, profile.vendor_profile_id);
  const booking = bookings.find((b) => b.eventId === eventId);
  if (!booking) return { ok: false, error: await notBookedWords(supabase, profile.vendor_profile_id, eventId) };
  const reach = await readDayReach(supabase, user.id, profile.vendor_profile_id, eventId);
  if (reach === 'unread') return { ok: false, error: ROLE_NOT_READ_NOTHING_SAVED };
  if (reach !== 'change') return { ok: false, error: TOOLS_ARE_CHOSEN_BY };
  // The booking fee unlocks the event (owner, 2026-09-20). No-op while the flag
  // is off; a refused or missing fee read always returns null (fail open).
  const feeBlocked = await eventFeeBlocksAction(profile.vendor_profile_id, eventId);
  if (feeBlocked) return { ok: false, error: feeBlocked };

  const booked = await readBookedFor(supabase, eventId);
  if (booked === 'unread') return { ok: false, error: BOOKING_NOT_READ };
  const eventTiles = booked.tiles.length > 0 ? [...booked.tiles] : null;

  // Only persist ids that are genuinely available to this vendor for this event.
  const available = new Set(
    resolveModules(profile.services, eventTiles, null).map((m) => m.id),
  );
  const sanitized = requested.filter((id) => available.has(id as never));

  const res = await saveDayOfOverride(
    supabase,
    profile.vendor_profile_id,
    eventId,
    sanitized,
  );
  if (!res.ok) return { ok: false, error: shopRefusal('saveDayOfModules', { message: res.error ?? 'unknown' }) };

  revalidatePath('/vendor-dashboard/on-the-day');
  return { ok: true };
}

/**
 * PAUSE or resume the act's guest song requests for one booking.
 *
 * ⚠ THE MEANING OF THIS FUNCTION INVERTED ON 2026-07-30. It used to OPEN a window
 * that defaulted closed; requests are now ALWAYS ON (owner-locked, migration
 * 20271020224218) and `song_requests_open` means **not paused**. `open: false` is
 * therefore a pause the act applies on the night — a flood during dinner, a set
 * they want undisturbed — not a feature they forgot to switch on. The parameter
 * keeps its name because the column does; the UI copy says "Pause requests".
 *
 * ⚠ A PAUSE PAUSES THE ROOM, not just this act's view. The request pool is
 * per-EVENT (one inbox, `UNIQUE (event_id, song_id)`), so with two acts booked a
 * paused quartet also silences the band. That is the safe direction — over-pausing
 * disappoints a guest, under-pausing floods a band that asked for silence — and
 * splitting it per-act means splitting the inbox first. See the migration header.
 *
 * THE ONLY WRITE PATH to `vendor_dayof_configs.song_requests_open`. Migration
 * 20271020159662 withdrew that column's INSERT/UPDATE privilege from
 * `authenticated`, because RLS is row-level and could only ask "is this your
 * row" — never "did you pay for the song desk". A free-tier band could PATCH
 * the column straight through PostgREST. That gate still stands and still
 * matters: always-on retired the window as a *setup step*, but the pause is a
 * paid control.
 *
 * Entitlement + booking + identity all come from {@link requireSongDeskAct};
 * because service_role bypasses RLS entirely, that gate is the only thing
 * standing between a caller and this write.
 */
export async function setSongRequestsOpen(
  eventId: string,
  open: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const gate = await requireSongDeskAct(eventId, true);
  if (!gate.ok) return { ok: false, error: gate.error };
  const { profile, eventTiles } = gate;

  const admin = createAdminClient();
  const now = new Date().toISOString();

  const { data: updated, error: updateError } = await admin
    .from('vendor_dayof_configs')
    .update({ song_requests_open: open, updated_at: now })
    .eq('vendor_profile_id', profile.vendor_profile_id)
    .eq('event_id', eventId)
    .select('config_id');
  if (updateError) return { ok: false, error: shopRefusal('setSongRequestsOpen', updateError) };
  if (updated && updated.length > 0) {
    revalidatePath(`/vendor-dashboard/on-the-day/live/${eventId}`);
    return { ok: true };
  }

  // No override row yet. It must be seeded with the vendor's CURRENT defaults,
  // never with the column default of `[]`: `enabled_modules` is a present-row
  // override that `resolveModules` treats as authoritative, so an empty array
  // means "every module off". Inserting the bare flag would silently switch off
  // this vendor's entire generic day-of kit as a side effect of opening the
  // requests window.
  // 🧰 With the booking's suggested hub tools, so pausing requests never switches a suggested tool off.
  const defaults = resolveModules(profile.services, eventTiles, null, await readHubToolSuggestions(admin, eventTiles))
    .filter((m) => m.enabled)
    .map((m) => m.id);

  const { error: insertError } = await admin.from('vendor_dayof_configs').insert({
    vendor_profile_id: profile.vendor_profile_id,
    event_id: eventId,
    enabled_modules: defaults,
    song_requests_open: open,
    updated_at: now,
  });
  if (insertError) return { ok: false, error: shopRefusal('setSongRequestsOpen', insertError) };

  revalidatePath(`/vendor-dashboard/on-the-day/live/${eventId}`);
  return { ok: true };
}

// ═══════════════════════════════════════════════════════════════════════════
// The day-of REQUESTS STREAM (build plan §10 #2 + #6)
//
// One stream, four lanes, one inbox — table `public.event_day_requests`
// (migration 20271013100000). Every action below is gated on the
// `coordinator_requests_inbox` activation control: while it is inactive these
// return `{ ok: false, gated: true }` and the console keeps the shipped
// device-local issues log. Fail-closed — a missing control row reads inactive.
//
// RLS is the boundary, not these functions. The booking re-checks here exist to
// return a friendly error instead of an opaque policy violation, exactly as
// saveDayOfModules does above.
// ═══════════════════════════════════════════════════════════════════════════

export type DayRequestActionResult = {
  ok: boolean;
  /** True when the activation control is off — the caller should render the
   *  device-local fallback rather than an error. */
  gated?: boolean;
  error?: string;
};

/** Resolve the caller to a booked vendor on this event, or explain why not. */
async function requireBookedVendor(eventId: string, changes = false) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not signed in.' as const };

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return { error: 'No supplier profile.' as const };

  const bookings = await fetchVendorRoomEvents(supabase, profile.vendor_profile_id);
  if (!bookings.some((b) => b.eventId === eventId)) {
    return { error: await notBookedWords(supabase, profile.vendor_profile_id, eventId) };
  }
  const onlyLooks = changes ? await dayChangeRefusal(supabase, user.id, profile.vendor_profile_id, eventId) : null;
  if (onlyLooks) return { error: onlyLooks };
  const feeBlocked = await eventFeeBlocksAction(profile.vendor_profile_id, eventId);
  if (feeBlocked) return { error: feeBlocked as string };

  return { supabase, user, profile };
}

/**
 * Which side of the inbox this shop sits on, on THIS event: the coordinator runs it, everybody else reports into it.
 * What the hosts booked says so (`shopCoordinatesEvent`), never the shop's own list. `null` = not read.
 */
async function inboxSideOf(vendorProfileId: string, eventId: string): Promise<'coordinator' | 'vendor' | null> {
  const coordinates = await shopCoordinatesEvent(createAdminClient(), { eventId, vendorProfileId });
  return coordinates === null ? null : coordinates ? 'coordinator' : 'vendor';
}

const SIDE_NOT_READ = 'We couldn’t check this booking just now, so nothing was sent. Try again in a moment.';

export type DayRequestsView = {
  /** Whether the activation control is ON. `false` ⇒ the caller renders the
   *  shipped device-local issues log and never shows the inbox. */
  active: boolean;
  /** Which side of the inbox this vendor is on, or null when not booked. */
  side: 'coordinator' | 'vendor' | null;
  rows: DayRequestRow[];
  /**
   * DAY-6 · THE THIRD STATE, AND IT IS NOT DECORATION.
   *
   * A refused or failed read used to resolve here as `rows: []` — byte-identical
   * to "nothing has been raised today". That was survivable while the only
   * consumer was `IssuesLog`, which falls back to the device-local log when
   * anything at all goes wrong. It stops being survivable the moment this read
   * feeds a panel on the LIVE console, where an empty list is read by a
   * coordinator, mid-wedding, as "no open issues" — and acted on.
   *
   * `active` already separates gated from empty, for exactly this reason. This
   * separates UNREADABLE from empty, which is the same distinction one layer
   * down. Additive: a consumer that ignores it behaves exactly as before.
   */
  unreadable: boolean;
};

/**
 * Everything the inbox needs, in one round-trip: is it switched on, which side
 * is the caller on, and the rows they may see.
 *
 * `active` is what makes gated distinguishable from empty — an inbox with no
 * rows and a dark control must render very different UI, so returning a bare
 * array would lose the distinction.
 *
 * The row read is deliberately unfiltered by lane: RLS already decides what
 * this caller may see — the coordinator gets the whole event, any other
 * supplier gets only the rows they authored. Re-narrowing here would be a
 * second, drift-prone copy of the boundary.
 */
export async function getDayRequestsView(eventId: string): Promise<DayRequestsView> {
  if (!(await isDataPrivacyControlActive('coordinator_requests_inbox'))) {
    return { active: false, side: null, rows: [], unreadable: false };
  }

  const ctx = await requireBookedVendor(eventId);
  if ('error' in ctx) return { active: true, side: null, rows: [], unreadable: false };

  const sideP = inboxSideOf(ctx.profile.vendor_profile_id, eventId);
  const { data, error } = await ctx.supabase
    .from('event_day_requests')
    .select(
      // 💬 The guest lane (8 Dec 2026): its author and the name they sent it under — the one value the writer also put
      // in the bell notice (`author_guest_name`, written by guest_send_day_message), so the bell and the inbox agree.
      'request_id, origin, kind, status, body, preset_key, author_user_id, author_vendor_profile_id, author_guest_id, author_guest_name, created_at',
    )
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) {
    logQueryError(
      'getDayRequestsView.rows',
      error,
      { event_id: eventId },
      'graceful_degrade',
    );
  }
  const side = await sideP;
  return {
    active: true,
    // Not read: the narrower side, and the list says it could not be loaded.
    side: side ?? 'vendor',
    rows: error || !data ? [] : (data as DayRequestRow[]),
    // Not `!data` alone: PostgREST returns null data WITH an error, and an
    // absent-but-errorless result is a genuinely empty table.
    unreadable: Boolean(error) || side === null,
  };
}

/**
 * §10 #2 — the one-tap vendor status preset.
 *
 * The KIND comes from the server-side catalogue keyed by `presetKey`, never
 * from the client: "Running late" always files as an issue while "On site"
 * always files as a status ping. 📣 Since "Post an update" (cut 6, 2026-11-14)
 * the supplier may add their own note, which becomes the body — the same
 * author-entered text `submitDayRequest` has always taken on this lane, now on
 * the one row with its status instead of a second loose row.
 */
export async function submitVendorStatusPreset(
  eventId: string,
  presetKey: string,
  note?: string | null,
): Promise<DayRequestActionResult> {
  if (!(await isDataPrivacyControlActive('coordinator_requests_inbox'))) {
    return { ok: false, gated: true };
  }

  const draft = buildVendorStatusDraft(presetKey, typeof note === 'string' ? note : null);
  if (!draft) return { ok: false, error: 'Unknown status.' };

  const ctx = await requireBookedVendor(eventId, true);
  if ('error' in ctx) return { ok: false, error: ctx.error };

  const { error } = await ctx.supabase.from('event_day_requests').insert({
    event_id: eventId,
    origin: draft.origin,
    kind: draft.kind,
    body: draft.body,
    preset_key: draft.preset_key,
    author_user_id: ctx.user.id,
    author_vendor_profile_id: ctx.profile.vendor_profile_id,
  });
  if (error) return { ok: false, error: shopRefusal('submitVendorStatusPreset', error) };

  revalidatePath(`/vendor-dashboard/on-the-day/live/${eventId}`);
  revalidatePath('/vendor-dashboard/on-the-day');
  // 📣 The couple reads it on their day (Home's day-of grid, "From your suppliers").
  revalidatePath(`/dashboard/${eventId}`);
  return { ok: true };
}

/**
 * File a free-text note. The lane follows the caller's side — a supplier files
 * on the vendor lane, the booked coordinator on the coordinator lane — matching
 * the two RLS INSERT policies. The client never chooses its own origin.
 */
export async function submitDayRequest(
  eventId: string,
  rawBody: string,
): Promise<DayRequestActionResult> {
  if (!(await isDataPrivacyControlActive('coordinator_requests_inbox'))) {
    return { ok: false, gated: true };
  }

  const body = normalizeRequestBody(rawBody);
  if (!body) return { ok: false, error: 'Write something first.' };

  const ctx = await requireBookedVendor(eventId, true);
  if ('error' in ctx) return { ok: false, error: ctx.error };

  const side = await inboxSideOf(ctx.profile.vendor_profile_id, eventId);
  if (side === null) return { ok: false, error: SIDE_NOT_READ };
  const isCoordinator = side === 'coordinator';
  const { error } = await ctx.supabase.from('event_day_requests').insert({
    event_id: eventId,
    origin: isCoordinator ? 'coordinator' : 'vendor',
    kind: 'issue',
    body,
    // The CHECK constraint pairs a vendor-lane row with its vendor and forbids
    // one anywhere else, so the coordinator lane must send NULL.
    author_vendor_profile_id: isCoordinator ? null : ctx.profile.vendor_profile_id,
    author_user_id: ctx.user.id,
  });
  if (error) return { ok: false, error: shopRefusal('submitDayRequest', error) };

  revalidatePath(`/vendor-dashboard/on-the-day/live/${eventId}`);
  revalidatePath('/vendor-dashboard/on-the-day');
  return { ok: true };
}

/**
 * Triage — move a row through open → acknowledged → resolved.
 *
 * Only the event side and the booked coordinator hold an UPDATE policy, so a
 * plain supplier calling this gets zero rows back and an honest error rather
 * than a silent no-op. `resolved_at` is stamped by the table's trigger.
 */
export async function setDayRequestStatus(
  eventId: string,
  requestId: string,
  status: DayRequestStatus,
): Promise<DayRequestActionResult> {
  if (!(await isDataPrivacyControlActive('coordinator_requests_inbox'))) {
    return { ok: false, gated: true };
  }

  // 💬 HOSTS GET THE LIST (owner, 9 Dec 2026): the hosts — and a coordinator who holds a seat on the event, not a
  // booked shop — mark a guest's message Seen or Done from their own day (Home's "Messages from guests"), like the
  // booked coordinator. Asked first: a host who also runs a shop is a host on their own event. The boundary is RLS
  // (event_day_requests_event_update + the restrictive event_day_requests_guest_lane_update); this only keeps the
  // hosts to the guest lane, and asks the Limited-helper gate ("may view but may not edit") on the day's area.
  // 🔀 ONLY A GUEST'S MESSAGE takes this path (#8909 review 3): the row's lane is read first. One person can be a
  // coordinator seat AND the booked coordinator shop on the same event; their Seen on a supplier's row goes on to the
  // shop path below, exactly as before the hosts got the list.
  const host = await eventSideOf(eventId);
  if (host === 'unread') return { ok: false, error: 'Could not update that item.' };
  const lane = host ? await laneOf(host.supabase, eventId, requestId) : null;
  if (lane === 'unread') return { ok: false, error: 'Could not update that item.' };
  if (host && lane === 'guest') {
    const refusal = await limitedHelperRefusal(eventId, 'schedule');
    if (refusal) return { ok: false, error: refusal };
    const { data, error } = await host.supabase
      .from('event_day_requests')
      .update({ status, resolved_by_user_id: status === 'resolved' ? host.userId : null })
      .eq('request_id', requestId)
      .eq('event_id', eventId)
      .eq('origin', 'guest')
      .select('request_id');
    if (error) return { ok: false, error: shopRefusal('setDayRequestStatus', error) };
    if (!data || data.length === 0) return { ok: false, error: 'Could not update that item.' };
    revalidatePath(`/dashboard/${eventId}`);
    revalidatePath(`/vendor-dashboard/on-the-day/live/${eventId}`);
    revalidatePath('/vendor-dashboard/on-the-day');
    return { ok: true };
  }

  // Somebody who also sits on the event's side keeps what that seat gives; the shop's role is asked of everybody else.
  const ctx = await requireBookedVendor(eventId, host === null);
  if ('error' in ctx) return { ok: false, error: ctx.error };
  const side = await inboxSideOf(ctx.profile.vendor_profile_id, eventId);
  if (side === null) return { ok: false, error: 'We couldn’t check this booking just now, so nothing changed. Try again in a moment.' };
  if (side !== 'coordinator') {
    return { ok: false, error: 'Only the coordinator can clear items.' };
  }

  const { data, error } = await ctx.supabase
    .from('event_day_requests')
    .update({
      status,
      resolved_by_user_id: status === 'resolved' ? ctx.user.id : null,
    })
    .eq('request_id', requestId)
    .eq('event_id', eventId)
    .select('request_id');

  if (error) return { ok: false, error: shopRefusal('setDayRequestStatus', error) };
  if (!data || data.length === 0) return { ok: false, error: 'Could not update that item.' };

  revalidatePath(`/vendor-dashboard/on-the-day/live/${eventId}`);
  revalidatePath('/vendor-dashboard/on-the-day');
  // 💬 The hosts' Messages from guests shows the same Seen · Done.
  revalidatePath(`/dashboard/${eventId}`);
  return { ok: true };
}

/**
 * The lane of one row of the day's stream, read through the caller's own session: 'unread' when the read failed,
 * null when the caller cannot see the row (RLS) — never guessed as a guest's message.
 */
async function laneOf(supabase: Awaited<ReturnType<typeof createClient>>, eventId: string, requestId: string) {
  const { data, error } = await supabase
    .from('event_day_requests')
    .select('origin')
    .eq('request_id', requestId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (error) {
    logQueryError('on-the-day.request-lane', error);
    return 'unread' as const;
  }
  return (data as { origin?: string } | null)?.origin ?? null;
}

/**
 * The event side of a day — a host (`couple`) or a coordinator who holds a seat (`coordinator`), the two
 * `current_couple_or_coordinator_event_ids()` admits — read through the caller's own session. Null when the caller is
 * neither; 'unread' when the read failed (refused, never guessed as "not a host").
 */
async function eventSideOf(eventId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data, error } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .in('member_type', ['couple', 'coordinator'])
    .limit(1);
  if (error) {
    logQueryError('on-the-day.event-side', error);
    return 'unread' as const;
  }
  return data && data.length > 0 ? { supabase, userId: user.id } : null;
}

/**
 * Grant or revoke a team account's access to one event's launched day-of app
 * (launcher step 3 · per-event account grants, owner override 2026-07-16).
 *
 * Only the vendor owner/admin may manage grants (RLS enforces via
 * current_vendor_ids('admin'); we re-check the booking here for a friendly
 * error, and that the person is on this shop's team now). Grant = upsert an active row; revoke = soft-revoke.
 */
export async function setEventAccessGrant(
  eventId: string,
  granteeUserId: string,
  grant: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Not signed in.' };

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return { ok: false, error: 'No supplier profile.' };

  const bookings = await fetchVendorRoomEvents(supabase, profile.vendor_profile_id);
  if (!bookings.some((b) => b.eventId === eventId)) {
    return { ok: false, error: 'You are not booked on this event.' };
  }
  const feeBlocked = await eventFeeBlocksAction(profile.vendor_profile_id, eventId);
  if (feeBlocked) return { ok: false, error: feeBlocked };

  if (grant) {
    // The page may be older than the team: the person must be on THIS shop's team now. A seat paused by the plan is
    // still on it; a seat switched off for good is not. Read past RLS so a refused read is never "not on the team".
    const { data: seat, error: seatError } = await createAdminClient()
      .from('vendor_team_members')
      .select('deactivated_at, paused_by_plan_at')
      .eq('vendor_profile_id', profile.vendor_profile_id)
      .eq('user_id', granteeUserId)
      .maybeSingle();
    if (seatError) {
      logQueryError('setEventAccessGrant.seat', seatError, { event_id: eventId });
      return { ok: false, error: 'Couldn’t check your team right now. Try again in a moment.' };
    }
    if (!seat || (seat.deactivated_at && !seat.paused_by_plan_at)) {
      return { ok: false, error: 'This person is no longer on your team, so this can’t be switched on.' };
    }
    const { error } = await supabase.from('vendor_event_access_grants').upsert(
      {
        vendor_profile_id: profile.vendor_profile_id,
        event_id: eventId,
        grantee_user_id: granteeUserId,
        granted_by: user.id,
        revoked_at: null,
      },
      { onConflict: 'vendor_profile_id,event_id,grantee_user_id' },
    );
    if (error) return { ok: false, error: shopRefusal('setEventAccessGrant', error) };
  } else {
    const { error } = await supabase
      .from('vendor_event_access_grants')
      .update({ revoked_at: new Date().toISOString() })
      .eq('vendor_profile_id', profile.vendor_profile_id)
      .eq('event_id', eventId)
      .eq('grantee_user_id', granteeUserId);
    if (error) return { ok: false, error: shopRefusal('setEventAccessGrant', error) };
  }

  revalidatePath('/vendor-dashboard/on-the-day');
  return { ok: true };
}

// ═══════════════════════════════════════════════════════════════════════════
// SETS — the band's 1–6 named sets for one booking. (Song Desk PR 5)
//
// Owner: "the band can set 1/2/3/4/5/6 sets, and name the x number of songs per
// set" · "they can place songs per set. they can choose." No auto-fill, no
// recommender, so there is nothing here that suggests anything.
//
// RLS IS THE BOUNDARY on these two tables (migration 20271022422205) — the act's
// own org plus day-of grantees, via `current_vendor_profile_ids()` and
// `current_vendor_dayof_grant_event_ids()`. These actions run under the CALLER'S
// OWN client, not service_role: unlike the requests inbox, a set is not the paid
// part, so there is no entitlement question RLS cannot answer. The booking
// re-checks below exist to return a friendly error instead of an opaque policy
// violation, the same as `saveDayOfModules`.
// ═══════════════════════════════════════════════════════════════════════════

export type SetActionResult = { ok: boolean; error?: string };

/**
 * Create the next set for this booking.
 *
 * The position is chosen server-side — the lowest free number 1–6, so deleting
 * Set 3 of 4 and adding again refills the gap rather than jumping to 5. A band
 * should never have to renumber their own night.
 */
export async function createVendorEventSet(
  eventId: string,
  name: string,
  slotType: string,
): Promise<SetActionResult> {
  const trimmed = name.trim().slice(0, 60);
  if (trimmed.length === 0) return { ok: false, error: 'Give the set a name.' };
  if (!VALID_PLAYLIST_SLOTS.has(slotType)) return { ok: false, error: 'Pick which moment it covers.' };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Not signed in.' };

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return { ok: false, error: 'No supplier profile.' };

  const feeBlocked = await callerEventFeeBlocksAction(supabase, eventId);
  if (feeBlocked) return { ok: false, error: feeBlocked };

  const { data: existing } = await supabase
    .from('vendor_event_sets')
    .select('position')
    .eq('event_id', eventId)
    .eq('vendor_profile_id', profile.vendor_profile_id);

  const position = nextSetPosition((existing as { position: number }[] | null) ?? []);
  if (position === null) {
    return { ok: false, error: `Six sets is the most you can have.` };
  }

  const { error } = await supabase.from('vendor_event_sets').insert({
    event_id: eventId,
    vendor_profile_id: profile.vendor_profile_id,
    position,
    name: trimmed,
    slot_type: slotType,
  });
  if (error) return { ok: false, error: await setNotSaved(supabase, eventId, shopRefusal('createVendorEventSet', error)) };

  revalidatePath(`/vendor-dashboard/on-the-day/live/${eventId}`);
  return { ok: true };
}

/**
 * Rename a set, or re-anchor it to a different moment — and, folded in (the server-action budget sits at its ceiling;
 * lint-server-action-budget.mjs), the set's ORDERED-LIST edits: take a song out (`removeSong`, was
 * `removeSongFromVendorEventSet`) or move it one place (`moveSong`, the Set list hub tool's ▲ ▼ — DECISION_LOG
 * 2026-11-23 "THE TEN MOST-SHARED UNBUILT HUB TOOLS": Set list = ordered list, Song Desk's sets reused).
 * A song edit is the whole call: it never also renames.
 */
export async function updateVendorEventSet(
  eventId: string,
  setId: string,
  patch: {
    name?: string;
    slotType?: string;
    removeSong?: string;
    moveSong?: { setSongId: string; dir: 'up' | 'down' };
  },
): Promise<SetActionResult> {
  // One gate for every set edit, the song edits (`editSetSongs`) included.
  const feeBlocked = await callerEventFeeBlocksAction(await createClient(), eventId);
  if (feeBlocked) return { ok: false, error: feeBlocked };
  if (patch.removeSong !== undefined || patch.moveSong !== undefined) {
    return editSetSongs(eventId, setId, patch.removeSong, patch.moveSong);
  }
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.name !== undefined) {
    const trimmed = patch.name.trim().slice(0, 60);
    if (trimmed.length === 0) return { ok: false, error: 'A set needs a name.' };
    update.name = trimmed;
  }
  if (patch.slotType !== undefined) {
    if (!VALID_PLAYLIST_SLOTS.has(patch.slotType)) return { ok: false, error: 'Unknown moment.' };
    update.slot_type = patch.slotType;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('vendor_event_sets')
    .update(update)
    .eq('set_id', setId)
    .eq('event_id', eventId)
    .select('set_id');
  if (error) return { ok: false, error: shopRefusal('updateVendorEventSet', error) };
  if (!data || data.length === 0) return { ok: false, error: await setNotSaved(supabase, eventId, SET_NOT_CHANGED) };

  revalidatePath(`/vendor-dashboard/on-the-day/live/${eventId}`);
  return { ok: true };
}

/** A write that changed no row: the set is gone, or somebody else at the shop changes it. */
const SET_NOT_CHANGED = 'That set didn’t change. Refresh and try again.';

/** Why nothing was written: the event isn't with this login any more (or that couldn't be read), else `otherwise`. */
async function setNotSaved(supabase: SupabaseClient, eventId: string, otherwise: string): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const profile = user ? await fetchOwnVendorProfile(supabase, user.id) : null;
  if (!profile) return otherwise;
  const said = await notBookedWords(supabase, profile.vendor_profile_id, eventId);
  return said === NOT_BOOKED_HERE ? otherwise : said;
}

/** Delete a set. Its songs cascade — the set is the unit, not the songs. */
export async function deleteVendorEventSet(
  eventId: string,
  setId: string,
): Promise<SetActionResult> {
  const supabase = await createClient();
  const feeBlocked = await callerEventFeeBlocksAction(supabase, eventId);
  if (feeBlocked) return { ok: false, error: feeBlocked };
  const { data, error } = await supabase
    .from('vendor_event_sets')
    .delete()
    .eq('set_id', setId)
    .eq('event_id', eventId)
    .select('set_id');
  if (error) return { ok: false, error: shopRefusal('deleteVendorEventSet', error) };
  if (!data || data.length === 0) return { ok: false, error: await setNotSaved(supabase, eventId, SET_NOT_CHANGED) };

  revalidatePath(`/vendor-dashboard/on-the-day/live/${eventId}`);
  return { ok: true };
}

/**
 * Place one song from the act's OWN repertoire into a set.
 *
 * ⚠ THE REPERTOIRE CHECK IS HERE, not in the schema. The FK points at `songs`
 * rather than `vendor_songs` on purpose (migration header): a composite FK would
 * CASCADE-delete a placed set song the moment a band tidied their repertoire
 * mid-event, losing the setlist they are playing from. So the rule "you may only
 * place what you play" is enforced at the door and never retroactively.
 */
export async function addSongToVendorEventSet(
  eventId: string,
  setId: string,
  songId: number,
): Promise<SetActionResult> {
  if (!Number.isFinite(songId)) return { ok: false, error: 'Unknown song.' };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Not signed in.' };

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return { ok: false, error: 'No supplier profile.' };

  const feeBlocked = await callerEventFeeBlocksAction(supabase, eventId);
  if (feeBlocked) return { ok: false, error: feeBlocked };

  const { data: owned, error: ownedError } = await supabase
    .from('vendor_songs')
    .select('song_id')
    .eq('vendor_profile_id', profile.vendor_profile_id)
    .eq('song_id', songId)
    .maybeSingle();
  // A refused read is not "you don't play it".
  if (ownedError) return { ok: false, error: shopRefusal('addSongToVendorEventSet.repertoire', ownedError) };
  if (!owned) {
    return { ok: false, error: 'Add it to your repertoire first — a set only holds songs you play.' };
  }

  // Append: gap-100 after the current last, the same idiom the couple's playlist
  // uses, so inserting between two songs later needs no bulk renumber.
  const { data: last } = await supabase
    .from('vendor_event_set_songs')
    .select('position')
    .eq('set_id', setId)
    .order('position', { ascending: false })
    .limit(1)
    .maybeSingle();
  const position = ((last?.position as number | undefined) ?? 0) + 100;

  const { error } = await supabase
    .from('vendor_event_set_songs')
    .insert({ set_id: setId, song_id: songId, position });
  if (error) {
    // The UNIQUE (set_id, song_id) constraint speaking: twice in one set is
    // always a mistake, and saying so beats a raw Postgres string.
    if (error.code === '23505') return { ok: false, error: 'That song is already in this set.' };
    return { ok: false, error: await setNotSaved(supabase, eventId, shopRefusal('addSongToVendorEventSet', error)) };
  }

  revalidatePath(`/vendor-dashboard/on-the-day/live/${eventId}`);
  return { ok: true };
}

/**
 * A set's songs — take one out (the song stays in the repertoire) or move one place up or down. Positions are SWAPPED
 * with the neighbour (two writes; positions are deliberately not unique, 20271022422205). Every write is scoped to the
 * set AND counted: a write RLS refused matches zero rows and says so, never "saved".
 */
async function editSetSongs(
  eventId: string,
  setId: string,
  removeSong: string | undefined,
  moveSong: { setSongId: string; dir: 'up' | 'down' } | undefined,
): Promise<SetActionResult> {
  const supabase = await createClient();
  if (removeSong !== undefined) {
    const { data, error } = await supabase
      .from('vendor_event_set_songs')
      .delete()
      .eq('set_song_id', removeSong)
      .eq('set_id', setId)
      .select('set_song_id');
    if (error) return { ok: false, error: shopRefusal('editSetSongs', error) };
    if (!data || data.length === 0) return { ok: false, error: await setNotSaved(supabase, eventId, 'That song is already gone — refresh.') };
  } else if (moveSong) {
    if (moveSong.dir !== 'up' && moveSong.dir !== 'down') return { ok: false, error: 'Nothing to move.' };
    const { data: rows, error } = await supabase
      .from('vendor_event_set_songs')
      .select('set_song_id, position')
      .eq('set_id', setId);
    if (error || !rows) return { ok: false, error: 'We couldn’t read this set — try again.' };
    // A song that isn't in what came back was taken out, or the set is no longer this login's to read: never "saved".
    if (!rows.some((r) => r.set_song_id === moveSong.setSongId)) return { ok: false, error: await setNotSaved(supabase, eventId, SET_NOT_CHANGED) };
    const swap = swapWithNeighbour(
      (rows as { set_song_id: string; position: number }[]).map((r) => ({ id: r.set_song_id, position: r.position })),
      moveSong.setSongId,
      moveSong.dir,
    );
    if (!swap) return { ok: true }; // already first / last — nothing to do, nothing claimed
    for (const side of [swap.a, swap.b]) {
      const { data: hit, error: wErr } = await supabase
        .from('vendor_event_set_songs')
        .update({ position: side.position })
        .eq('set_song_id', side.id)
        .eq('set_id', setId)
        .select('set_song_id');
      // The first song has already moved when the second write is refused.
      if (side === swap.b && (wErr || !hit?.length)) return { ok: false, error: someRefused('editSetSongs', wErr ?? new Error('no row was moved')) };
      if (wErr) return { ok: false, error: shopRefusal('editSetSongs', wErr) };
      if (!hit || hit.length === 0) return { ok: false, error: await setNotSaved(supabase, eventId, 'That move didn’t save — refresh and try again.') };
    }
  }
  revalidatePath(`/vendor-dashboard/on-the-day/live/${eventId}`);
  return { ok: true };
}

// ── HUB TOOLS — the one writer for every tool drawn with the Checklist, Per-person, Counter, Ordered list, Live timeline or dated Plan template

export type HubToolEntryResult = { ok: true; entryId?: string; /** What the row stands at after a `step`. */ qty?: number } | { ok: false; error: string };

/**
 * ONE dispatcher for the hub tools' rows (`vendor_hub_tool_entries`): add · edit · tick · count · step · move · remove.
 * A live-timeline row's time and a Wellness plan row's day are its `qty` (written by `add` and `count`; read only through
 * `rowMinute` / `rowDay`); "Next ›" is a `tick`.
 * `move` is the Ordered list's ▲ ▼ (24 Nov: Chair schedule · Reservation slots · Brackets & scoring): the row swaps
 * positions with its neighbour IN ITS OWN TOOL (`swapWithNeighbour`, the Set list's idiom) — two writes, never a renumber.
 * DECISION_LOG 2026-11-23 "THE TEN MOST-SHARED UNBUILT HUB TOOLS" (Tech rider · Personalisation list · Quantity vs
 * guests here; any later tool on these templates writes through the same door). One export, not six: the budget sits
 * at its ceiling, paid for by folding `removeSongFromVendorEventSet` into `updateVendorEventSet` above.
 *
 * The decision is `parseHubToolEntryOp` (lib/hub-tool-entries.ts, tested). The booked check is the friendly early
 * answer; RLS (`vendor_hub_tool_entries_vendor_all`) is the boundary. 🔑 No success-shaped nothing: an UPDATE or DELETE
 * that matched zero rows is a failure, never "saved".
 */
export async function hubToolEntry(eventId: string, input: unknown): Promise<HubToolEntryResult> {
  const parsed = parseHubToolEntryOp(input);
  if (!parsed.ok) return parsed;
  const op = parsed.op;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Not signed in.' };
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return { ok: false, error: 'No supplier profile.' };
  const vendorProfileId = profile.vendor_profile_id;
  const bookings = await fetchVendorRoomEvents(supabase, vendorProfileId);
  if (!bookings.some((b) => b.eventId === eventId)) return { ok: false, error: await notBookedWords(supabase, vendorProfileId, eventId) };
  // Reading a count again (`step` by 0) is open to the whole team; everything else changes the day.
  const onlyLooks = op.op === 'step' && op.by === 0 ? null : await dayChangeRefusal(supabase, user.id, vendorProfileId, eventId);
  if (onlyLooks) return { ok: false, error: onlyLooks };
  const feeBlocked = await eventFeeBlocksAction(vendorProfileId, eventId);
  if (feeBlocked) return { ok: false, error: feeBlocked };

  const rows = () =>
    supabase.from('vendor_hub_tool_entries').select('position').eq('event_id', eventId).eq('vendor_profile_id', vendorProfileId);
  const done = (entryId?: string): HubToolEntryResult => {
    revalidatePath(`/vendor-dashboard/on-the-day/live/${eventId}`);
    return entryId ? { ok: true, entryId } : { ok: true };
  };
  const counted = (data: unknown[] | null, error: { message: string } | null): HubToolEntryResult | null => {
    if (error) {
      logQueryError('hubToolEntry', error, { event_id: eventId, op: op.op }, 'graceful_degrade');
      return { ok: false, error: 'That didn’t save — try again.' };
    }
    if (!data || data.length === 0) return { ok: false, error: 'That row is gone — refresh.' };
    return null;
  };

  if (op.op === 'add') {
    const { data: mine, error } = await rows().eq('tool_key', op.toolKey);
    if (error) return { ok: false, error: 'We couldn’t read your list — try again.' };
    const list = (mine ?? []) as { position: number }[];
    if (list.length >= ENTRY_ROWS_MAX) return { ok: false, error: `${ENTRY_ROWS_MAX} rows is the most one tool holds.` };
    const { data, error: insErr } = await supabase
      .from('vendor_hub_tool_entries')
      .insert({
        event_id: eventId,
        vendor_profile_id: vendorProfileId,
        tool_key: op.toolKey,
        label: op.label,
        note: op.note,
        position: nextPosition(list.map((r) => r.position)),
        qty: op.qty,
      })
      .select('entry_id');
    const bad = counted(data, insErr);
    if (bad) return bad;
    return done((data![0] as { entry_id: string }).entry_id);
  }

  if (op.op === 'remove') {
    const { data, error } = await supabase
      .from('vendor_hub_tool_entries')
      .delete()
      .eq('entry_id', op.entryId)
      .eq('event_id', eventId)
      .eq('vendor_profile_id', vendorProfileId)
      .select('entry_id');
    return counted(data, error) ?? done();
  }

  if (op.op === 'step') {
    // Written only over the number it was worked out from: another phone's count in between is read again, never lost.
    for (let go = 0; go < 12; go += 1) {
      if (go > 0) await new Promise((r) => setTimeout(r, 15 + Math.random() * 40 * go));
      const { data: now, error: readErr } = await supabase
        .from('vendor_hub_tool_entries')
        .select('qty')
        .eq('entry_id', op.entryId)
        .eq('event_id', eventId)
        .eq('vendor_profile_id', vendorProfileId)
        .maybeSingle();
      if (readErr) return { ok: false, error: 'That didn’t save — try again.' };
      if (!now) return { ok: false, error: 'That row is gone — refresh.' };
      const stands = (now as { qty: number }).qty;
      if (op.by === 0) return { ok: true, qty: stands };
      const next = Math.max(0, Math.min(ENTRY_QTY_MAX, stands + op.by));
      if (next === stands) return { ok: true, qty: stands };
      const { data: hit, error: stepErr } = await supabase
        .from('vendor_hub_tool_entries')
        .update({ qty: next })
        .eq('entry_id', op.entryId)
        .eq('event_id', eventId)
        .eq('vendor_profile_id', vendorProfileId)
        .eq('qty', stands)
        .select('entry_id');
      if (stepErr) {
        logQueryError('hubToolEntry', stepErr, { event_id: eventId, op: op.op }, 'graceful_degrade');
        return { ok: false, error: 'That didn’t save — try again.' };
      }
      if (hit && hit.length > 0) {
        done();
        return { ok: true, qty: next };
      }
    }
    return { ok: false, error: 'That didn’t save — try again.' };
  }

  if (op.op === 'move') {
    const { data: me, error: meErr } = await supabase
      .from('vendor_hub_tool_entries')
      .select('tool_key')
      .eq('entry_id', op.entryId)
      .eq('event_id', eventId)
      .eq('vendor_profile_id', vendorProfileId)
      .maybeSingle();
    if (meErr) return { ok: false, error: 'We couldn’t read your list — try again.' };
    if (!me) return { ok: false, error: 'That row is gone — refresh.' };
    const { data: list, error: listErr } = await supabase
      .from('vendor_hub_tool_entries')
      .select('entry_id, position')
      .eq('event_id', eventId)
      .eq('vendor_profile_id', vendorProfileId)
      .eq('tool_key', (me as { tool_key: string }).tool_key);
    if (listErr || !list) return { ok: false, error: 'We couldn’t read your list — try again.' };
    const swap = swapWithNeighbour(
      (list as { entry_id: string; position: number }[]).map((r) => ({ id: r.entry_id, position: r.position })),
      op.entryId,
      op.dir,
    );
    if (!swap) return { ok: true }; // already first / last — nothing to do, nothing claimed
    for (const side of [swap.a, swap.b]) {
      const { data: hit, error: wErr } = await supabase
        .from('vendor_hub_tool_entries')
        .update({ position: side.position })
        .eq('entry_id', side.id)
        .eq('event_id', eventId)
        .eq('vendor_profile_id', vendorProfileId)
        .select('entry_id');
      const bad = counted(hit, wErr);
      if (bad) return bad;
    }
    return done();
  }

  const patch =
    op.op === 'edit'
      ? { label: op.label, note: op.note }
      : op.op === 'tick'
        ? { done_at: op.done ? new Date().toISOString() : null }
        : { qty: op.qty };
  const { data, error } = await supabase
    .from('vendor_hub_tool_entries')
    .update(patch)
    .eq('entry_id', op.entryId)
    .eq('event_id', eventId)
    .eq('vendor_profile_id', vendorProfileId)
    .select('entry_id');
  return counted(data, error) ?? done();
}
