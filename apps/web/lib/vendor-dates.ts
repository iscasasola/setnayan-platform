/**
 * vendor-dates.ts — CUSTOMERS › DATES, DECIDED ONCE, PURELY (S-PR3; corpus `SUPPLIER_DASHBOARD_REDESIGN_2026-10-08_fable.md`
 * § 2 "one month grid (booked · holding · blocked), the day's rows under it, then three folds: Block days · Waitlist ·
 * Capacity"; prototype frames 04 · 29 · 35; control templates round 2, kind 31 "Calendar days with several states").
 *
 * The month's facts come from the ONE shipped derivation, `buildCustomerCalendarMonth` (`lib/vendor-customers.ts`) —
 * this file never re-counts a booking. It only says how a day is SHOWN (kind 31: a green dot Booked, an amber dot
 * Holding, a hatched square Blocked, bold when full) and which rows the picked day lists.
 *
 * 🔑 THE MEANINGS, IN THE PLAIN WORDS ADOPTED 2026-10-14 (owner ✅ "APPROVE": calendar → Schedule · holding →
 * Asking · block days → Not available · an outside booking gets its OWN dot):
 *   Booked here   (green dot) — a Setnayan booking takes a seat that day (`setnayanConsumed > 0`).
 *   Outside       (grey dot)  — a booking from outside takes a seat (`consumed - setnayanConsumed > 0`).
 *                               Full (its limit reached) = the number bold.
 *   Asking        (amber dot) — couples in an open conversation about an unbooked event on the day
 *                               (`inquiryCount`, from `openAsksOf`). It holds no seat; it is a question about the day.
 *                               The waiting list is NOT amber any more (prototype: Asking only) — it has its own fold.
 *   Not available (hatched)   — nothing new can be booked: an ALL-DAY closure (`blocked`, one-off or repeating) or the
 *                               shop's own hard hold (`locked`), both of which `acquire_schedule_pools` refuses on.
 *   Some hours    (top-half hatch) — a morning / afternoon / evening block (`partBlocked`): the day stays open.
 *   Approve-first (`whitelist`) is not a fourth mark: bookable with the shop's yes, so the day draws what is on it and
 *   its row says so.
 *
 * ⚖ CALENDAR TRUTH (owner 2026-10-10, P5 — kept, re-worded by the 2026-10-14 approved design): a shop with no
 * schedule says "Not set" and is never told a day is free. A shop WITH a schedule hears the day's answer the
 * prototype draws — Free · Still has room · Full · Not available (`dayAnswerOf`) — because then it is true.
 */
import type { AvailabilityStyle } from './availability-styles';
import { countBarKind, countBarOf, freeWords, fullWords, type CountBar } from './day-count-bar';
import type { CalendarDayState, CalendarDot } from './calendar-grid';
import type { CustomerCalendarDay } from './vendor-customers';
import { BOOKED_DATE_HELD_LINE } from './booking-ask-words';
import { clientScheduleDayHref } from './upcoming-schedule-door';
import { blockOnDay, DAY_PART_SHORT, DAY_PART_WORDS, repeatWords, type DayPart, type RepeatRule } from './not-available';

/** Kind 31's state for one day of the month, or null for a quiet one (drawn as a plain day). */
export function dayStateOf(
  day: Pick<CustomerCalendarDay, 'state' | 'consumed' | 'inquiryCount'> &
    Partial<Pick<CustomerCalendarDay, 'setnayanConsumed' | 'partBlocked'>>,
): CalendarDayState | null {
  if (day.state === 'blocked' || day.state === 'locked') return { blocked: true };
  const dots: CalendarDot[] = [];
  const here = day.setnayanConsumed ?? day.consumed;
  if (here > 0) dots.push('booked');
  if (day.consumed - here > 0) dots.push('outside');
  if (day.inquiryCount > 0) dots.push('asking');
  const full = day.state === 'full';
  const part = day.partBlocked === true;
  if (dots.length === 0 && !full && !part) return null;
  return { ...(dots.length > 0 ? { dots } : {}), ...(full ? { full } : {}), ...(part ? { part } : {}) };
}

/** 📅 A day with an agreed, not-yet-paid booking wears the Booked dot (F-W1-68) — added to what `dayStateOf` drew. */
export function withAgreedDot(state: CalendarDayState | null, agreed: boolean): CalendarDayState | null {
  if (!agreed) return state;
  const dots = state?.dots ?? [];
  if (dots.includes('booked')) return state;
  return { ...(state ?? {}), dots: (['booked', ...dots] as CalendarDot[]).slice(0, 3) };
}

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const LONG_WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

/** UTC parts of a civil day — a `YYYY-MM-DD` never passes through the viewer's timezone. */
function parts(day: string): { y: number; m: number; d: number; w: number } | null {
  const hit = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!hit) return null;
  const y = Number(hit[1]);
  const m = Number(hit[2]);
  const d = Number(hit[3]);
  const at = new Date(Date.UTC(y, m - 1, d));
  if (at.getUTCMonth() !== m - 1) return null;
  return { y, m, d, w: at.getUTCDay() };
}

