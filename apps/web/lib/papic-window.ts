/**
 * apps/web/lib/papic-window.ts
 *
 * The Papic CAPTURE WINDOW (owner 2026-06-26 ·
 * migration 20270305885232_papic_capture_window_per_event).
 *
 * The couple picks a window for their event's Papic — a START (day + time) and
 * an END (day; the time is auto-set to end-of-day). That single window sets how
 * long the cameras can SHOOT — paparazzi_seats.valid_from / valid_until are
 * stamped to it and capture is gated to it.
 *
 * ⚠ The window is NOT a price input. Papic is FLAT per camera (2026-07-22 naming
 * lock · migration 20270830568357): the charge is `cameras × rate`, no per-day
 * multiplier — matching /pricing's former estimator (_papic-estimator.tsx, deleted 2026-10-25). `days` (the calendar-
 * inclusive span, ≥ 1) is surfaced for the seat window + labels only. The old
 * `cameras × rate/day × DAYS` bill engine was retired with the flat rename.
 *
 * Event-type rules (owner 2026-06-26):
 *   • travel  — free range: day 1 → end date of the trip (both picked).
 *   • else    — anchored to events.event_date: the window must COVER the event
 *               day and may extend BEFORE it but never past it (the last DAY is
 *               pinned to event_date; only the start moves earlier). Weddings
 *               are the canonical single-day case.
 *
 * ⏰ AND CAPTURE RUNS TWELVE HOURS PAST THAT LAST DAY (owner 2026-09-22). The
 * last day is still the last day — `days`, the price labels and the picker all
 * count the days the couple picked — but the shutter keeps working until
 * 11:59:59 the next morning, Manila. See PAPIC_CAPTURE_GRACE_HOURS. This
 * header used to say the window "never extends AFTER" the event date and that
 * is now only true of the DAY, not of the shutter.
 *
 * 📅 THE EVENT'S DAY MOVES, THE CAMERAS MOVE WITH IT. A seat keeps the window it was made with, so nobody compares a
 * seat's own dates with the clock directly: every door asks `seatWindowNow`, which also counts the event's date as it is
 * today. A month or a year (no day chosen yet) closes after the last day it can still be.
 *
 * PURE + unit-testable. No DB, no I/O. Day boundaries are Asia/Manila — the
 * PH-first audience — and PH has no DST, so a fixed +08:00 offset is exact.
 */

import { knownEventDay, lastPossibleEventDay } from './event-date-words';

/** Asia/Manila is UTC+8 year-round (no DST) — a fixed offset is exact. */
export const PAPIC_TZ_OFFSET = '+08:00';

/**
 * How early a camera may start shooting, relative to the event date.
 *
 * 🔒 OWNER RULE, 2026-08-07, settled across three messages in one sitting:
 *   1. *"they can start taking photo up to 5 months before the main event"*
 *   2. *"let them use the papic service up to 6 months away from the event"*  ← FINAL
 *   3. *"still preserve 3 months all their photos in high res before we compress it"*
 *
 * 🔑 SIX IS NOT DERIVED FROM RETENTION, AND MUST NOT BE. The first version of
 * this constant computed `5 = 6 months retention − 1 month post-event`, which
 * looked elegant and quietly made the capture window a hostage of the retention
 * window. The owner then set capture to a flat six months. At six months out the
 * first-capture clock runs out ON THE WEDDING DAY — so if capture were still
 * derived, the arithmetic would now "prove" the promise is zero days.
 *
 * It is not zero, because the promise was never carried by this number:
 *
 *   originals are dropped at   GREATEST( first_capture + 6 months,
 *                                        event_date    + 3 months )
 *
 * — a GREATEST in SQL (migration 20271102113000), not a subtraction here. The
 * SECOND term is what preserves the photos after the day, and it holds no matter
 * how early shooting began. Shoot from six months out and the originals live
 * three months past the wedding; shoot on the day itself and they live six.
 * Those are two independent promises, and this file owns only the first.
 *
 * ⚠ THE RULE WAS NEVER IN THE CODE AT ALL. The default window was a SINGLE DAY —
 * the event day, midnight to midnight — so a couple who never opened the window
 * picker got a camera that refused every shot until the wedding morning. The
 * engagement shoot, the fittings, the week before: all rejected. That default is
 * what stamped `valid_from = valid_until` onto six of the thirteen seats in
 * production, including both seats anyone had ever claimed.
 */
