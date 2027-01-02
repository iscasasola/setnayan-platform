/**
 * apps/web/lib/day-moment.ts
 *
 * ⏱ WHAT IS ON NOW, AND WHERE THE DAY IS — the ONE reader (the day template, owner-approved 8 Dec 2026, PR #8894
 * `PLAN.md` §2 "Live through the day").
 *
 * Two places show the same fact: the program on Live (`ScheduleWidget`, its "Happening now" / "Up next" tags) and the
 * day's Now · Next block under the ticket (`DayNowNext`). Both ask `dayNowNext`, so the two can never disagree about
 * what is on. The logic is the program's own, moved here unchanged:
 *
 *   • a moment's end is its own `end_at`, else the next moment's start, else the end of its own day at the venue
 *     (the last moment never runs forever — see the note on `endOfVenueDay`);
 *   • once the hosts or the coordinator have started the run of show, their pointer wins over the clock
 *     (`pickTriggerNowNext`, lib/run-of-show.ts) — while everything is still 'upcoming' the clock decides;
 *   • a Time-TBA chapter has no clock: never now, never next, never an end for the row before it.
 *
 * `dayMomentOf` names where the day is — before · during · between · after — and `liveOrder` is the order Live draws
 * its sections in at that moment (PLAN §2's table). Every rule here is pure: the clock is passed in.
 */
import { eventDateToEpoch } from './day-of-mode';
import { pickTriggerNowNext } from './run-of-show';
import { wallClockToInstant } from './schedule';
import type { RunState } from './run-of-show';

/** The fields of a program row the reader needs (a `ScheduleBlockRow`, or a guest's chapter row). */
export type DayMomentRow = {
  block_id: string;
  start_at: string;
  end_at: string | null;
  time_tba?: boolean | null;
  chapter_heading?: true;
  run_state?: RunState | null;
  before_event_day?: string | null;
};

export type DayNowNext<T extends DayMomentRow> = {
  /** The rows in the order the program lists them. */
  ordered: T[];
  /** Each row's end instant (ms), same index as `ordered`. */
  ends: number[];
  /** The row on now, or -1. */
  currentIndex: number;
  /** The row that follows, or -1. */
  upNextIndex: number;
  /** Rows already over. */
  completed: number;
  /** True once the hosts started the run of show (their pointer decides, not the clock). */
  triggered: boolean;
};

/**
 * May a guest be told the next part's planned time? Not once it has passed: on a day that runs late "Up next Dinner
 * 6:00 PM" at 6:10 is a time nobody can keep. The name alone is said then (the program keeps its planned times).
 */
export function nextTimeIsAhead(startAt: string, eventTz: string, nowMs: number): boolean {
  return venueInstant(startAt, eventTz) > nowMs;
}

/** A stored time is the venue's wall clock parked in UTC; its true instant is that wall clock read in the venue's zone. */
export function venueInstant(iso: string, eventTz: string): number {
  const d = new Date(iso);
  const inst = wallClockToInstant(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), eventTz);
  return inst ?? d.getTime();
}

/**
 * 🔴 THE LAST MOMENT USED TO NEVER END: with no `end_at` and no next row, a send-off read "Happening now" for the
 * rest of the page's life. It is capped at midnight after its own day, in the VENUE's clock — the couple's calendar
 * day is the only boundary the data gives. A moment that truly runs past midnight has an `end_at`, which still wins.
 */
function endOfVenueDay(startMs: number, eventTz: string): number {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: eventTz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(startMs));
  return eventDateToEpoch(day, eventTz) + 86_400_000;
}

const timed = (b: DayMomentRow | undefined): b is DayMomentRow => Boolean(b) && b!.time_tba !== true;

/**
 * Now and next over the program. `ordered` is given when the caller already holds the program's order (a guest's
 * chapters); otherwise the rows are sorted by their true instant. `nowMs` is a real instant (`Date.now()`); `null`
 * before the client has mounted, when only the hosts' pointer can say anything.
 */