/** Whole days from `today` to `day` (both civil days). */
export function daysFrom(today: string, day: string): number | null {
  const a = parts(today);
  const b = parts(day);
  if (!a || !b) return null;
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86_400_000);
}

/** "Today" · "Tomorrow" · "Yesterday" · '' — the one word a near day earns. */
export function nearWord(today: string, day: string): string {
  const n = daysFrom(today, day);
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : '';
}

/** The picked day's eyebrow (frame 04): "Sat 3 · Tomorrow" · "Sat 24". */
export function dayEyebrow(today: string, day: string): string {
  const p = parts(day);
  if (!p) return '';
  const near = nearWord(today, day);
  return `${WEEKDAY[p.w]} ${p.d}${near ? ` · ${near}` : ''}`;
}

/** The day sheet's title (frame 35): "Sat, Oct 3" — the year only when it is not this one. */
export function dayTitle(today: string, day: string): string {
  const p = parts(day);
  const t = parts(today);
  if (!p) return '';
  return `${WEEKDAY[p.w]}, ${MONTH[p.m - 1]} ${p.d}${t && t.y !== p.y ? `, ${p.y}` : ''}`;
}

/**
 * 🗓 "Sun 8 Nov" — a day-headed list's heading (v113 `SUN 8 NOV`, Build 2 row #43e; the CSS uppercases it). The year
 * follows only when it is not `today`'s ("Sat 2 Jan 2027"). One wording for every day heading on Clients — the list's
 * Day groups, the month's day rows and the picked day's head — so the three never disagree.
 */
export function dayHeadWords(day: string, today?: string): string {
  const p = parts(day);
  if (!p) return day;
  const t = today ? parts(today) : null;
  return `${WEEKDAY[p.w]} ${p.d} ${MONTH[p.m - 1]}${t && t.y !== p.y ? ` ${p.y}` : ''}`;
}