export const PAPIC_CAPTURE_MONTHS_BEFORE = 6;

/**
 * The earliest date a camera may shoot for an event on `eventDate`.
 * Calendar months, not 183 days — "6 months before 12 December" is 12 June.
 */
export function earliestCaptureDate(eventDate: string): string {
  const [y, m, d] = eventDate.split('-').map(Number);
  // Day 1 of the target month, then clamp the day to that month's length so
  // 31 March − 6 months lands on 30 September, and 31 August − 6 months on 28/29 Feb.
  const target = new Date(Date.UTC(y!, m! - 1 - PAPIC_CAPTURE_MONTHS_BEFORE, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  const day = Math.min(d!, lastDay);
  const mm = String(target.getUTCMonth() + 1).padStart(2, '0');
  return `${target.getUTCFullYear()}-${mm}-${String(day).padStart(2, '0')}`;
}

/**
 * 📅 THE SIX-MONTH FLOOR: the ONE resolver for "may any Papic camera shoot yet?" (owner 13 Dec 2026, verbatim:
 * *"Papic can only run 6 months before the target event date as a bundle. So they can shoot up to 6 months before the
 * event. Anything before that, they can add it manually: any photos or preparations prior the 6 months."*).
 *
 * The floor is 00:00 Manila on {@link earliestCaptureDate}. It bounds EVERY camera: the guests' (also with the host's
 * "On — everyone, now" switch, `guestCaptureGate`), a chapter that opens before the day (`chapterGate` in the guest
 * lane), and every stored window start (`resolveStoredWindow` clamps to it, so a seat is never stamped earlier).
 * It never bounds a file a host ADDS BY HAND (`seatWindowRefusal`): that is the ruling's "add it manually".
 *
 * null when the event has no readable date. Callers fail OPEN there, as the gates already do: no date, no floor.
 */
export function papicCaptureFloor(eventDate: string | null | undefined): { day: string; startMs: number } | null {
  const anchor = manilaDate(eventDate ?? null);
  if (!isValidDateStr(anchor)) return null;
  const day = earliestCaptureDate(anchor);
  const startMs = Date.parse(`${day}T00:00:00${PAPIC_TZ_OFFSET}`);
  return Number.isFinite(startMs) ? { day, startMs } : null;
}

/**
 * 🗓 THE MONTHS THE HOSTS CONSIDER, WHILE NO DATE IS KEPT (`date_mode` 'months' + `date_months`): the first day of the
 * earliest and the last day of the latest, by the rule a month kept in `event_date` has. The six-month floor counts from
 * the first, the cameras close after the last. null = a date is kept, or no months are picked.
 */
export function papicMonthsSpan(e: {
  eventDate: string | null | undefined;
  dateMode?: string | null;
  dateMonths?: readonly string[] | null;
}): { first: string; last: string } | null {
  if (e.eventDate || e.dateMode !== 'months') return null;
  const months = (e.dateMonths ?? []).map((m) => m.slice(0, 10)).filter(isValidDateStr).sort();
  const last = lastPossibleEventDay(months.at(-1), 'month');
  return months[0] && last ? { first: months[0], last } : null;
}

/** True when `atMs` falls before the floor. False when there is no floor (no date: fail open). */
export function beforePapicFloor(eventDate: string | null | undefined, atMs: number): boolean {
  const floor = papicCaptureFloor(eventDate);
  return floor !== null && atMs < floor.startMs;
}

/**
 * A seat's window, as a refusal code for one shot, or null to let it through. The upload route's presign and the
 * record step (`recordSeatCapture`) both ask THIS, so the two can never disagree.
 *
 * 📤 A file the host ADDS BY HAND (`papicSeatCaptureSource` other than 'camera') is not held back by the window's START: the
 * owner's ruling sends older photos and preparations to Memories, and the Uploads camera's `valid_from` IS the floor.
 * The window's END still closes it, exactly as before.
 */
export function seatWindowRefusal(
  state: 'open' | 'not_started' | 'closed',
  /** `PapicCaptureSource` — 'camera' is a live shot; anything else ('upload', 'countdown') was added by hand. */
  source: 'camera' | 'upload' | 'countdown',
): 'capture_not_started' | 'capture_window_closed' | null {
  if (state === 'closed') return 'capture_window_closed';
  if (state === 'not_started') return source === 'camera' ? 'capture_not_started' : null;
  return null;
}

/** Travel is the only multi-day-by-default type; everything else anchors to event_date. */
export function isTravelEventType(eventType: string | null | undefined): boolean {
  return String(eventType ?? '').toLowerCase() === 'travel';
}

/** Normalize a date-ish value ('YYYY-MM-DD' or full ISO) to the Manila calendar date. */
export function manilaDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const s = String(value);
  // A bare 'YYYY-MM-DD' is already a calendar date — keep it verbatim.
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const t = Date.parse(s);
  if (!Number.isFinite(t)) return null;
  // 'en-CA' formats as YYYY-MM-DD; the timeZone pins the day boundary to Manila.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(
    new Date(t),
  );
}

