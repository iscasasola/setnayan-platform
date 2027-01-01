'use server';

/**
 * Floor-command server actions — the three writes/reads the coordinator's
 * surface needs that did not already have a vendor-side entry point.
 *
 * Everything here re-checks "are you the booked COORDINATOR on this event"
 * before touching anything. That is defence-in-depth, not the boundary: the
 * advance RPC, the retime UPDATEs and the seat lookup are each independently
 * gated in the database. The re-check exists so a caller gets a sentence
 * instead of an opaque policy violation.
 */

import { revalidatePath, revalidateTag } from 'next/cache';

import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { shownLabelsByStored } from '@/lib/table-auto-name.server';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { notBookedWords } from '@/lib/crew-days.server';
import { fetchVendorRoomEvents } from '@/lib/vendor-room-access';
import { advanceScheduleBlock } from '@/app/_actions/run-of-show';
import { changeTheSchedule } from '@/lib/change-the-schedule.server';
import { mayAdvance } from '@/lib/run-of-show-advance';
import type { CrewAskAnswer, ScheduleChange } from '@/lib/change-the-schedule';
import { decideSuggestion } from '@/lib/schedule-suggestion-decide.server';
import { liveDayTag } from '@/lib/live-day-cache';
import { isCoordinatorTrade, shopCoordinatesEvent } from '@/lib/coordinator-trade';
import { BOOKING_NOT_READ, readBookedFor } from '@/lib/song-desk-gate';
import { BOOKING_NAMES_NO_SERVICE } from '@/lib/vendor-dayof-frame';
import { desksForBooking } from '@/lib/vendor-specialization-gate';
import { callerEventFeeBlocksAction } from '@/lib/caller-event-fee-gate.server';
import { eventFeeBlocksAction } from '@/lib/vendor-event-fee-access.server';

export type FloorActionResult = { ok: boolean; error?: string; message?: string };

/**
 * A crew phone acts for the SHOP that lent it the pass, so the fee gate is the shop's: the same question the crew's
 * Event Hub page asks (`app/join/crew/[token]/page.tsx`, `current_vendor_crew_pass` → `resolveEventFeeGate`). A crew
 * member has no fee of their own. No pass: null, and the RPC refuses the phone in its own words. An unread pass: null
 * (fail open, like every fee read).
 */