/** "Saturday, October 3, 2026" — what a screen reader hears for the day sheet. */
export function dayLongWords(day: string): string {
  const p = parts(day);
  if (!p) return '';
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${LONG_WEEKDAY[p.w]}, ${months[p.m - 1]} ${p.d}, ${p.y}`;
}

/** "Oct 14" · "Oct 14–15" · "Oct 30 – Nov 2" · "Dec 30, 2026 – Jan 2, 2027" — the year only when it is not this one. */
export function rangeWords(from: string, to: string, today: string): string {
  const a = parts(from);
  const b = parts(to);
  const t = parts(today);
  if (!a) return '';
  const yearOf = (p: { y: number }) => (t && t.y === p.y ? '' : `, ${p.y}`);
  if (!b || to === from) return `${MONTH[a.m - 1]} ${a.d}${yearOf(a)}`;
  if (a.y === b.y && a.m === b.m) return `${MONTH[a.m - 1]} ${a.d}–${b.d}${yearOf(a)}`;
  if (a.y === b.y) return `${MONTH[a.m - 1]} ${a.d} – ${MONTH[b.m - 1]} ${b.d}${yearOf(a)}`;
  return `${MONTH[a.m - 1]} ${a.d}, ${a.y} – ${MONTH[b.m - 1]} ${b.d}, ${b.y}`;
}

/** The day sheet's own address — the old `/calendar/[date]` route forwards here (plan § 8 gap 11). */
export function daySheetHref(day: string): string {
  return `/vendor-dashboard/customers?seg=dates&day=${day}`;
}

/* ── THE PICKED DAY'S ROWS (frame 04, under the month) ─────────────────────────────────────────────────────────── */

export type DatesBooking = {
  poolId: string;
  bookedDate: string;
  eventName: string;
  /** 🗂 The booked event (the month's own read, `PoolBookingEntry.eventId`) — a This day row opens its page. */
  eventId?: string | null;
  /**
   * 🗓 SCHEDULES HAND-IN-HAND part (b) (owner 2026-11-12): the event's hours that day ("2:00 PM – 11:00 PM"), or — for a
   * hall — only the chapter held in THAT hall ("Reception · 6:00 PM – 11:00 PM"). Absent/null = not known.
   */
  hours?: string | null;
  /** The shop's own arrive · done once the host OK'd them ("you arrive 11:30 AM · done 10:30 PM"). */
  mine?: string | null;
  /** The hours read was refused: the row keeps "Booked here" and SAYS it — "Couldn't read the hours · Try again". */
  hoursUnread?: boolean;
};
export type DatesBlock = {
  /** A closure's own id (Customers › Dates' day switch reopens a one-day closure by it). Absent = not handed over. */
  blockId?: string;
  poolId: string | null;
  source: 'manual' | 'setnayan_booking' | 'synced_calendar' | 'external_client';
  startDate: string;
  endDate: string;
  /** The shop's own words for a closure ("Masses"); '' when none. */
  label?: string | null;
  /** An outside booking's name — the shop's own record (never their contact or note). */
  clientName?: string | null;
  /** An outside booking's start time ("15:00"), when one was given. */
  clientTime?: string | null;
  /** Not available repeats + hours (2026-10-14). Absent = a one-off, all day. */
  repeat?: RepeatRule | null;
  repeatUntil?: string | null;
  dayPart?: DayPart | null;
};
export type DatesHold = { poolId: string | null; stateDate: string; dayState: 'locked' | 'whitelist' };

export type DayRowKind = 'booked' | 'outside' | 'blocked' | 'held' | 'approve' | 'asking' | 'waiting' | 'nothing';
export type DayRow = {
  key: string;
  kind: DayRowKind;
  title: string;
  line: string;
  /** A shown state (kind 11 badge) — never pressed. */
  badge: { tone: 'ok' | 'wait' | 'quiet'; word: string } | null;
  /** A part-day block's hours ("6 AM – 12 NN"), drawn as its badge; null for all day. */
  hours?: string | null;
  /** 🗓 A booked row's second line — the shop's own "you arrive · done" (two lines at 390 px, never one that wraps). */
  line2?: string | null;
  /** 🗓 A booked row whose hours could not be read — drawn with "Couldn't read the hours · Try again". */
  unread?: boolean;
  /** 🗂 A booked row's event page, through the one open path (`openClientHref`); absent = the row only picks its day. */
  href?: string | null;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Every row the picked day lists — what is booked, an outside client, a closure, the shop's own hold, the couples
 * asking and the waiting list — or the one true line when there is nothing. Scoped to the calendars on show
 * (`poolIds`); an org-wide closure or hold (`poolId` null) is on every calendar.
 */
export function dayRowsOf(
  day: string,
  input: {
    today: string;
    poolIds: ReadonlySet<string>;
    poolLabel: (poolId: string | null) => string;
    /** Draw the calendar's name on a row (only when the shop runs more than one). */
    namePools: boolean;
    bookings: readonly DatesBooking[];
    blocks: readonly DatesBlock[];
    holds: readonly DatesHold[];
    asking: number;
    /** 📅 The agreed, not-yet-paid bookings on this day (their names) — Booked, the date held once the first payment
     *  is in (owner 13 Nov 2026, F-W1-68). */
    agreed?: readonly string[];
    waiting: number;
  },
): DayRow[] {
  const { poolIds, poolLabel, namePools, today } = input;
  const onShow = (poolId: string | null) => poolId === null || poolIds.has(poolId);
  // The ONE rule (`lib/not-available.ts`): a one-off range, or a repeat from its first day.
  const covers = (b: DatesBlock) => blockOnDay(b, day);
  const rows: DayRow[] = [];

  input.bookings
    .filter((b) => b.bookedDate === day && poolIds.has(b.poolId))
    .forEach((b, i) =>
      rows.push({
        key: `booked-${i}`,
        kind: 'booked',
        title: b.eventName,
        // 🗓 The day's hours (and the calendar's name) on one line, the shop's own times on the next (part (b),
        // approved prototype: two lines, so neither wraps at 390 px) — the plain words only when no hours are known.
        line: [b.hours ?? '', namePools ? poolLabel(b.poolId) : ''].filter(Boolean).join(' · ') || 'Booked here',
        line2: b.mine ?? null,
        ...(b.hoursUnread ? { unread: true } : {}),
        // 📅 Owner 18 Nov 2026: a day's client opens their Schedule with THIS day picked.
        ...(b.eventId ? { href: clientScheduleDayHref(b.eventId, day) } : {}),
        badge: { tone: 'ok', word: 'Booked' },
      }),
    );
  input.blocks
    .filter((b) => b.source === 'external_client' && covers(b) && b.poolId !== null && poolIds.has(b.poolId))
    .sort((a, b) => (a.clientTime ?? '99').localeCompare(b.clientTime ?? '99'))
    .forEach((b, i) =>
      rows.push({
        key: `outside-${i}`,
        kind: 'outside',
        title: [b.clientTime ? clockWords(b.clientTime) : '', b.clientName?.trim() || 'Booking from outside'].filter(Boolean).join(' · '),
        line: [
          b.startDate !== b.endDate ? rangeWords(b.startDate, b.endDate, today) : 'From outside',
          namePools ? poolLabel(b.poolId) : '',
        ]
          .filter(Boolean)
          .join(' · '),
        badge: { tone: 'quiet', word: 'Outside' },
      }),
    );
  input.blocks
    .filter((b) => (b.source === 'manual' || b.source === 'synced_calendar') && covers(b) && onShow(b.poolId))
    .forEach((b, i) =>
      rows.push({
        key: `blocked-${i}`,
        kind: 'blocked',
        title: notAvailableTitle(b),
        line: [
          closureReason(b.label),
          (b.repeat ?? 'once') === 'once' ? rangeWords(b.startDate, b.endDate, today) : repeatWords(b).toLowerCase(),
          b.poolId === null ? (namePools ? 'every schedule' : '') : namePools ? poolLabel(b.poolId) : '',
        ]
          .filter(Boolean)
          .join(' · '),
        badge: null,
        hours: hoursOf(b.dayPart),
      }),
    );
  input.holds
    .filter((h) => h.stateDate === day && onShow(h.poolId))
    .forEach((h, i) =>
      rows.push({
        key: `hold-${i}`,
        kind: h.dayState === 'locked' ? 'held' : 'approve',
        title: h.dayState === 'locked' ? 'Held by you' : 'You approve each ask',
        line: h.poolId === null ? 'Every schedule' : poolLabel(h.poolId),
        badge: null,
      }),
    );
  (input.agreed ?? []).forEach((name, i) =>
    rows.push({ key: `agreed-${i}`, kind: 'booked', title: name, line: BOOKED_DATE_HELD_LINE, badge: { tone: 'ok', word: 'Booked' } }),
  );
  if (input.asking > 0) {
    rows.push({
      key: 'asking',
      kind: 'asking',
      title: `${plural(input.asking, 'couple', 'couples')} asking`,
      line: 'Asked · not booked',
      badge: { tone: 'wait', word: 'Asking' },
    });
  }
  if (input.waiting > 0) {
    rows.push({
      key: 'waiting',
      kind: 'waiting',
      title: `${plural(input.waiting, 'couple', 'couples')} on the waiting list`,
      line: 'For when a seat opens',
      badge: { tone: 'wait', word: 'Waiting' },
    });
  }
  if (rows.length === 0) {
    rows.push({ key: 'nothing', kind: 'nothing', title: 'Nothing on this day', line: '', badge: null });
  }
  return rows;
}

/** "15:00" → "3:00 PM" · "12:00" → "12:00 NN" (the prototype's clock words). */
export function clockWords(t: string): string {
  const hit = /^(\d{1,2}):(\d{2})/.exec(t);
  if (!hit) return t;
  const h = Number(hit[1]);
  const m = hit[2]!;
  if (h === 12 && m === '00') return '12:00 NN';
  const ap = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${m} ${ap}`;
}