function isValidDateStr(s: string | null | undefined): s is string {
  return !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(`${s}T00:00:00Z`));
}

function normalizeTime(time: string | null | undefined): string {
  const s = String(time ?? '').trim();
  const m = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (!m) return '00:00';
  const h = Math.min(23, Math.max(0, Number(m[1])));
  const min = Math.min(59, Math.max(0, Number(m[2])));
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** Manila wall-clock start as a timestamptz ISO (with the fixed +08:00 offset). */
export function manilaStartIso(dateStr: string, timeStr: string): string {
  return `${dateStr}T${normalizeTime(timeStr)}:00${PAPIC_TZ_OFFSET}`;
}

/** End-of-day Manila (23:59:59) for a calendar date as a timestamptz ISO. */
export function manilaEndOfDayIso(dateStr: string): string {
  return `${dateStr}T23:59:59${PAPIC_TZ_OFFSET}`;
}

/**
 * HOW LONG THE CAMERAS KEEP SHOOTING AFTER THE CELEBRATION'S LAST DAY ENDS.
 *
 * 🔒 OWNER RULE, 2026-09-22, settled in two messages in one sitting:
 *   1. *"okay, we give them until lunch the next day."*
 *   2. *"just do 12 hours after the event ends."*
 *
 * 🔑 THOSE ARE ONE RULE, AND THAT IS WHAT MADE IT BUILDABLE WITHOUT ASKING A
 * COUPLE ANYTHING. `events` stores `event_date` / `event_end_date` as DATE
 * columns and holds no clock time for an event anywhere — the only `time`
 * columns on the table are the partners' birth times, and no run-of-show table
 * carries times either (both measured 2026-09-22). So "when their event ends"
 * can only mean the end of the event's calendar day, 23:59:59 Manila. Twelve
 * hours past that is 11:59:59 the next morning, which IS lunch the next day.
 *
 * ⚠ DO NOT ADD AN EVENT END-TIME FIELD TO MAKE THIS MORE PRECISE. Considered
 * and rejected: it puts a new required question in front of every couple to buy
 * accuracy nobody asked for, and `event_end_date` is NULL on all 11 live events
 * — a second optional field would be null too and would fall back here anyway.
 *
 * ⚠ AND IT IS A TAIL ON CAPTURE, NOT A LONGER CELEBRATION. `days` — the
 * calendar-inclusive span on every price label and order description — still
 * counts the days the couple picked. A wedding is one day of capture that runs
 * until noon the next morning, not two days.
 */
export const PAPIC_CAPTURE_GRACE_HOURS = 12;

const HOUR_MS = 3_600_000;

/**
 * THE ONE PLACE THE CAMERAS' CLOSING INSTANT IS DECIDED.
 *
 * Takes the last calendar day of the window (Manila) and returns the instant
 * capture stops — the end of that day plus {@link PAPIC_CAPTURE_GRACE_HOURS}.
 *
 * 🔑 EVERY GATE AND EVERY SCREEN COMES THROUGH HERE. `resolvePapicWindow` and
 * `resolveStoredWindow` stamp its answer into `events.papic_window_end` and
 * `paparazzi_seats.valid_until`; `guestCaptureGate` closes on it; the picker
 * and the settings row print it through `formatCaptureCloseLabel`. If the
 * screen says the new instant and a gate keeps the old one, this build has made
 * things worse than before it started — so there is exactly one term.
 */
export function manilaCaptureCloseIso(dateStr: string): string {
  const endOfDay = manilaEndOfDayIso(dateStr);
  const dayMs = Date.parse(endOfDay);
  // ⚠ NEVER THROW ON THE WAY TO A GATE. `new Date(NaN).toISOString()` raises a
  // RangeError, and this is called from the guest capture gate — an exception
  // there is a refusal that does not even look like one. An unparseable day
  // returns the string it was given, which every reader treats as "no bound"
  // and fails OPEN, the posture the rest of this module already takes.
  if (!Number.isFinite(dayMs)) return endOfDay;
  const closeMs = dayMs + PAPIC_CAPTURE_GRACE_HOURS * HOUR_MS;
  // Shift into the Manila wall clock, then re-attach the fixed offset. Derived
  // from the constant on purpose: hard-coding "the next day at 11:59:59" would
  // still read correctly and would no longer be the owner's number.
  const wall = new Date(closeMs + 8 * HOUR_MS).toISOString();
  return `${wall.slice(0, 10)}T${wall.slice(11, 19)}${PAPIC_TZ_OFFSET}`;
}

/**
 * The inverse: the last calendar day the couple PICKED, recovered from a stored
 * close instant. Used for `days`, for the date range on labels, and to seed the
 * picker — all of which must keep talking about the chosen days.
 *
 * 🔑 CORRECT FOR BOTH SHAPES, DELIBERATELY. A window stored before the grace
 * shipped holds `D 23:59:59` and one stored after holds `D+1 11:59:59`; minus
 * twelve hours those are `D 11:59:59` and `D 23:59:59`, and both are day D. So
 * a label never jumps a day on an event whose row the migration has not reached.
 */
export function captureCloseEndDate(closeIso: string | null | undefined): string | null {
  if (!closeIso) return null;
  const t = Date.parse(String(closeIso));
  if (!Number.isFinite(t)) return manilaDate(closeIso);
  return manilaDate(new Date(t - PAPIC_CAPTURE_GRACE_HOURS * HOUR_MS).toISOString());
}

/**
 * The instant a stored `valid_until` closes the shutter.
 *
 * 🔑 TWO SHAPES, AND THE DIFFERENCE IS THE WHOLE POINT. Since migration
 * 20271238778987, `paparazzi_seats.valid_until` is a **timestamptz** holding the exact closing
 * instant (`manilaCaptureCloseIso` wrote it), so it is honoured verbatim — that
 * is how the twelve-hour tail reaches the gate at all.
 *
 * A bare `YYYY-MM-DD` keeps its ORIGINAL meaning, the whole Manila day. It is
 * not given the tail, and that is deliberate rather than an oversight: a bare
 * date is a row the widening did not reach, and silently re-reading old values
 * under a new rule is how a window changes meaning without anyone deciding it.
 * The migration moves every real row; this branch only has to not lie.
 */
function captureEndMs(validUntil: string | null | undefined): number {
  if (!validUntil) return NaN;
  const s = String(validUntil);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return Date.parse(`${s}T23:59:59.999${PAPIC_TZ_OFFSET}`);
  }
  // A full timestamp carries its own offset — parse it as written.
  return Date.parse(s);
}

