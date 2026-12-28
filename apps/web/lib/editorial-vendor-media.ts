// ============================================================================
// "From Your Vendors" editorial media — shared eligibility gate (iteration
// 0046, Inc 2). Plain server-side helper (NOT 'use server') so both the submit
// action and the vendor page can call it with an admin client.
// ============================================================================

import { logQueryError } from '@/lib/supabase/error-detect';
import type { createAdminClient } from '@/lib/supabase/admin';
import { completionDay, isReviewable } from '@/lib/completion-handshake';
import { withSupplierPart } from '@/lib/supplier-took-part';
import { AFTER_THE_DAY_ADD_COLUMNS, afterTheDayAdds, type AfterTheDayAdds } from '@/lib/after-the-day-adds';
import { isBookedStatus } from '@/lib/booked-status';
import { storyAdds, type StoryAdds } from '@/lib/story-photo-adds';

type Admin = ReturnType<typeof createAdminClient>;

/** Hard cap per media type, per vendor, per event (3 photos + 3 clips). */
export const MAX_PER_TYPE = 3;

/**
 * One `editorial_vendor_media` row as the mood-board gallery IMPORT reads it
 * (MB11). Lives here rather than in the importing action for two reasons:
 *
 *   · it is the shape of a row this module already reasons about, beside
 *     getEditorialEligibility, which is the gate that decides whether the row
 *     may be promoted at all;
 *   · 🪤 `gates-have-handles.db.test.ts` reports a column as HAVING A WRITER
 *     when one file both writes the table and names the column in a
 *     `column:` position — and a TypeScript type annotation is exactly that
 *     spelling. Declaring this shape inside a file that also `.insert(`s made
 *     `editorial_vendor_media.hidden_by_couple` look written, which would have
 *     retired a baseline line recording something still TRUE: the couple's
 *     "hide this from my story" control does not exist yet, and the column has
 *     no writer anywhere in the repo (three readers, zero writers, measured
 *     2026-09-04). Deleting that line to go green would have erased a real
 *     open finding. The type lives here, where nothing writes the table.
 */
export type ImportableEditorialRow = {
  media_id: string;
  event_id: string;
  vendor_profile_id: string;
  still_r2_key: string;
  caption: string | null;
  media_type: string;
  moderation_state: string;
  hidden_by_couple: boolean;
};

/** One staged item the vendor submits (uploads already done client-side). */
export type SubmitMediaItem = {
  type: 'photo' | 'clip';
  stillRef: string; // r2://… JPEG (photo itself, or the clip's freeze-still)
  boomerangRef?: string | null; // r2://… baked boomerang MP4 (clips only)
  caption?: string | null;
};

type EventVendorGateRow = {
  vendor_id: string;
  service_id: string | null;
  // Completion-handshake fields — the Stage-10 gate (before the event is over, the Story opens only AFTER the
  // couple confirms the vendor's service is complete; after it, see lib/story-photo-adds.ts).
  status: string | null;
  completion_status: string | null;
  service_marked_complete_at: string | null;
  customer_confirmed_received_at: string | null;
};

/**
 * The vendor's editorial-eligibility on an event, with enough detail for the UI
 * to show the right locked state.
 *
 *   • isRecommendedPick — this vendor IS the couple's recommended pick
 *     (selection_match_rank = 1) for some category on the event.
 *   • completionConfirmed — that booking's service is confirmed complete
 *     (Stage-10 gate; see isReviewable below).
 *   • eligible — both of the above. The gallery's import of photos already added asks this one.
 *   • adds — may photos and clips be ADDED today (lib/story-photo-adds.ts), counted by `gate`.
 *   • eventVendorId — the event_vendors.vendor_id of the matched booking
 *     (present whenever isRecommendedPick, even pre-completion).
 *   • isDisputed — the matched booking is in a non-delivery dispute (editorial
 *     stays frozen; surfaced so the UI can explain the freeze).
 */
export type EditorialEligibility = {
  isRecommendedPick: boolean;
  completionConfirmed: boolean;
  isDisputed: boolean;
  eligible: boolean;
  adds: StoryAdds;
  gate: AfterTheDayAdds;
  eventVendorId: string | null;
  /** 🤝 The hosts' accepted credit ("They worked our event") this shop adds under, when no booking opens the page. */
  creditId: string | null;
  /** 🧾 A6-54: a read behind the answer was refused — "couldn't read", never "not available for this event". */
  unread?: boolean;
};

/**
 * Resolve the matched recommended-pick booking (selection_match_rank = 1 whose
 * service_id → vendor_services.vendor_profile_id === this vendor) + its
 * Stage-10 completion state. Admin-read (event_vendors is couple-scoped under
 * RLS). Shared by the gate helper and the page so the resolution logic lives
 * in one place.
 */