/** A part-day block's hours for its badge ("6 AM – 12 NN"); null for all day. */
export function hoursOf(part: DayPart | null | undefined): string | null {
  if (!part || part === 'all_day') return null;
  return DAY_PART_WORDS[part].split(' · ')[1] ?? null;
}

/**
 * A closure's own words, or "" when they only repeat the status. The day switch files its block as "Not available", and
 * the day's screen then said "Not available · Not available" (walk, 24 Dec 2026).
 */
export function closureReason(label: string | null | undefined): string {
  const words = label?.trim() ?? '';
  return words === 'Unavailable' || words === 'Not available' ? '' : words;
}

/** "Not available" · "Not available · morning" — a closure's row title (prototype dayRowsFor). */
export function notAvailableTitle(b: Pick<DatesBlock, 'dayPart'>): string {
  const part = b.dayPart ?? 'all_day';
  return part === 'all_day' ? 'Not available' : `Not available · ${DAY_PART_SHORT[part]}`;
}

/* ── THE FOLDS' ONE LINE (prototype datesBody: "Not available · Waiting list · How many a day") ──────────────── */

/** One closure in a few words: "Every Sunday morning" · "Dec 24–25". */
export function closureWords(b: Pick<DatesBlock, 'startDate' | 'endDate' | 'repeat' | 'dayPart'>, today: string): string {
  const part = b.dayPart ?? 'all_day';
  if ((b.repeat ?? 'once') !== 'once') return `${repeatWords(b)}${part === 'all_day' ? '' : ` ${DAY_PART_SHORT[part]}`}`;
  return `${rangeWords(b.startDate, b.endDate, today)}${part === 'all_day' ? '' : ` · ${DAY_PART_SHORT[part]}`}`;
}

/** Not available's line: the first two closures, and how many more — or that there are none. */
export function blockDaysLine(blocks: readonly Pick<DatesBlock, 'startDate' | 'endDate' | 'repeat' | 'dayPart'>[], today: string): string {
  if (blocks.length === 0) return 'Nothing marked';
  const shown = blocks.slice(0, 2).map((b) => closureWords(b, today)).join(' · ');
  return blocks.length > 2 ? `${shown} · +${blocks.length - 2}` : shown;
}