/**
 * Is a camera's capture window open right now?
 *
 * 🚨 THE BUG THIS EXISTS TO KILL. `paparazzi_seats.valid_from` / `valid_until`
 * are **DATE** columns, so PostgREST hands back `"2026-09-19"`. Both call sites
 * used to do `Date.parse(vf)` — which is midnight **UTC**, i.e. 08:00 Manila —
 * and compare it to `Date.now()`. A one-day window stamps the SAME date into
 * both columns, so start and end collapsed onto the SAME INSTANT: the window was
 * open for about one millisecond, once, at 8 AM on the event day.
 *
 * Measured in prod 2026-08-07: SIX of thirteen seats carried
 * `valid_from = valid_until`, and **both seats anyone had ever claimed were in
 * that set**. Every shutter tap either of those photographers made was refused.
 * That is the whole reason `papic_photos` had zero rows.
 *
 * A DATE means a whole Manila DAY: from 00:00:00 to 23:59:59.999 at +08:00.
 *
 * ⏰ `valid_until` IS NO LONGER A DATE. It was widened to timestamptz so it can
 * hold the owner's twelve-hour tail (11:59:59 the morning after the last day) —
 * a DATE column cannot express 11:59am, and this function reads a bare date as
 * a whole day on purpose, so stamping `last day + 1` would have granted the
 * WHOLE next day instead. `valid_from` stays a DATE, also on purpose: widening
 * it would suddenly honour the start TIME that has always been truncated to
 * midnight, and a camera that opens at 2 PM instead of 00:00 REFUSES shots that
 * work today. See captureEndMs for how the two shapes are read.
 *
 * ⚠ TEST THIS UNDER Asia/Manila. In UTC the start bound looks correct — midnight
 * UTC really is the start of that UTC day — so a UTC-only suite is blind to it,
 * which is exactly how it shipped.
 *
 * Fails OPEN on null/absent/unparseable bounds: a legacy seat with no window
 * must never be bricked by this check.
 */
