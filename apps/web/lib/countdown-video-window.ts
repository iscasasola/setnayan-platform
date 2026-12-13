/**
 * apps/web/lib/countdown-video-window.ts — ⏳ WHEN THE EVENT ULTRA COUNTDOWN VIDEO IS OPEN, AND HOW LONG ITS FILE IS KEPT
 * (owner, planning session 7 Dec 2026, FINAL):
 *
 *   · it opens to the couple ONE CALENDAR MONTH before the event date, Manila time, and follows the date if it moves;
 *     before then the page says when it opens;
 *   · the finished file is kept ONLY UNTIL THE EVENT DAY — deleted once the event day ends (Manila), following date moves.
 *
 * Pure: every answer is a function of the event's stored date and "today in Manila" (`manilaTodayISO`), never a stored
 * deadline — so a moved date moves both lines with no job to re-run and nothing to drift.
 *
 * 🧮 BUILDER'S CALL — "the event day" for a several-day event is its LAST day (`event_end_date` when it is later than
 * `event_date`): a file deleted after day one of a two-day celebration could leave the reception's screen empty.
 * For the usual one-day event the two are the same.
 */

/** A stored day, `YYYY-MM-DD`, or null when it is not one. */
function ymd(v: string | null | undefined): { y: number; m: number; d: number } | null {
  const hit = /^(\d{4})-(\d{2})-(\d{2})/.exec(v ?? '');
  if (!hit) return null;
  const y = Number(hit[1]);
  const m = Number(hit[2]);
  const d = Number(hit[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m, d };
}

const pad = (n: number) => String(n).padStart(2, '0');
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/**
 * One calendar month before `eventDate`: the same day number a month earlier, clamped to that month's last day
 * (31 Mar → 28 Feb, 29 Feb in a leap year). Null for a date that is not a day.
 */
export function countdownVideoOpensOn(eventDate: string | null | undefined): string | null {
  const day = ymd(eventDate);
  if (!day) return null;
  const y = day.m === 1 ? day.y - 1 : day.y;
  const m = day.m === 1 ? 12 : day.m - 1;
  return `${y}-${pad(m)}-${pad(Math.min(day.d, daysIn(y, m)))}`;
}

/** The event's last day — `event_end_date` when it is a later day, else `event_date`. */
export function countdownVideoLastDay(eventDate: string | null | undefined, eventEndDate?: string | null): string | null {
  const start = ymd(eventDate) ? eventDate!.slice(0, 10) : null;
  if (!start) return null;
  const end = ymd(eventEndDate) ? eventEndDate!.slice(0, 10) : null;
  return end && end > start ? end : start;
}

export type CountdownWindow =
  /** The event has no settled DAY yet (a year or a month only): nothing to count down to. */
  | { state: 'no-date' }
  /** Before one month out — the page says when it opens. */
  | { state: 'not-yet'; opensOn: string; lastDay: string }
  /** Open: the couple can pick photos, make and send the file. */
  | { state: 'open'; opensOn: string; lastDay: string }
  /** The event day has ended: the file is gone (or going) and nothing new is made. */
  | { state: 'ended'; opensOn: string; lastDay: string };

/**
 * Where the event stands today. `precision` is `events.event_date_precision`: only a `'day'` date is a real date (the
 * house rule every countdown follows, `lib/event-date-precision-scan.test.ts`). `today` is Manila's `YYYY-MM-DD`.
 */
export function countdownVideoWindow(input: {
  eventDate: string | null | undefined;
  eventEndDate?: string | null;
  precision: string | null | undefined;
  today: string;
}): CountdownWindow {
  if (input.precision !== 'day') return { state: 'no-date' };
  const opensOn = countdownVideoOpensOn(input.eventDate);
  const lastDay = countdownVideoLastDay(input.eventDate, input.eventEndDate);
  if (!opensOn || !lastDay) return { state: 'no-date' };
  if (input.today > lastDay) return { state: 'ended', opensOn, lastDay };
  if (input.today < opensOn) return { state: 'not-yet', opensOn, lastDay };
  return { state: 'open', opensOn, lastDay };
}

/**
 * Is the finished file past its keep? True once the event's last day has ended in Manila — the line the deletion
 * sweep and every download door share, so a link can never outlive the file it points at. ALSO true when the date is
 * no longer a set day (a month or a year only, or cleared): there is no day to keep it until, so it is CLOSED — the
 * supplier door refuses and the sweep deletes it (controller review of #8846, 9 Dec 2026; was "kept", which kept a
 * file and an open supplier link forever). The couple sets a day again and makes it again.
 */
export function countdownVideoFileExpired(input: {
  eventDate: string | null | undefined;
  eventEndDate?: string | null;
  precision: string | null | undefined;
  today: string;
}): boolean {
  const state = countdownVideoWindow(input).state;
  return state === 'ended' || state === 'no-date';
}