/** Waiting list's line: who is waiting, on how many dates — or why there is none. */
export function waitlistLine(input: { allowed: boolean; on: boolean; dates: readonly { requestedDate: string; pendingCount: number }[]; today: string }): string {
  if (!input.allowed) return 'Not on your plan';
  if (!input.on) return 'Off';
  const people = input.dates.reduce((n, d) => n + d.pendingCount, 0);
  if (people === 0) return 'Nobody waiting';
  if (input.dates.length === 1) return `${formatPeople(people)} waiting on ${rangeWords(input.dates[0]!.requestedDate, input.dates[0]!.requestedDate, input.today)}`;
  return `${formatPeople(people)} waiting on ${input.dates.length} dates`;
}

const formatPeople = (n: number) => String(n);

/** "How many a day" in the Customers ⚙ — the fold's `#anchor` (`Fold` opens it on arrival) and the "Set it" link that
    opens the ⚙ (`?gear=1`) straight at it. Owner 2026-11-10: "Schedule not set — open ⚙ › How many a day" read as
    "how many DAYS", so the no-schedule line says what it is for and carries the link. */
export const HOW_MANY_A_DAY_ANCHOR = 'how-many-a-day';
export const SET_HOW_MANY_A_DAY_HREF = `/vendor-dashboard/customers?seg=dates&gear=1#${HOW_MANY_A_DAY_ANCHOR}`;

/** How many a day's line: "Main 1 · Studio B 2 · 2 schedules"; "Not set" when the shop has no schedule (P5). */
export function capacityLine(pools: readonly { capacity: number; label?: string }[]): string {
  if (pools.length === 0) return 'Not set';
  if (pools.length === 1) return plural(pools[0]!.capacity, 'event', 'events') + ' a day';
  return `${pools.map((p) => `${p.label ?? 'Schedule'} ${p.capacity}`).join(' · ')} · ${pools.length} schedules`;
}

/* ── THE DAY'S ANSWER (prototype SCREENS.day: "Free · nothing on this day") ─────────────────────────────────── */

export type DayAnswer = { tone: 'ok' | 'warn' | 'bad'; word: 'Free' | 'Still has room' | 'Full' | 'Not available' | 'Couldn\u2019t read'; line: string };

/** 🔒 A refused count is never "Free" (review 2026-11-19): the day's answer when an open schedule's count could not be read. */
export const DAY_UNREAD_ANSWER: DayAnswer = { tone: 'warn', word: 'Couldn\u2019t read', line: 'how much is booked on this day \u2014 open it again' };

/**
 * The one line under the day's title — what a church helper needs first. Null when the shop has no schedule (then
 * nothing may call the day free — P5; the page says "Not set").
 *   Full           every schedule on show is at its limit ("2 events already")
 *   Not available  an all-day closure or the shop's hold covers it (the closure's own words)
 *   Still has room something is on it and more fit ("1 booked · 1 more fits")
 *   Free           nothing on it ("nothing on this day")
 * A part-day block adds its hours ("· morning not available") and never changes the word.
 */
export function dayAnswerOf(input: {
  schedules: number;
  capacity: number;
  taken: number;
  asking: number;
  closedWhy: string | null;
  partWords: string[];
}): DayAnswer | null {
  if (input.schedules === 0) return null;
  const part = input.partWords.length > 0 ? ` · ${input.partWords.join(', ')} not available` : '';
  if (input.closedWhy !== null) return { tone: 'warn', word: 'Not available', line: closureReason(input.closedWhy) || 'nothing new can take it' };
  if (input.capacity > 0 && input.taken >= input.capacity) {
    return { tone: 'bad', word: 'Full', line: `${plural(input.taken, 'booking', 'bookings')} already${part}` };
  }
  if (input.taken > 0 || input.asking > 0) {
    const left = Math.max(0, input.capacity - input.taken);
    return { tone: 'ok', word: 'Still has room', line: `${input.taken} booked · ${left} more ${left === 1 ? 'fits' : 'fit'}${part}` };
  }
  return { tone: 'ok', word: 'Free', line: `nothing on this day${part}` };
}

/* ── THE DAY SCREEN, PER SCHEDULE (prototype SCREENS.day + dayRowsFor) ─────────────────────────────────────── */

export type DayGroupRow = {
  key: string;
  kind: 'booked' | 'outside' | 'blocked' | 'nothing';
  title: string;
  line: string;
  badge: { tone: 'ok' | 'wait' | 'quiet'; word: string } | null;
  href?: string | null;
};
export type DayGroup = {
  poolId: string;
  label: string;
  /** 🗓 The style its cards book by (step 4) — the heading's AV label tag; null = keeps today's look. */
  style?: AvailabilityStyle | null;
  /** 📊 The approved Day bar (orders in progress · pieces out); null = a group that is not Made to order or by the piece. */
  bar?: CountBar | null;
  /** The group's right-hand word (prototype `.grp .r`): Full · Not available · "room for 1 more" · "Free all day". */
  right: { tone: 'ok' | 'bad' | 'warn'; word: string };
  rows: DayGroupRow[];
  /** Seats taken (Setnayan + outside) and the schedule's "how many a day". */
  taken: number;
  capacity: number;
  /** 🔒 Its count was REFUSED (`vendor_day_pool_taken` or a pieces read) — `taken` is then not a number to trust. */
  unread: boolean;
  /** An all-day closure (or the shop's hold) covers it. */
  closed: boolean;
  /** Its words when closed. */
  closedWhy: string | null;
  /** The parts of the day not available ("morning"). */
  parts: string[];
};

