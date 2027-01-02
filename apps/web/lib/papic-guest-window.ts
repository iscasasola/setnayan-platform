/**
 * apps/web/lib/papic-guest-window.ts
 *
 * WHEN may a GUEST's phone shoot? (owner 2026-08-07)
 *
 * Owner, verbatim: *"The guests can have the option to use the app on the exact
 * event or when the host allows it."* — so:
 *
 *   host switch OFF (default) → the EVENT DAY, whole, in Manila — plus the
 *                               twelve hours past it that every camera on the
 *                               celebration now gets (owner 2026-09-22)
 *   host switch ON            → from NOW until the event's Papic capture window ends (no stored window: the
 *                               event day plus its twelve hours — never "for good")
 *                               (2026-11-22: the stored window START no longer holds guests back),
 *                               but never before the six-month floor (owner 13 Dec 2026, `papicCaptureFloor`)
 *
 * ── WHY THIS FILE EXISTS AT ALL ─────────────────────────────────────────────
 * Guests had NO time gate anywhere. `eventPapicGuestActive()` asks whether the
 * event holds the guest-camera pass; nothing asked when. A guest who redeemed
 * their invite months early could shoot into the couple's gallery on any random
 * Tuesday.
 *
 * 🔑 ONE RESOLVER, TWO CALLERS — DELIBERATELY. The guest page uses this to decide
 * whether to render a camera, and the upload route uses the SAME function to
 * decide whether to accept bytes. Two copies of a time comparison is precisely
 * how the seat window broke: `Date.parse('2026-09-19')` is midnight UTC — 08:00
 * in Manila — so a one-day window collapsed to a single instant and every shot
 * was refused. The page is a courtesy; the route is the enforcement.
 *
 * PURE + unit-testable. No DB, no I/O. Asia/Manila has no DST, so the fixed
 * +08:00 offset used by the shared window helpers is exact.
 */
import { knownEventDay, lastPossibleEventDay } from '@/lib/event-date-words';
import { PAPIC_TZ_OFFSET, manilaCaptureCloseIso, manilaDate, papicCaptureFloor, laterClose, papicLastDay } from '@/lib/papic-window';

export type GuestCaptureState =
  /** Shoot away. */
  | 'open'
  /** Too early: the host has not opened guest cameras yet. */
  | 'not_open_yet'
  /** The event day's capture tail (or the window) has run out. */
  | 'closed';

export type GuestCaptureGate = {
  state: GuestCaptureState;
  /** The Manila calendar date guests may shoot, when the switch is OFF. */
  eventDay: string | null;
  /**
   * The Manila day the cameras open, when `state` is 'not_open_yet': the event day (switch OFF), or the six-month floor
   * (switch ON, before the floor; owner 13 Dec 2026). null otherwise. A line that says WHEN reads this, never re-derives it.
   */
  opensDay: string | null;
};

/**
 * Resolve whether a guest may capture right now.
 *
 * @param earlyAllowed  events.papic_guest_capture_early — the host's button.
 * @param eventDate     events.event_date (a DATE column: 'YYYY-MM-DD').
 * @param windowStart   the event's Papic window start ISO, when one is stored.
 * @param windowEnd     the event's Papic window end ISO, when one is stored.
 *
 * 📅 MONTHS PICKED ARE NOT "NO DATE" (2 Jan 2027). Hosts who chose "some months" have `event_date` null and their months
 * in `date_months`. The paragraph below, written in August 2026 for an event of which NOTHING is known, let their guests'
 * cameras stand open; the owner had said on 28 Aug 2026: "closed until 6 months out". They now read as a month kept in
 * `event_date` with precision `month` always did: shut on "event day" until the day is picked, closed after the last day
 * it can still be. Hosts who pressed "everyone, now" keep their cameras open.
 *
 * ⚠ FAILS OPEN ON MISSING DATA, deliberately. An event with no date cannot have
 * an "event day", and refusing there would brick the camera for a guest standing
 * at a real party over a value the couple never filled in. The pass check
 * (`eventPapicGuestActive`) is the gate that decides IF at all; this one only
 * decides WHEN, and it should never be the thing that silently breaks a live
 * event. Same posture as the seat window's null bounds.
 */