export function captureWindowState(
  validFrom: string | null | undefined,
  validUntil: string | null | undefined,
  nowMs: number = Date.now(),
): 'open' | 'not_started' | 'closed' {
  const startMs = validFrom ? Date.parse(`${validFrom}T00:00:00${PAPIC_TZ_OFFSET}`) : NaN;
  const endMs = captureEndMs(validUntil);
  if (Number.isFinite(startMs) && nowMs < startMs) return 'not_started';
  if (Number.isFinite(endMs) && nowMs > endMs) return 'closed';
  return 'open';
}

/** Calendar-inclusive day count between two YYYY-MM-DD dates (≥ 1). Mon→Fri = 5. */
export function inclusiveDays(
  startDate: string | null | undefined,
  endDate: string | null | undefined,
): number {
  if (!isValidDateStr(startDate) || !isValidDateStr(endDate)) return 1;
  const a = Date.parse(`${startDate}T00:00:00Z`);
  const b = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 1;
  const diff = Math.round((b - a) / 86_400_000) + 1;
  return Math.max(1, diff);
}

export type ResolvedPapicWindow = {
  startIso: string;
  endIso: string;
  /** calendar-inclusive, ≥ 1 */
  days: number;
  startDate: string;
  endDate: string;
};

export type PapicWindowError =
  | 'missing_start'
  | 'missing_event_date'
  | 'start_after_end'
  | 'end_after_event_date'
  /** Start earlier than PAPIC_CAPTURE_MONTHS_BEFORE months before the event. */
  | 'start_too_early';

export type PapicWindowResult =
  | { ok: true; window: ResolvedPapicWindow }
  | { ok: false; error: PapicWindowError };

export type PapicWindowInput = {
  eventType: string | null | undefined;
  /** the anchor for non-travel events ('YYYY-MM-DD' or ISO) */
  eventDate: string | null | undefined;
  /** `events.event_date_precision` — with only a month or a year the end is its last possible day. */
  eventDatePrecision: string | null | undefined;
  /** `events.event_end_date` — a celebration over several days ends on its last one. */
  eventEndDate: string | null | undefined;
  /** picked start day 'YYYY-MM-DD' */
  startDate: string | null | undefined;
  /** picked start time 'HH:MM' (24h); defaults to 00:00 */
  startTime?: string | null;
  /** picked end day 'YYYY-MM-DD' — used for travel; ignored (pinned to event_date) otherwise */
  endDate?: string | null;
};

/**
 * Resolve the couple's picks into a concrete window, applying the event-type
 * rules. The END time is always auto-set (end-of-day Manila) — the couple only
 * ever picks an end DAY (and for non-travel events not even that — it's pinned).
 */