/**
 * The day, schedule by schedule: what is not available, what is booked here, the bookings from outside (by time) —
 * or the one true line when nothing is on it. Every block is asked through the ONE rule (`lib/not-available.ts`).
 */
export function dayGroupsOf(
  day: string,
  input: {
    today: string;
    /** `style` / `barName`: the style the schedule's cards book by and the bar's name (step 4); absent = as today. */
    pools: readonly {
      poolId: string;
      label: string;
      capacity: number;
      style?: AvailabilityStyle | null;
      barName?: string;
      /**
       * 🔒 The DATABASE's own count for the day, from `vendor_day_pool_taken`, read from the same function the matching
       * guard refuses by: Made to order → `in_progress` (`schedule_pool_in_progress_on`); by the piece → `pieces_out`
       * (`service_card_bookings_on`, the yes's count, each stock once). Each bar reads its own guard's count; they are
       * different counts on purpose (seats vs pieces), never two counts of one thing. `null` = that read was refused
       * (the bar says so). Absent = counted here from the rows (the lab, and groups without a bar).
       */
      dbTaken?: number | null;
    }[];
    /**
     * `quantity`: the pieces a by-the-piece booking takes (`event_vendors.booked_quantity`, NULL = 1). `null` = that read
     * was REFUSED — the bar then says so, never "0 out". Absent = 1.
     */
    bookings: readonly { key: string; poolId: string; title: string; line: string; href: string | null; quantity?: number | null; /** false = a by-the-piece booking: listed, never a seat (owner 2c). */ seat?: boolean }[];
    blocks: readonly (DatesBlock & { blockId?: string })[];
    /** The shop's own holds on the day (`locked` closes; `whitelist` is shown on the day, not here). */
    holds: readonly DatesHold[];
    /** 🔢 Schedules full from the yes on, before a first payment (`lib/agreed-full-days.ts`): no room is left on them. */
    full?: ReadonlySet<string>;
  },
): DayGroup[] {
  return input.pools.map((p) => {
    const mine = (poolId: string | null) => poolId === null || poolId === p.poolId;
    const closures = input.blocks.filter((b) => (b.source === 'manual' || b.source === 'synced_calendar') && mine(b.poolId) && blockOnDay(b, day));
    const outside = input.blocks
      .filter((b) => b.source === 'external_client' && b.poolId === p.poolId && blockOnDay(b, day))
      .sort((a, b) => (a.clientTime ?? '99').localeCompare(b.clientTime ?? '99'));
    const booked = input.bookings.filter((b) => b.poolId === p.poolId);
    // 🗓 A by-the-piece schedule counts PIECES (step 4): the sum of the bookings' quantities. Every other counts bookings.
    const kind = countBarKind(p.style ?? null);
    const fromDb = p.dbTaken !== undefined;
    const unreadQty = fromDb ? p.dbTaken === null : kind === 'pieces' && booked.some((b) => b.quantity === null);
    const agreedFull = input.full?.has(p.poolId) === true;
    const counted = fromDb
      ? (p.dbTaken ?? 0)
      : (kind === 'pieces' ? booked.reduce((n, b) => n + (b.quantity ?? 1), 0) : booked.filter((b) => b.seat !== false).length) + outside.length;
    const taken = agreedFull ? Math.max(counted, p.capacity) : counted;
    const allDay = closures.filter((b) => (b.dayPart ?? 'all_day') === 'all_day');
    const held = input.holds.some((h) => h.stateDate === day && h.dayState === 'locked' && mine(h.poolId));
    const closed = allDay.length > 0 || held;
    const parts = [...new Set(closures.filter((b) => (b.dayPart ?? 'all_day') !== 'all_day').map((b) => DAY_PART_SHORT[b.dayPart!]))];
    const rows: DayGroupRow[] = [];
    closures.forEach((b, i) =>
      rows.push({
        key: `na-${b.blockId ?? i}`,
        kind: 'blocked',
        title: notAvailableTitle(b),
        line: [
          b.label?.trim() && b.label.trim() !== 'Unavailable' ? b.label.trim() : '',
          (b.repeat ?? 'once') === 'once' ? rangeWords(b.startDate, b.endDate, input.today) : repeatWords(b).toLowerCase(),
        ]
          .filter(Boolean)
          .join(' · '),
        badge: { tone: 'quiet', word: hoursOf(b.dayPart) ?? 'all day' },
      }),
    );
    booked.forEach((b) => rows.push({ key: b.key, kind: 'booked', title: b.title, line: b.line, badge: { tone: 'ok', word: 'Booked' }, href: b.href }));
    outside.forEach((b, i) =>
      rows.push({
        key: `out-${b.blockId ?? i}`,
        kind: 'outside',
        title: [b.clientTime ? clockWords(b.clientTime) : '', b.clientName?.trim() || 'Booking from outside'].filter(Boolean).join(' · '),
        line: b.startDate !== b.endDate ? `From outside · ${rangeWords(b.startDate, b.endDate, input.today)}` : 'From outside',
        badge: { tone: 'quiet', word: 'Outside' },
      }),
    );
    if (rows.length === 0 && unreadQty) {
      rows.push({ key: 'nothing', kind: 'nothing', title: 'Couldn\u2019t read this day', line: 'Open it again to try once more', badge: { tone: 'wait', word: 'Not read' } });
    }
    // A day the shop holds has no closure row of its own: nothing is on it, and it is not free.
    if (rows.length === 0 && closed) {
      rows.push({ key: 'nothing', kind: 'nothing', title: 'Nothing yet', line: 'The day is held', badge: { tone: 'quiet', word: 'Not available' } });
    }
    if (rows.length === 0 && agreedFull) {
      rows.push({ key: 'nothing', kind: 'nothing', title: 'No more room', line: BOOKED_DATE_HELD_LINE, badge: { tone: 'quiet', word: 'Full' } });
    }
    if (rows.length === 0) {
      rows.push({ key: 'nothing', kind: 'nothing', title: 'Nothing yet', line: `${plural(p.capacity, 'event fits', 'events fit')}`, badge: { tone: 'ok', word: 'Free' } });
    }
    const left = p.capacity - taken;
    const right: DayGroup['right'] = closed
      ? { tone: 'warn', word: 'Not available' }
      : unreadQty
        ? { tone: 'warn', word: 'Couldn\u2019t read' }
        : left <= 0
        ? { tone: 'bad', word: 'Full' }
        : taken > 0
          ? { tone: 'ok', word: `room for ${left} more` }
          : { tone: 'ok', word: 'Free all day' };
    const why = allDay[0]?.label?.trim();
    const bar = kind
      ? countBarOf({ kind, name: kind === 'orders' ? 'Orders in progress' : (p.barName ?? p.label), noun: p.label, taken: unreadQty ? null : taken, total: p.capacity })
      : null;
    return {
      poolId: p.poolId,
      label: p.label,
      style: p.style ?? null,
      bar,
      right,
      rows,
      taken,
      capacity: p.capacity,
      unread: unreadQty,
      closed,
      closedWhy: closed ? (why && why !== 'Unavailable' ? why : held && allDay.length === 0 ? 'held by you' : '') : null,
      parts,
    };
  });
}