async function crewFeeBlocksAction(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
): Promise<string | null> {
  const { data, error } = await supabase.rpc('current_vendor_crew_pass', { p_event_id: eventId });
  if (error) {
    logQueryError('floor.crewFeeBlocksAction.pass', error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const pass = (Array.isArray(data) ? data[0] : null) as { vendor_profile_id?: string | null } | null;
  return pass?.vendor_profile_id ? eventFeeBlocksAction(pass.vendor_profile_id, eventId) : null;
}

/** Resolve the caller to the booked COORDINATOR on this event, or explain. */
async function requireCoordinator(eventId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not signed in.' as const };

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return { error: 'No supplier profile.' as const };
  if (!isCoordinatorTrade(profile.services)) {
    return { error: 'Only the coordinator can run the floor.' as const };
  }

  const bookings = await fetchVendorRoomEvents(supabase, profile.vendor_profile_id);
  if (!bookings.some((b) => b.eventId === eventId)) {
    return { error: await notBookedWords(supabase, profile.vendor_profile_id, eventId) };
  }
  // Booked here, and as the coordinator: a shop that also coordinates runs the floor only where that is the booking.
  const [booked, coordinator] = await Promise.all([
    readBookedFor(supabase, eventId),
    shopCoordinatesEvent(createAdminClient(), { eventId, vendorProfileId: profile.vendor_profile_id }),
  ]);
  const desks = desksForBooking(profile.services, booked === 'unread' ? booked : { ...booked, coordinator });
  if (!desks.sets.includes('floor_command')) {
    return {
      error:
        desks.none === 'booking_unread' ? BOOKING_NOT_READ
        : desks.none === 'booking_names_no_service' ? BOOKING_NAMES_NO_SERVICE
        : 'You aren’t booked as the coordinator on this event.',
    };
  }
  // The booking fee unlocks the event (owner, 2026-09-20). No-op while the
  // flag is off; a refused or missing fee read returns null (fail OPEN).
  const feeBlocked = await eventFeeBlocksAction(profile.vendor_profile_id, eventId);
  if (feeBlocked) return { error: feeBlocked as string };

  return { supabase, user, profile };
}

/**
 * Advance the run-of-show one step.
 *
 * Thin on purpose — `advanceScheduleBlock` (shipped with the day-of handover,
 * PR #3412's neighbourhood) already wraps the single-winner
 * `advance_schedule_block` RPC. That RPC's supplier arm is now the booked
 * COORDINATOR alone (migration 20271227867922; it admitted every booked vendor
 * when this surface was written), which is the same question `requireCoordinator`
 * asks — so the re-check below is now a SENTENCE for a caller the database would
 * refuse anyway, not a narrowing of it. This adds ONLY that re-check and the
 * revalidate of the live console, which that action does not refresh.
 */
export async function floorAdvanceBlock(
  eventId: string,
  blockId: string,
): Promise<FloorActionResult> {
  const ctx = await requireCoordinator(eventId);
  if ('error' in ctx) return { ok: false, error: ctx.error };

  const res = await advanceScheduleBlock(eventId, blockId);

  // The RPC reports its own no-ops rather than throwing; surface them as
  // sentences so a double-tap on the floor is explained, not silent.
  if (res.status === 'noop_live_in_progress') {
    return { ok: false, error: 'Finish the block that is running first.' };
  }
  if (res.status === 'not_signed_in') return { ok: false, error: 'Not signed in.' };
  if (res.status === 'already') return { ok: true, message: 'Already done.' };

  revalidatePath(`/vendor-dashboard/on-the-day/live/${eventId}`);
  return { ok: true };
}

/**
 * 🗓 CHANGE THE SCHEDULE — move a part ± minutes (the later parts follow) or skip one (owner 2026-11-04: it replaces
 * Hold 10 min / the +5 · +10 · +15 · +30 row; supplier prototype v59 `rosMoveSheet`). The rule and the words are
 * `lib/change-the-schedule.ts`; the write and the notices `lib/change-the-schedule.server.ts`.
 *
 * ONE ACTION, TWO DOORS — every export is a Vercel route (`lint-server-action-budget.mjs`), so the crew's phone rides
 * this one the way the crew scanner rides `floorSeatByQr`:
 *   · `floor` — a CHANGE: the booked coordinator, the couple, or a delegate the hosts lent The Day = Edit (an emcee,
 *     within the access window) — the shipped "Done · next" gate (`mayAdvance`), asked here for a sentence; RLS and
 *     the running-late door decide the write (owner 2026-11-05, DECISION_LOG "WHO CHANGES THE SCHEDULE…" (A)(C));
 *   · `crew`  — a crew Member's phone ASKS (D): signed in (an anonymous account is enough), and
 *     `crew_request_schedule_move` / `_skip` hold every gate themselves and file requests the coordinator / hosts approve;
 *   · `answer` (floor only) — the coordinator approves or declines their own crew's skip ask with one tap (owner
 *     2026-11-05), through the ONE accept path (`decideSuggestion`), which skips the part exactly as the floor's Skip.
 *
 * One revalidate per change for the guests (`liveDayTag` — the cached Event Hub copies wear it; the schedule write
 * moves the event's stamp too). No live connection is opened for anyone.
 */
export async function floorChangeSchedule(
  eventId: string,
  change: ScheduleChange | CrewAskAnswer,
  via: 'floor' | 'crew' = 'floor',
): Promise<FloorActionResult & { locked?: string | null; moved?: readonly string[] }> {
  if (change.op === 'answer' && via !== 'floor') return { ok: false, error: 'Only the coordinator answers the crew’s asks.' };
  let supabase;
  let userId: string;
  if (via === 'crew') {
    supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: 'Scan the crew QR again to sign this phone in.' };
    userId = user.id;
    const feeBlocked = await crewFeeBlocksAction(supabase, eventId);
    if (feeBlocked) return { ok: false, error: feeBlocked };
  } else {
    supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: 'Not signed in.' };
    userId = user.id;
    // A supplier's booking fee still unlocks the event (owner 2026-09-20) — no-op while the flag is off.
    const profile = await fetchOwnVendorProfile(supabase, user.id);
    const feeBlocked = profile ? await eventFeeBlocksAction(profile.vendor_profile_id, eventId) : null;
    if (feeBlocked) return { ok: false, error: feeBlocked as string };
    const allowed = await mayAdvance({ user: supabase as never, admin: createAdminClient() as never }, user.id, eventId);
    if (!allowed) return { ok: false, error: 'The hosts haven’t lent you the schedule to change — ask them for The Day = Edit.' };
    if (change.op === 'answer') {
      // Only the coordinator's OWN crew's ask: the answer row is then written on the service role (the coordinator
      // holds no UPDATE on a request row); the skip itself still runs on their own session.
      const admin = createAdminClient();
      const { data: ask } = await admin
        .from('event_schedule_suggestions')
        .select('suggestion_id')
        .eq('suggestion_id', change.suggestionId)
        .eq('event_id', eventId)
        .eq('kind', 'skip')
        .eq('status', 'open')
        .eq('vendor_profile_id', profile?.vendor_profile_id ?? '')
        .maybeSingle();
      if (!ask) return { ok: false, error: 'That ask was already answered.' };
      let outcome: string;
      try {
        outcome = await decideSuggestion(supabase, user.id, eventId, change.suggestionId, change.accept ? 'accept' : 'decline', false, {
          as: 'host',
          answerAs: admin,
        });
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : 'Nothing changed — try again.' };
      }
      if (outcome !== 'done') return { ok: false, error: 'That ask was already answered.' };
      revalidateTag(liveDayTag(eventId));
      revalidatePath(`/vendor-dashboard/on-the-day/live/${eventId}`);
      revalidatePath(`/dashboard/${eventId}/schedule`);
      return { ok: true, message: change.accept ? 'Skipped — the crew’s ask is approved' : 'Declined — the part stays on' };
    }
  }
  if (change.op === 'answer') return { ok: false, error: 'Only the coordinator answers the crew’s asks.' };

  const res = await changeTheSchedule(supabase, userId, eventId, change, via);
  if (!res.ok) return { ok: false, error: res.error, locked: res.locked ?? null };

  revalidateTag(liveDayTag(eventId));
  revalidatePath(`/vendor-dashboard/on-the-day/live/${eventId}`);
  revalidatePath(`/dashboard/${eventId}/schedule`);
  return { ok: true, message: res.message, moved: res.moved };
}