async function bookedEligibility(
  admin: Admin,
  eventId: string,
  vendorProfileId: string,
): Promise<EditorialEligibility> {
  const none: EditorialEligibility = {
    isRecommendedPick: false,
    completionConfirmed: false,
    isDisputed: false,
    eligible: false,
    adds: 'early',
    gate: { state: 'no_date', lastDay: null, closesDay: null },
    eventVendorId: null,
    creditId: null,
  };

  const { data: evRows, error: evRowsError } = await admin
    .from('event_vendors')
    .select(
      'vendor_id, service_id, status, completion_status, service_marked_complete_at, customer_confirmed_received_at',
    )
    .eq('event_id', eventId)
    .eq('selection_match_rank', 1);
  if (evRowsError) {
    logQueryError('getEditorialEligibility.bookings', evRowsError, { eventId }, 'graceful_degrade');
    return { ...none, unread: true };
  }
  const rows = (evRows ?? []) as EventVendorGateRow[];
  const withService = rows.filter((r) => r.service_id);
  if (withService.length === 0) return none;

  const { data: svcRows, error: svcRowsError } = await admin
    .from('vendor_services')
    .select('vendor_service_id, vendor_profile_id')
    .in(
      'vendor_service_id',
      withService.map((r) => r.service_id as string),
    );
  if (svcRowsError) {
    logQueryError('getEditorialEligibility.cards', svcRowsError, { eventId }, 'graceful_degrade');
    return { ...none, unread: true };
  }
  const svcToProfile = new Map<string, string>();
  for (const s of (svcRows ?? []) as Array<{
    vendor_service_id: string;
    vendor_profile_id: string;
  }>) {
    svcToProfile.set(s.vendor_service_id, s.vendor_profile_id);
  }
  const match = withService.find(
    (r) => svcToProfile.get(r.service_id as string) === vendorProfileId,
  );
  if (!match) return none;

  // Stage-10 completion gate. event_date drives the N=30d vendor-auto-complete
  // fallback inside isReviewable, and the days after the event count from it — fetch it once for the matched booking.
  const { data: eventRow, error: eventError } = await admin
    .from('events')
    .select(AFTER_THE_DAY_ADD_COLUMNS)
    .eq('event_id', eventId)
    .maybeSingle();
  if (eventError || !eventRow) {
    if (eventError) logQueryError('getEditorialEligibility.event', eventError, { eventId }, 'graceful_degrade');
    return { ...none, unread: true };
  }
  const event = eventRow as { event_date: string | null; event_date_precision: string | null; event_end_date: string | null; archived: boolean | null };
  const eventDate = event.event_date;
  const countsFrom = completionDay(event);

  // No database gate sits behind this one, so a refused read answers "couldn't read", never "confirmed".
  const { rows: withPart, unread } = await withSupplierPart(admin, [match], () => countsFrom);
  if (unread) return { ...none, unread: true };
  const completionConfirmed = isReviewable(withPart[0]!, countsFrom);

  const isDisputed = match.completion_status === 'disputed';
  const gate = afterTheDayAdds({ eventDate, eventDatePrecision: event.event_date_precision, eventEndDate: event.event_end_date, archived: event.archived });

  return {
    isRecommendedPick: true,
    completionConfirmed,
    isDisputed,
    eligible: completionConfirmed,
    adds: storyAdds({ gate, booked: isBookedStatus(match.status), confirmed: completionConfirmed, disputed: isDisputed }),
    gate,
    eventVendorId: match.vendor_id,
    creditId: null,
  };
}

/**
 * The accepted credit of ONE shop on ONE event. `unread` = refused, never "no credit".
 * ⚠ Kept here, not in `work-credits.server.ts`: the studio (a client component) reads MAX_PER_TYPE from this file, so it
 * may not import a server-only module.
 */
async function acceptedCreditOf(
  admin: Admin,
  eventId: string,
  shopId: string,
): Promise<{ creditId: string | null; gate: AfterTheDayAdds | null; unread: boolean }> {
  const { data, error } = await admin
    .from('event_work_credits')
    .select(`credit_id, events(${AFTER_THE_DAY_ADD_COLUMNS})`)
    .eq('event_id', eventId)
    .eq('vendor_profile_id', shopId)
    .eq('status', 'accepted')
    .maybeSingle();
  if (error) {
    logQueryError('acceptedCreditOf', error, { eventId }, 'graceful_degrade');
    return { creditId: null, gate: null, unread: true };
  }
  const row = data as unknown as { credit_id: string; events: { event_date: string | null; event_date_precision: string | null; event_end_date: string | null; archived: boolean | null } | null } | null;
  if (!row?.events) return { creditId: null, gate: null, unread: false };
  return { creditId: row.credit_id, gate: afterTheDayAdds({ eventDate: row.events.event_date, eventDatePrecision: row.events.event_date_precision, eventEndDate: row.events.event_end_date, archived: row.events.archived }), unread: false };
}

/**
 * The booking's answer first, as always. Only where it leaves the page shut ("early") does an accepted credit open it,
 * for the same 30 days. A credit never sets `eligible` or `completionConfirmed`: it is not a delivered booking, so the
 * mood-board gallery import stays with bookings.
 */
export async function getEditorialEligibility(admin: Admin, eventId: string, vendorProfileId: string): Promise<EditorialEligibility> {
  const booking = await bookedEligibility(admin, eventId, vendorProfileId);
  if (booking.unread || booking.adds !== 'early') return booking;
  const credit = await acceptedCreditOf(admin, eventId, vendorProfileId);
  if (credit.unread) return { ...booking, unread: true };
  if (!credit.creditId || !credit.gate) return booking;
  const adds = storyAdds({ gate: credit.gate, booked: true, confirmed: false, disputed: false });
  if (adds !== 'open' && adds !== 'closed') return booking;
  return { ...booking, adds, gate: credit.gate, eventVendorId: null, creditId: credit.creditId };
}