/** The day's ONE answer over the schedules on show (`dayAnswerOf` over `dayGroupsOf`). */
export function dayAnswerOfGroups(groups: readonly DayGroup[], asking: number): DayAnswer | null {
  const open = groups.filter((g) => !g.closed);
  const everyClosed = groups.length > 0 && open.length === 0;
  // 🔒 One open schedule whose count was refused makes the whole day unknown — never "Free", never "Still has room".
  if (open.some((g) => g.unread)) return DAY_UNREAD_ANSWER;
  const answer = dayAnswerOf({
    schedules: groups.length,
    capacity: open.reduce((n, g) => n + g.capacity, 0),
    taken: open.reduce((n, g) => n + g.taken, 0),
    asking,
    closedWhy: everyClosed ? (groups.find((g) => g.closedWhy)?.closedWhy ?? '') : null,
    partWords: [...new Set(groups.flatMap((g) => g.parts))],
  });
  // 📊 Step 4: when every open group draws a bar, the line SUMS what is free ("2 orders and 180 chairs free" — the schedule's own word).
  if (answer && answer.word === 'Still has room') {
    const free = freeWords(open.map((g) => g.bar ?? null));
    if (free) return { ...answer, line: free };
  }
  // A full day of pieces or orders says so in their words, never "500 bookings already".
  if (answer && answer.word === 'Full') {
    const full = fullWords(open.map((g) => g.bar ?? null));
    if (full) return { ...answer, line: full };
  }
  return answer;
}

/* ── SEATS ON A DATE, FOR THE ADD SHEET (prototype SHEETS.add: "That day is free" / "1 already · 1 more fits") ─── */

/** One schedule's seats taken per date from `today` on — Setnayan bookings + bookings from outside. */
export type SeatsByPool = Record<string, { label: string; capacity: number; taken: Record<string, number> }>;