export function guestCaptureGate(opts: {
  earlyAllowed: boolean | null | undefined;
  eventDate: string | null | undefined;
  /** `events.event_date_precision` — a month or a year has no day for the cameras to open or close on. */
  eventDatePrecision: string | null | undefined;
  /** `events.event_end_date` — the last day of a celebration over several days. */
  eventEndDate: string | null | undefined;
  /** `events.date_mode` + `events.date_months` — the months the hosts consider, while no date is kept. */
  dateMode?: string | null;
  dateMonths?: readonly string[] | null;
  windowStart?: string | null;
  windowEnd?: string | null;
  nowMs?: number;
}): GuestCaptureGate {
  const nowMs = opts.nowMs ?? Date.now();
  const eventDay = manilaDate(knownEventDay(opts.eventDate, opts.eventDatePrecision));
  // 📅 What CLOSES is counted from the last day: the end date, or the last day a month or a year can still be.
  const lastDay = papicLastDay(opts);

  if (opts.earlyAllowed === true) {
    // 📅 THE SIX-MONTH FLOOR (owner 13 Dec 2026: *"Papic can only run 6 months before the target event date"*). "Now"
    // means now only from the floor on: before it, the cameras stay shut and the host is pointed to Add photos in
    // Memories. The ONE floor is `papicCaptureFloor`; no date → no floor (fail open, as below).
    const floor = papicCaptureFloor(opts.eventDate);
    if (floor && nowMs < floor.startMs) return { state: 'not_open_yet', eventDay, opensDay: floor.day };
    // 📷 "ON — EVERYONE, NOW" MEANS NOW (owner 2026-11-22, live fix: the Hub camera did not open while the card said
    // "Guests' cameras are open now"). The host pressed the button, so a STORED window START is not a reason to refuse:
    // capture days that begin on the event day used to hold every guest at "not open yet" until then. Only the END
    // still closes (the window's end, which already carries the twelve-hour tail when the event day set it).
    // `windowStart` stays in the signature — callers pass the row as it is — and is deliberately not read here.
    //
    // 🌙 NO STORED WINDOW IS NOT "FOREVER" (post-wedding walk part 2, 20 Dec 2026): an event that never opened the window
    // picker stores no end, and "Now" then left every guest camera open for good — the day after, a week after. The end
    // is the one every such event already has (`resolveStoredWindow`'s default): the event day plus the twelve-hour
    // tail. With no event day either there is nothing to close on, and it stays open as before.
    // 📅 A stored end is the event day of the moment it was saved, and the day may have moved since: the later of the two
    // closes, as for every other camera (`resolveStoredWindow`).
    const endMs = Date.parse(laterClose(opts.windowEnd, lastDay ? manilaCaptureCloseIso(lastDay) : null) ?? '');
    if (Number.isFinite(endMs) && nowMs > endMs) return { state: 'closed', eventDay, opensDay: null };
    return { state: 'open', eventDay, opensDay: null };
  }

  // Switch OFF: the event day, whole, in Manila — and the owner's twelve hours
  // past it (2026-09-22), through the same resolver the seat cameras close on.
  //
  // 🔑 THE TAIL BELONGS HERE TOO, AND NOT BECAUSE THE RULING NAMED THIS FILE.
  // It named capture, and this IS a capture gate: without the tail a guest at a
  // reception that runs past midnight is refused her photograph on the switch's
  // default, while the couple's own cameras beside her keep shooting until
  // noon. The direction is OPEN — nothing that worked before stops working.
  // 📅 A month or a year is chosen, the day is not: "on the day" has not come, and no stand-in day opens it.
  const lastPossible = lastDay ?? lastDayOfMonths(opts);
  if (!eventDay && lastPossible) {
    return { state: nowMs > Date.parse(manilaCaptureCloseIso(lastPossible)) ? 'closed' : 'not_open_yet', eventDay: null, opensDay: null };
  }
  if (!eventDay) return { state: 'open', eventDay: null, opensDay: null };

  const dayStartMs = Date.parse(`${eventDay}T00:00:00${PAPIC_TZ_OFFSET}`);
  const dayEndMs = Date.parse(manilaCaptureCloseIso(lastDay ?? eventDay));
  if (!Number.isFinite(dayStartMs) || !Number.isFinite(dayEndMs)) {
    return { state: 'open', eventDay, opensDay: null };
  }
  if (nowMs < dayStartMs) return { state: 'not_open_yet', eventDay, opensDay: eventDay };
  if (nowMs > dayEndMs) return { state: 'closed', eventDay, opensDay: null };
  return { state: 'open', eventDay, opensDay: null };
}

/** The last day of the latest month the hosts consider, by the rule a month kept in `event_date` has; null with none. */
function lastDayOfMonths(opts: { eventDate: string | null | undefined; dateMode?: string | null; dateMonths?: readonly string[] | null }): string | null {
  if (opts.eventDate || opts.dateMode !== 'months') return null;
  const latest = (opts.dateMonths ?? []).map((m) => m.slice(0, 10)).sort().at(-1);
  return latest ? lastPossibleEventDay(latest, 'month') : null;
}

/** The columns every caller of {@link guestCaptureGate} must select. */
export const GUEST_CAPTURE_GATE_COLUMNS =
  'event_date, event_date_precision, event_end_date, papic_guest_capture_early, papic_window_start, papic_window_end, date_mode, date_months' as const;