export function dayNowNext<T extends DayMomentRow>(input: {
  blocks: readonly T[];
  eventTz: string;
  nowMs: number | null;
  /** NEXT_PUBLIC_GUEST_NOW_TRIGGER: the hosts' pointer may decide. */
  nowTrigger: boolean;
  /** The program's own order, when it is not simply by time. */
  ordered?: readonly T[] | null;
  /**
   * 🌙 When The Day closes (`theDayFor(event).closesMs`, lib/event-clock.ts). A row that starts after it is not part of
   * the day: it is never next (walk, 1 Jan 2027: a guest at the event read "Up next · in 169 days"). Absent = no limit.
   */
  closesMs?: number | null;
}): DayNowNext<T> {
  const { eventTz, nowMs, nowTrigger } = input;
  const at = (iso: string) => venueInstant(iso, eventTz);
  const ordered: T[] = input.ordered ? [...input.ordered] : [...input.blocks].sort((a, b) => at(a.start_at) - at(b.start_at));
  const offTheDay = (b: T) => input.closesMs != null && at(b.start_at) >= input.closesMs;
  const ends = ordered.map((b, i) => {
    if (b.end_at) return at(b.end_at);
    // A chapter heading runs until the next CHAPTER (its own moments sit inside it); a moment until the next row.
    const next = ordered.slice(i + 1).find((n) => timed(n) && (!b.chapter_heading || n.chapter_heading));
    // …but never on to a row after The Day closes: the day's last moment ends with its own day.
    if (next && (offTheDay(b) || !offTheDay(next))) return at(next.start_at);
    return endOfVenueDay(at(b.start_at), eventTz);
  });
  let currentIndex = -1;
  let upNextIndex = -1;
  const pick = nowTrigger ? pickTriggerNowNext(ordered.filter(timed), nowMs === null ? undefined : new Date(nowMs)) : null;
  if (pick) {
    currentIndex = pick.current ? ordered.findIndex((b) => b.block_id === pick.current!.block_id) : -1;
    upNextIndex = pick.next ? ordered.findIndex((b) => b.block_id === pick.next!.block_id) : -1;
  } else if (nowMs !== null) {
    for (let i = 0; i < ordered.length; i++) {
      const block = ordered[i];
      if (!timed(block)) continue;
      const start = at(block.start_at);
      const end = ends[i] ?? null;
      if (start <= nowMs && (end === null || nowMs < end)) currentIndex = i;
      else if (currentIndex === -1 && start > nowMs && upNextIndex === -1) upNextIndex = i;
    }
  }
  const nextRow = ordered[upNextIndex];
  if (nextRow && timed(nextRow) && offTheDay(nextRow)) upNextIndex = -1;
  const completed = pick
    ? ordered.filter((b) => b.run_state === 'done').length
    : nowMs !== null
      ? ends.reduce((n, end) => (end <= nowMs ? n + 1 : n), 0)
      : 0;
  return { ordered, ends, currentIndex, upNextIndex, completed, triggered: pick !== null };
}

/** Where the day is. `none`: no program with a time, so there is no moment to wait for. */
export type DayMoment = 'none' | 'before' | 'during' | 'between' | 'after';

export function dayMomentOf(nn: Pick<DayNowNext<DayMomentRow>, 'ordered' | 'currentIndex' | 'upNextIndex' | 'completed'>): DayMoment {
  const total = nn.ordered.filter(timed).length;
  if (total === 0) return 'none';
  if (nn.currentIndex >= 0) return 'during';
  if (nn.completed === 0) return 'before';
  if (nn.upNextIndex >= 0) return 'between';
  return 'after';
}

/**
 * 📋 THE PROGRAM ON LIVE LISTS WHAT IS LEFT (PLAN §2 "Moments that have ended, from the program on Live"): the row on
 * now and every row after it; before the day begins, all of it; after the last moment, nothing.
 */
export function programLeftFrom(nn: Pick<DayNowNext<DayMomentRow>, 'ordered' | 'currentIndex' | 'upNextIndex' | 'completed'>): number {
  if (nn.currentIndex >= 0) return nn.currentIndex;
  if (nn.upNextIndex >= 0) return nn.upNextIndex;
  return nn.completed > 0 ? nn.ordered.length : 0;
}