export function seatsByPool(
  pools: readonly { poolId: string; label: string; capacity: number }[],
  bookings: readonly { poolId: string; bookedDate: string }[],
  blocks: readonly Pick<DatesBlock, 'poolId' | 'source' | 'startDate' | 'endDate'>[],
  today: string,
): SeatsByPool {
  const out: SeatsByPool = {};
  for (const p of pools) out[p.poolId] = { label: p.label, capacity: p.capacity, taken: {} };
  const add = (poolId: string | null, date: string) => {
    if (!poolId || date < today) return;
    const s = out[poolId];
    if (s) s.taken[date] = (s.taken[date] ?? 0) + 1;
  };
  for (const b of bookings) add(b.poolId, b.bookedDate);
  for (const b of blocks) {
    if (b.source !== 'external_client' || !b.poolId) continue;
    // One-off and all-day by CHECK: each day of its range takes one seat (at most 32 — the RPC's span).
    const [y, m, d] = b.startDate.split('-').map(Number);
    const at = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
    for (let i = 0; i < 32; i++) {
      const day = at.toISOString().slice(0, 10);
      if (day > b.endDate) break;
      add(b.poolId, day);
      at.setUTCDate(at.getUTCDate() + 1);
    }
  }
  return out;
}

/** The add sheet's one line for a picked date on a schedule. */
export function seatLine(seats: SeatsByPool, poolId: string | null, date: string | null): { tone: 'ok' | 'bad'; text: string } | null {
  if (!poolId || !date) return null;
  const s = seats[poolId];
  if (!s) return null;
  const taken = s.taken[date] ?? 0;
  if (taken >= s.capacity) return { tone: 'bad', text: `That day is full on the ${s.label} schedule — add anyway, or pick another.` };
  if (taken > 0) return { tone: 'ok', text: `${taken} already that day · ${s.capacity - taken} more ${s.capacity - taken === 1 ? 'fits' : 'fit'}` };
  return { tone: 'ok', text: 'That day is free' };
}

/* ── COUPLES ASKING ABOUT A DATE (amber) ────────────────────────────────────────────────────────────────────────────── */

/**
 * A couple in an OPEN conversation with the shop about a dated event that is not booked — "Holding" on the month
 * (frame 35: "Dela Cruz · asked Sep 30 · not booked"). Open = the enquiry is pending or accepted (never declined or
 * closed); not booked = no seat taken for that event (the same pool bookings the green dot counts).
 *
 * ⚠ THE DATE COMES FROM AN `events` READ the page makes with the admin client, scoped to this shop's own threads —
 * never from the thread's `event` embed, which is ALWAYS NULL for a supplier (no `events` RLS; `lib/chat.ts`). The
 * shipped month counted that embed, so its "N asking" mark could never appear.
 */
export type DatesAsk = {
  threadId: string;
  eventId: string;
  date: string;
  name: string | null;
  askedAt: string;
  /** 📅 The supplier already said yes (the booking row is `contracted` / `deposit_paid`) but no first payment holds the
   *  date yet — Booked, never Asking (owner 13 Nov 2026; `BOOKED_DATE_HELD`). */
  agreed: boolean;
};

export function openAsksOf(
  threads: readonly { thread_id: string; event_id: string; inquiry_status: string | null; created_at: string }[],
  events: ReadonlyMap<string, { date: string | null; name: string | null }>,
  bookedEventIds: ReadonlySet<string>,
  agreedEventIds: ReadonlySet<string> = new Set(),
): DatesAsk[] {
  const seen = new Set<string>();
  const out: DatesAsk[] = [];
  for (const t of threads) {
    if (t.inquiry_status !== 'pending' && t.inquiry_status !== 'accepted') continue;
    if (bookedEventIds.has(t.event_id) || seen.has(t.event_id)) continue;
    const ev = events.get(t.event_id);
    const date = ev?.date ? String(ev.date).slice(0, 10) : null;
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    seen.add(t.event_id);
    out.push({ threadId: t.thread_id, eventId: t.event_id, date, name: ev?.name?.trim() || null, askedAt: t.created_at, agreed: agreedEventIds.has(t.event_id) });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.askedAt.localeCompare(b.askedAt));
}

/** One date's marks as they cross to the browser: how many couples are ASKING (amber), and the names of the agreed,
 *  not-yet-paid bookings on it (`agreed` — drawn Booked, "date held once the first payment is in"). */
export type DatesInquiry = { requestedDate: string; count: number; agreed?: string[] };

/** The month's amber marks: how many couples hold each date (a count only crosses to the browser) — and, apart from
 *  them, the agreed-but-unpaid bookings, which are never counted as asking (owner 13 Nov 2026, F-W1-68). */
export function asksByDate(asks: readonly Pick<DatesAsk, 'date' | 'agreed' | 'name'>[]): DatesInquiry[] {
  const by = new Map<string, DatesInquiry>();
  for (const a of asks) {
    const at = by.get(a.date) ?? { requestedDate: a.date, count: 0 };
    if (a.agreed) at.agreed = [...(at.agreed ?? []), a.name ?? 'A couple'];
    else at.count += 1;
    by.set(a.date, at);
  }
  return [...by.values()].sort((a, b) => a.requestedDate.localeCompare(b.requestedDate));
}