export function resolvePapicWindow(input: PapicWindowInput): PapicWindowResult {
  const startDate = input.startDate ?? null;
  if (!isValidDateStr(startDate)) return { ok: false, error: 'missing_start' };

  if (isTravelEventType(input.eventType)) {
    // Travel: free range, both ends picked. Day 1 → end of trip.
    const endDate = isValidDateStr(input.endDate ?? null)
      ? (input.endDate as string)
      : startDate; // a single-day trip is allowed
    if (Date.parse(`${endDate}T00:00:00Z`) < Date.parse(`${startDate}T00:00:00Z`)) {
      return { ok: false, error: 'start_after_end' };
    }
    return {
      ok: true,
      window: {
        // A trip's last day gets the same twelve hours as a wedding day — one
        // rule for every event type, so nobody has to remember an exception.
        startIso: manilaStartIso(startDate, input.startTime ?? '00:00'),
        endIso: manilaCaptureCloseIso(endDate),
        days: inclusiveDays(startDate, endDate),
        startDate,
        endDate,
      },
    };
  }

  // Anchored types (wedding + all others): the end is PINNED to event_date — the
  // window covers the event day and may extend before it, never after.
  const anchor = manilaDate(input.eventDate);
  if (!isValidDateStr(anchor)) return { ok: false, error: 'missing_event_date' };
  if (Date.parse(`${startDate}T00:00:00Z`) > Date.parse(`${anchor}T00:00:00Z`)) {
    // Starting after the event day can't cover it.
    return { ok: false, error: 'end_after_event_date' };
  }
  // And no earlier than the owner's allowance (5 calendar months before).
  if (Date.parse(`${startDate}T00:00:00Z`) < Date.parse(`${earliestCaptureDate(anchor)}T00:00:00Z`)) {
    return { ok: false, error: 'start_too_early' };
  }
  const lastDay = papicLastDay(input) ?? anchor;
  return {
    ok: true,
    window: {
      startIso: manilaStartIso(startDate, input.startTime ?? '00:00'),
      endIso: manilaCaptureCloseIso(lastDay),
      days: inclusiveDays(startDate, lastDay),
      startDate,
      endDate: lastDay,
    },
  };
}

export type StoredWindow = {
  /** paparazzi_seats validity window + the multiplier for pricing */
  startIso: string | null;
  /** The instant capture STOPS — the last day's end plus the owner's twelve hours. */
  endIso: string | null;
  /** False while only a month or a year is picked (or nothing): `endDate` is then the last day it can still be. */
  dayKnown: boolean;
  days: number;
  /** The first calendar day of the window, Manila. */
  startDate: string | null;
  /**
   * The LAST calendar day the couple picked, Manila — not the day `endIso`
   * falls on, which is the morning after.
   *
   * 🔑 CARRIED RATHER THAN RE-DERIVED. Every label was built by running
   * `manilaDate(endIso)`, and the moment `endIso` moved past midnight that
   * turned a one-day wedding into "Dec 20 – Dec 21 · 2 days" on the price tile,
   * the order description and the settings row at once. The chosen days and the
   * closing instant are two different facts now; this is the first one.
   */
  endDate: string | null;
};

/**
 * Read a stored window (events.papic_window_start/end) into the shape the
 * pricing + provisioning paths need. Falls back to the legacy single-day
 * behaviour (anchored to event_date) when no window is set, so every existing
 * event keeps working unchanged.
 *
 * 📅 THE START IS THE HOSTS', THE END IS THE EVENT'S. The hosts pick when the cameras open; the end was set to the event
 * day at that moment, and the day may have moved since. So the close is the later of the stored one and the event's own
 * (never earlier than what was saved), and a start that now lies after the event day opens on the day itself.
 */
