import { NOT_YOUR_CLIENT } from '@/lib/vendor-part-read';
import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { BOOKED_FOR_NOTHING, bookedForOf, type BookedFor } from '@/lib/vendor-event-roles';
import { logQueryError } from '@/lib/supabase/error-detect';
import { resolveVendorSpecializationAccessForVendor } from '@/lib/vendor-specialization-gate.server';
import { holdsAnySpecialization } from '@/lib/vendor-specialization-gate';
import { BOOKING_NAMES_NO_SERVICE } from '@/lib/vendor-dayof-frame';

/**
 * The song-desk access DECISION, with the identity passed in rather than read
 * from the session.
 *
 * ── WHY THIS MOVED OUT OF actions.ts ───────────────────────────────────────
 * `requireSongDeskAct` asked "who is logged in right now?" via
 * `supabase.auth.getUser()`. That is correct for a page render and impossible
 * for anything else — a background health check has nobody logged in, so it
 * could not call the gate at all. The interconnection probes were therefore
 * reduced to re-deriving the vocabulary comparison beside the gate instead of
 * asking the gate itself, which is the drift-prone shape this whole subsystem
 * exists to avoid.
 *
 * Splitting it costs nothing at the call site: `requireSongDeskAct` stays
 * exactly where it was and now resolves the identity, then calls this. Both the
 * page and the probe end up on the SAME decision, so a change to the rule
 * cannot reach one without the other.
 *
 * ── WHY A lib MODULE AND NOT AN EXPORT FROM actions.ts ─────────────────────
 * `app/vendor-dashboard/on-the-day/actions.ts` carries `'use server'`. EVERY
 * export from such a file becomes a callable server action, so exporting a
 * function that takes `vendorProfileId` as a parameter would publish an
 * endpoint letting any client evaluate the gate as any vendor they like. The
 * decision belongs in `lib/`, where it is an ordinary import and reachable only
 * from server code that already knows who it is asking about.
 *
 * ⚠ THE IDENTITY IS AN ARGUMENT NOW, WHICH MEANS CALLERS MUST EARN IT. Nothing
 * in here proves the caller is entitled to ask about this vendor — that is the
 * wrapper's job (`auth.getUser()` → `fetchOwnVendorProfile`) or the probe's
 * (service-role, no user in the loop). A future caller that takes a
 * vendorProfileId from a request body without checking ownership would be a
 * privilege escalation this function cannot see.
 */

export type SongDeskAccess =
  | {
      ok: true;
      /** The tiles this vendor is booked under — reused by callers that seed a
       *  `vendor_dayof_configs` row, so the brief is fetched once. Null = the booking names none. */
      eventTiles: string[] | null;
    }
  | { ok: false; error: string };

/** Said when the booking couldn't be read: never "you have no desk", never the shop's own kinds in its place. */
export const BOOKING_NOT_READ = 'We couldn’t load what you’re booked for just now. Try again in a moment. Nothing was lost.';

/**
 * What the caller's shop is booked for on this event, as the desks need it (`desksForBooking`): the booking's own
 * categories and the services on it, the same two the live page reads. The brief's gate is the caller's; a trusted
 * server passes what it already holds instead of asking here.
 */
export async function readBookedFor(supabase: SupabaseClient, eventId: string): Promise<BookedFor> {
  const [brief, svc] = await Promise.all([
    supabase.rpc('get_vendor_event_brief', { p_event_id: eventId }),
    supabase.rpc('get_vendor_booked_service_categories', { p_event_id: eventId }),
  ]);
  // Somebody else's client: no part of it is this person's.
  if (brief.error?.message === NOT_YOUR_CLIENT) return BOOKED_FOR_NOTHING;
  if (brief.error) logQueryError('songDeskGate.bookedFor', brief.error, { eventId }, 'graceful_degrade');
  if (svc.error) logQueryError('songDeskGate.bookedServices', svc.error, { eventId }, 'graceful_degrade');
  const categories = (brief.data as { booked_categories?: unknown } | null)?.booked_categories;
  return bookedForOf({
    categories: brief.error || !Array.isArray(categories) ? 'unread' : (categories as string[]),
    serviceCategories: svc.error ? 'unread' : Array.isArray(svc.data) ? (svc.data as string[]) : null,
  });
}

/**
 * Booked on this event → holds `song_desk` → in.
 *
 * The entitlement deliberately stays in TypeScript rather than SQL:
 * `resolveVendorSpecializationAccessForVendor` folds in the admin free-window
 * promotion and the mid-event lapse, and a SQL copy of those rules would drift
 * from the copy every render path already uses. A drifting paywall fails open.
 */
export async function resolveSongDeskAccess(
  supabase: SupabaseClient,
  vendorProfileId: string,
  services: string[],
  eventId: string,
  bookedEventIds: string[],
  /**
   * What the booking says, when the caller ALREADY HOLDS it — left out, it is read here (every vendor-facing caller does).
   * The health probe and the guest's song button run as the trusted server, which `get_vendor_event_brief` refuses: they
   * pass the booking's own categories, which they have in hand.
   */
  known?: BookedFor,
): Promise<SongDeskAccess> {
  if (!bookedEventIds.includes(eventId)) {
    return { ok: false, error: 'You are not booked on this event.' };
  }

  const booked = known ?? (await readBookedFor(supabase, eventId));
  if (booked === 'unread') return { ok: false, error: BOOKING_NOT_READ };
  const access = await resolveVendorSpecializationAccessForVendor(supabase, vendorProfileId, { services, booked });
  if (!holdsAnySpecialization(access, 'song_desk')) {
    // Three different things: the shop has a desk and this booking doesn't open it, the shop isn't Verified, the plan.
    if (access.reason === 'booking_names_no_service') return { ok: false, error: BOOKING_NAMES_NO_SERVICE };
    if (!access.eligibleSets.includes('song_desk')) return { ok: false, error: 'You aren’t booked for music on this event.' };
    return { ok: false, error: access.reason === 'not_verified' ? 'The song desk opens once your shop is Verified.' : 'The song desk is part of a paid plan.' };
  }

  return { ok: true, eventTiles: booked.tiles.length > 0 ? [...booked.tiles] : null };
}