/** Live's sections below the first screen, by key — each drawn only when its own data is there. */
export type LiveSection =
  /** Watch live (only while a stream is set). */
  | 'watch'
  /** Getting there: the place, the address and the map picture (before the start only). */
  | 'directions'
  /** What to wear: one door to the full dress code on Details (before the start only). */
  | 'wear'
  /** The course being served: a door into the menu (only while a course is on). */
  | 'menu'
  /** Ask the band for a song: a one-line door. */
  | 'song'
  /** Memory lane (the live wall). */
  | 'wall'
  /** The program: what is left. */
  | 'program'
  /** A rite's own card (the tea ceremony). */
  | 'rite'
  /** 💬 Message the coordinator (or, with none, the hosts) — a one-line door, last (PLAN §2, §5.3). Gone after the
   *  last moment. */
  | 'message';

/** 📸 Scenes that leave Live on the day (PLAN §6): Photo moments is the Camera's, photos of you the Memories page. */
export const DAY_SCENES_OFF_LIVE: readonly string[] = ['photo_moments', 'your_photos'];

/**
 * 🧭 LIVE'S ORDER AT EACH MOMENT (PLAN §2, the table "Moment of the day"). The first screen above these — the
 * announcement, the ticket, My seat · Directions · E-Gifts, Now · Next — never moves and is not in this list.
 *
 *   before   Getting there → What to wear → the program → Memory lane → Message the coordinator (the stream leads
 *            when there is one)
 *   during   Watch live → the course being served → song → Memory lane → the program → Message the coordinator
 *   between  Memory lane → the program → Watch live → Message the coordinator (the course and the song wait)
 *   after    Memory lane                                       (no stream: the last moment is over — #8907 review 1)
 *
 * 🎫 A VIEWER WITH NO TICKET SEES THE STREAM FIRST (owner 8 Dec, question 4): for them `watch` leads at every moment
 * it is in — and on the page it sits ABOVE the first screen, since that viewer has no ticket to open on.
 */
export function liveOrder(input: { moment: DayMoment; ticketHolder: boolean }): LiveSection[] {
  const { moment, ticketHolder } = input;
  const order: LiveSection[] =
    moment === 'during'
      ? ['watch', 'menu', 'song', 'wall', 'program', 'rite', 'message']
      : moment === 'between'
        ? ['wall', 'program', 'watch', 'rite', 'message']
        : moment === 'after'
          ? ['wall']
          : ['watch', 'directions', 'wear', 'program', 'wall', 'rite', 'message'];
  /* 📺 After the last moment the broadcast is over (#8907 review 1): no stream, for a ticket or none. */
  if (moment === 'after') return order;
  if (!ticketHolder && order[0] !== 'watch') return ['watch', ...order.filter((s) => s !== 'watch')];
  return order;
}

/**
 * 🍽 THE COURSE BEING SERVED (PLAN §5.2): the menu moment whose title names the program moment that is on. The
 * menu's moments are seeded from the program's food blocks (`foodMoments`, lib/print-pieces.ts), so a match by name
 * is the link the data already has. Nothing on, or no course with dishes by that name → null (no door).
 */
export function menuCourseNow<M extends { title: string; dishes: readonly string[] }>(
  menu: readonly M[] | null | undefined,
  currentLabel: string | null | undefined,
): M | null {
  const now = currentLabel?.trim().toLowerCase();
  if (!now || !menu) return null;
  const named = (m: M) => m.title.trim().toLowerCase();
  return (
    menu.find((m) => m.dishes.length > 0 && named(m) === now) ??
    menu.find((m) => m.dishes.length > 0 && named(m).length > 2 && (now.includes(named(m)) || named(m).includes(now))) ??
    null
  );
}

/** 📋 The program's read FAILED — said where Now · Next stands, never an empty day (#8907 review 1). */
export const PROGRAM_UNREADABLE_LINE = 'Couldn’t load the program';

/** "4:10 PM" — a real instant on the venue's clock; null when it cannot be read. A plain space always: browsers and the
 *  server disagree on the one before "PM", and the first paint must match. */
export function venueTimeOf(iso: string, eventTz: string): string | null {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  return at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: eventTz }).replace(/\s/g, ' ');
}