export function resolveStoredWindow(args: {
  windowStart: string | null | undefined;
  windowEnd: string | null | undefined;
  eventDate: string | null | undefined;
  /** `events.event_date_precision`. */
  eventDatePrecision: string | null | undefined;
  /** `events.event_end_date`. */
  eventEndDate: string | null | undefined;
  /** `events.event_type` — a trip's hosts choose their start freely, on any day of the trip. */
  eventType: string | null | undefined;
}): StoredWindow {
  const { windowStart, windowEnd, eventDate, eventDatePrecision } = args;
  const firstDay = manilaDate(eventDate);
  const lastDay = papicLastDay(args);
  const dayKnown = knownEventDay(firstDay, eventDatePrecision) !== null;
  if (windowStart && windowEnd) {
    // ⚠ THE END DAY IS RECOVERED, NEVER READ OFF `windowEnd`. A stored close
    // instant sits on the MORNING AFTER the last day, so `manilaDate(windowEnd)`
    // would add a phantom day to `days` and to every label built from it.
    // 📅 THE SIX-MONTH FLOOR (owner 13 Dec 2026): a stored start earlier than the floor — the event date moved later
    // after the window was picked, or a row written before the picker refused it — reads AS the floor. No seat is
    // ever stamped from an earlier instant.
    const floor = papicCaptureFloor(eventDate);
    const storedStartMs = Date.parse(windowStart);
    const storedStartDay = manilaDate(windowStart);
    const endIso = laterClose(windowEnd, lastDay ? manilaCaptureCloseIso(lastDay) : null);
    const endDay = captureCloseEndDate(endIso);
    // A start after the event's own day can only come from a day that has moved in front of it: the picker never saves one.
    // A trip's picker does (a trip from the 1st, its cameras from the 2nd), so there only a start after the trip's LAST day
    // has been left behind. Without an end date the trip's length is the one the hosts saved here.
    const mayStartUntil = isTravelEventType(args.eventType) ? (isValidDateStr(manilaDate(args.eventEndDate)) ? lastDay : endDay) : firstDay;
    const startIso =
      floor && Number.isFinite(storedStartMs) && storedStartMs < floor.startMs
        ? manilaStartIso(floor.day, '00:00')
        : isValidDateStr(firstDay) && mayStartUntil && storedStartDay && storedStartDay > mayStartUntil
          ? manilaStartIso(firstDay, '00:00')
          : windowStart;
    const startDay = manilaDate(startIso);
    return {
      startIso,
      endIso,
      dayKnown,
      days: inclusiveDays(startDay, endDay),
      startDate: startDay,
      endDate: endDay,
    };
  }
  // DEFAULT WINDOW — the owner's rule, not a single day.
  //
  // ⚠ THIS USED TO RETURN A ONE-DAY WINDOW anchored to the event date, labelled
  // "legacy single-day fallback". It is not a legacy path: it is what EVERY
  // event gets until someone opens the window picker, and it made the camera
  // refuse every shot except on the wedding day itself. Six of thirteen prod
  // seats were stamped from it.
  //
  // A camera may shoot from PAPIC_CAPTURE_MONTHS_BEFORE months before the event
  // through the end of the event day.
  if (isValidDateStr(firstDay) && lastDay) {
    const start = earliestCaptureDate(firstDay);
    return {
      startIso: manilaStartIso(start, '00:00'),
      endIso: manilaCaptureCloseIso(lastDay),
      dayKnown,
      days: inclusiveDays(start, lastDay),
      startDate: start,
      endDate: lastDay,
    };
  }
  return { startIso: null, endIso: null, dayKnown, days: 1, startDate: null, endDate: null };
}

/**
 * The last day the cameras follow: the last day the event can still be, or its end date when that is later (a celebration
 * over several days). `days` prices nothing — Papic is flat — so a longer window only lets the cameras shoot on.
 */
export function papicLastDay(e: { eventDate: string | null | undefined; eventDatePrecision: string | null | undefined; eventEndDate: string | null | undefined }): string | null {
  const last = lastPossibleEventDay(manilaDate(e.eventDate), e.eventDatePrecision);
  const end = manilaDate(e.eventEndDate);
  return last && isValidDateStr(end) && end > last ? end : last;
}

/** The later of two closing instants, as it was written; an unreadable one does not count. */
export function laterClose(a: string | null | undefined, b: string | null | undefined): string | null {
  const [am, bm] = [captureEndMs(a), captureEndMs(b)];
  if (!Number.isFinite(am)) return (Number.isFinite(bm) ? b : a) ?? null;
  return (Number.isFinite(bm) && bm > am ? b : a) ?? null;
}

/** The event columns `seatWindowNow` counts with. */
export type PapicWindowEvent = {
  event_type?: string | null;
  event_date?: string | null;
  event_date_precision?: string | null;
  event_end_date?: string | null;
  papic_window_start?: string | null;
  papic_window_end?: string | null;
};

/**
 * 📷 WHEN A SEAT'S CAMERA OPENS AND CLOSES, TODAY — the one answer for the shutter, the upload and the camera's page.
 *
 * `paparazzi_seats.valid_from` / `valid_until` are written when the camera is made and stay as they are when the event's
 * date moves; a camera made for the 1st would be closed on the 18th. So the event's own window counts too:
 *   · it closes at the LATER of the seat's close and the event's (`resolveStoredWindow`);
 *   · it opens at the EARLIER of the two. A start the hosts chose stays theirs: saving it writes it on every seat, and it is
 *     the event's own start here too, unless the day has moved in front of it.
 * It only ever opens wider than the seat's own dates. Those dates never mean "taken away": a camera is taken away with
 * `revoked_at`, an unpaid one is refused by its order, a put-away event by its own switch, and each door asks those.
 * A bound the seat does not have stays absent (open), as before.
 */