export type SeatLookupResponse =
  | { ok: true; found: boolean; tableLabel: string | null }
  | { ok: false; error: string };

/**
 * Resolve a scanned guest QR to that guest's table.
 *
 * All of the authorisation lives in `coordinator_seat_by_guest_qr` (migration
 * 20271013200000): booked + coordinator tile + a PUBLISHED plan, returning one
 * table label and nothing else. This wrapper adds no reach — it exists to turn
 * the RPC's three RAISEs into sentences the floor can act on.
 */
export async function floorSeatByQr(
  eventId: string,
  token: string,
  /**
   * 📱 `crew` — a crew phone the shop Allowed (owner 2026-10-29, crew passes): the SAME lookup through
   * `crew_seat_by_guest_qr`, which asks the coordinator scanner's gates of the SHOP plus an allowed, unexpired pass.
   * One action for both doors — every export is a Vercel route (`lint-server-action-budget.mjs`).
   */
  via: 'floor' | 'crew' = 'floor',
): Promise<SeatLookupResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: via === 'crew' ? 'Scan the crew QR again to sign this phone in.' : 'Not signed in.' };
  // The booking fee unlocks the event (owner, 2026-09-20) — the coordinator's own shop, or the shop behind the crew pass.
  const feeBlocked =
    via === 'crew' ? await crewFeeBlocksAction(supabase, eventId) : await callerEventFeeBlocksAction(supabase, eventId);
  if (feeBlocked) return { ok: false, error: feeBlocked };
  if (via === 'crew') {
    const { data, error } = await supabase.rpc('crew_seat_by_guest_qr', { p_event_id: eventId, p_token: token });
    if (error) {
      if (error.message?.includes('no_crew_pass')) return { ok: false, error: 'This phone is not on the crew for this event right now.' };
      if (error.message?.includes('not_published')) return { ok: false, error: 'The seating plan has not been published yet.' };
      if (error.message?.includes('seat_plan_not_shared')) return { ok: false, error: 'The hosts haven’t shared the seat plan with the shop yet.' };
      if (error.message?.includes('not_the_coordinator')) return { ok: false, error: 'Finding seats is for the coordinator’s crew.' };
      return { ok: false, error: 'Could not look that up.' };
    }
    const row = (data ?? {}) as { found?: boolean; table_label?: string | null };
    const shown = await shownLabelFor(eventId, row.table_label ?? null);
    if (shown === undefined) return { ok: false, error: 'Could not look that up.' };
    return { ok: true, found: row.found === true, tableLabel: shown };
  }

  const { data, error } = await supabase.rpc('coordinator_seat_by_guest_qr', {
    p_event_id: eventId,
    p_token: token,
  });

  if (error) {
    if (error.message?.includes('not_published')) {
      return { ok: false, error: 'The seating plan has not been published yet.' };
    }
    if (error.message?.includes('seat_plan_not_shared')) {
      // Owner ruling 2026-07-27: the host chooses what to share. Say so plainly
      // rather than implying a fault — the coordinator must go and ask.
      return { ok: false, error: 'The host hasn’t shared the seat plan with you yet.' };
    }
    if (error.message?.includes('not_the_coordinator')) {
      return { ok: false, error: 'Only the booked coordinator can look up seats.' };
    }
    return { ok: false, error: 'Could not look that up.' };
  }

  const row = (data ?? {}) as { found?: boolean; table_label?: string | null };
  const shown = await shownLabelFor(eventId, row.table_label ?? null);
  if (shown === undefined) return { ok: false, error: 'Could not look that up.' };
  return { ok: true, found: row.found === true, tableLabel: shown };
}

/**
 * 🪑 The RPC answers with the table's STORED label; the crew is told the name the table SHOWS, the one on its sign (the
 * ONE reader, `tableDisplayNames` — lib/table-auto-name.ts). Read with the service role only AFTER the RPC has
 * authorised this caller for this event, and only table names come back. `undefined` = the names could not be read:
 * the lookup then fails, because a stored "Table 3" while the sign says "Reyes family" sends a guest the wrong way.
 */
async function shownLabelFor(eventId: string, stored: string | null): Promise<string | null | undefined> {
  if (!stored) return stored;
  try {
    return (await shownLabelsByStored(createAdminClient(), eventId)).get(stored.trim()) ?? stored;
  } catch (e) {
    logQueryError('floor-command.shownLabelFor', e, { event_id: eventId }, 'graceful_degrade');
    return undefined;
  }
}
