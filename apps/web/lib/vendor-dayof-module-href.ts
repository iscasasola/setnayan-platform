import type { DayOfModuleId } from '@/lib/vendor-dayof-modules';

/**
 * WHERE EACH DAY-OF MODULE'S TOOL ACTUALLY LIVES.
 *
 * ── WHY IT IS A SHARED MODULE AND NOT A LOCAL FUNCTION ──────────────────────
 * It was a `moduleHref()` inside the launched floor console
 * (`app/vendor-dashboard/on-the-day/live/[eventId]/page.tsx`). The supplier's
 * desk on the celebration's own page needs the same answer, and a second copy
 * of a route table is how two surfaces come to promise different destinations
 * for one tool. Moved here verbatim — same switch, same `null`s, same reasons —
 * so both read ONE map.
 *
 * `null` is never "no tool". It means the tool is rendered INLINE on the floor
 * console rather than living at an address of its own, so a caller that wants
 * links must DROP those ids rather than invent a destination for them. A tile
 * that promises a scanner and delivers a client record is the defect this
 * function's own comment already records once.
 */
export function dayOfModuleHref(id: DayOfModuleId, eventId: string): string | null {
  switch (id) {
    case 'shot_list':
    case 'run_of_show':
    case 'pax_headcount':
    case 'delivery_handover':
    case 'issues_log':
      return `/vendor-dashboard/on-the-day`;
    case 'production_sheet':
      return `/vendor-dashboard/clients/${eventId}/production-sheet`;
    case 'setlist':
      return `/vendor-dashboard/repertoire`;
    case 'qr_scanner':
      // null, NOT a link: the seat scanner is a panel on the floor console
      // (SeatScanner inside FloorCommand), not a destination. It used to point
      // at the generic client page, which has no scanner — a tile that promised
      // a scan and delivered a client record.
      return null;
    case 'review_qr':
    case 'live_reviews':
      return null; // rendered inline on the floor console
    // The hub tools (23 Nov) are drawn INLINE on the live console by their template — panels, not destinations.
    case 'tech_rider':
    case 'personalisation_list':
    case 'dietary_and_allergies':
    case 'quantity_vs_guests':
    case 'set_list':
    case 'queue_counter':
    case 'entourage':
    case 'paperwork_checklist':
    case 'load_in_and_venue_access':
    case 'delivery_and_drop_off':
    case 'ceremony_details':
    case 'proofs_and_approval':
    case 'safety_permit_and_cue':
    case 'fittings_and_measurements':
    case 'looks_per_person':
    case 'crew_roster':
    case 'room_list':
    case 'chair_schedule':
    case 'reservation_slots':
    case 'brackets_and_scoring':
    case 'pick_up_times_and_routes':
    case 'itinerary':
    case 'serving_times':
    case 'remembrance_schedule':
    case 'march_cue_sheet':
    case 'rehearsal_and_cues':
    case 'reveal_cue':
    case 'wellness_plan':
      return null;
    case 'vendor_papic':
      // Counsel-gated: callers filter it out unless the capability is live
      // (isVendorPapicCaptureEnabled); the page itself also fail-closes.
      return `/vendor-dashboard/on-the-day/live/${eventId}/papic`;
  }
}

/**
 * The rows of the LIVE page itself: each opens its own tool, for THIS event (never the picker, which may stand on another
 * one). Null = drawn on the live page. `clientPages: false` — somebody whose role has no client pages, or who was let in
 * for the day only — drops the rows that open one.
 */
export function liveToolHref(id: DayOfModuleId, eventId: string, clientPages: boolean): string | null {
  const client = `/vendor-dashboard/clients/${eventId}`;
  const setUp = `${DAY_OF_CONSOLE_HREF}?event=${encodeURIComponent(eventId)}`;
  switch (id) {
    case 'pax_headcount':
    case 'issues_log':
      return null;
    case 'run_of_show':
      return clientPages ? `${client}?tab=schedule` : null;
    case 'delivery_handover':
      return clientPages ? `${client}?tab=details` : null;
    case 'shot_list':
      return `${setUp}#shot-list`;
    case 'review_qr':
      return `${setUp}#review-qr`;
    default:
      return dayOfModuleHref(id, eventId);
  }
}

/** The floor console's own picker — the one destination five modules share. */
export const DAY_OF_CONSOLE_HREF = '/vendor-dashboard/on-the-day';