export function seatWindowNow(
  seat: { validFrom: string | null | undefined; validUntil: string | null | undefined },
  event: PapicWindowEvent | null | undefined,
): { validFrom: string | null; validUntil: string | null } {
  const validFrom = seat.validFrom ?? null;
  const validUntil = seat.validUntil ?? null;
  if (!event) return { validFrom, validUntil };
  const now = resolveStoredWindow({
    windowStart: event.papic_window_start,
    windowEnd: event.papic_window_end,
    eventDate: event.event_date,
    eventDatePrecision: event.event_date_precision,
    eventEndDate: event.event_end_date,
    eventType: event.event_type,
  });
  return {
    validFrom: validFrom && now.startDate && now.startDate < validFrom ? now.startDate : validFrom,
    validUntil: validUntil ? laterClose(validUntil, now.endIso) : null,
  };
}

/** Short human summary of a window for order descriptions / UI, e.g. "Jun 12–14 · 3 days". */
export function formatWindowSummary(
  startDate: string | null | undefined,
  endDate: string | null | undefined,
): string {
  const s = manilaDate(startDate);
  const e = manilaDate(endDate);
  if (!s) return '';
  const days = inclusiveDays(s, e ?? s);
  const fmt = (d: string) =>
    new Intl.DateTimeFormat('en-PH', {
      timeZone: 'Asia/Manila',
      month: 'short',
      day: 'numeric',
    }).format(new Date(`${d}T12:00:00${PAPIC_TZ_OFFSET}`));
  const span = !e || e === s ? fmt(s) : `${fmt(s)} – ${fmt(e)}`;
  return `${span} · ${days} day${days === 1 ? '' : 's'}`;
}

/**
 * A single Manila calendar date as a short human string, e.g. "Sep 19" — for
 * a refusal sentence that names WHEN a camera opens, not just THAT it's shut.
 * null on an empty/unparseable input (the caller falls back to date-less copy).
 */
export function formatManilaDate(value: string | null | undefined): string | null {
  const d = manilaDate(value);
  if (!d) return null;
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
  }).format(new Date(`${d}T12:00:00${PAPIC_TZ_OFFSET}`));
}

/**
 * When the cameras stop, written for a couple: e.g. "Sep 20, 11:59 AM".
 *
 * 🔑 FORMATS THE GATE'S OWN NUMBER. It takes the stored close instant — the
 * same string `captureWindowState` compares against — rather than re-deriving
 * "the end day plus twelve hours" for the screen. A screen that computes the
 * rule a second time is a second decider, and the failure it produces is the
 * one this build exists inside: the page promising a shutter that is already
 * shut. null on an empty/unparseable instant, so the caller falls back to
 * date-less copy instead of printing "Invalid Date".
 */
export function formatCaptureCloseLabel(closeIso: string | null | undefined): string | null {
  if (!closeIso) return null;
  const t = Date.parse(String(closeIso));
  if (!Number.isFinite(t)) return null;
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(t));
}

/**
 * A Manila calendar day IN WORDS, the way a person says it: "Saturday,
 * 12 December" — the year added only when it is not this (Manila) year.
 *
 * 📸 Owner 2026-10-13 (DECISION_LOG 📸 PAPIC TEST RESULTS): "guest dates in
 * words" — "switches on Saturday, 12 December", on the venue's clock. The
 * couple's "On from …" reads the same words, so the two can never disagree.
 * null on an empty/unparseable input; the caller says something date-less.
 */
export function formatPapicDayInWords(
  value: string | null | undefined,
  nowMs: number = Date.now(),
): string | null {
  const d = manilaDate(value);
  if (!isValidDateStr(d)) return null;
  const at = new Date(`${d}T12:00:00${PAPIC_TZ_OFFSET}`);
  const thisYear = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric' }).format(new Date(nowMs));
  // Built from parts: the en-GB pattern drops its comma when the year is left
  // out ("Saturday 12 December"), and the owner's words carry one.
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Manila',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).formatToParts(at);
  const part = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? '';
  const year = part('year');
  return `${part('weekday')}, ${part('day')} ${part('month')}${year === thisYear ? '' : ` ${year}`}`;
}
