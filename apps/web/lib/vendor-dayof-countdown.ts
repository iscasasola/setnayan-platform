/**
 * Vendor "On the Day" launcher — the honest day-of clock.
 *
 * Council ruling (verdict 2026-07-16): a vendor booking stores a DATE only — no
 * per-vendor service start/end hours exist. So the launched console's clock must
 * NEVER fabricate a vendor "hours remaining" countdown. Two honest sources, in
 * priority:
 *
 *   1. The couple's run-of-show (event_schedule_blocks). When present, we count
 *      down to the next upcoming block's start, and show hours left in the whole
 *      program (last block end/start − now). Labelled as the COUPLE'S program,
 *      never as the vendor's service window.
 *   2. No run-of-show → the T-band. The console is live T-1h → T+8h on the event
 *      day; we show elapsed time since the day's T-0 (midnight PH is not it — we
 *      anchor to the first plausible start, see below) as "event day · started
 *      N ago", degrading honestly rather than inventing an end.
 *
 * Pure module (no I/O, no wall-clock capture at import) so it unit-tests cleanly;
 * callers pass `now`.
 */

import { deriveRunOfShow, plannedInstant, type RunOfShowBlock } from '@/lib/run-of-show';
import { DEFAULT_EVENT_TZ, venueNowMs } from '@/lib/schedule';

export type DayOfClock =
  | {
      mode: 'program';
      /** The part somebody has started, if any. Only a tap starts a part; its planned time does not. */
      currentLabel: string | null;
      /** Minutes until the next upcoming block starts (null if none upcoming). */
      minutesToNext: number | null;
      /** Label of the next block, if any. */
      nextLabel: string | null;
      /** Hours left in the couple's whole program (to the last block's end/start). */
      hoursLeftInProgram: number | null;
      /** True once every block is done. */
      allDone: boolean;
    }
  | {
      mode: 'tband';
      /** Minutes elapsed since the program's implied start (T-band anchor). */
      minutesElapsed: number;
    };

const HOUR_MS = 3600000;
const DAY_MS = 24 * HOUR_MS;
const dayBefore = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10);

/**
 * Does a part this early, this long after the one before it, still belong to last night? Before three it does unless the
 * evening was long over; from three to six only right after it, because that is when a day of make-up begins.
 */
const stillThatNight = (hour: number, pauseMs: number) => (hour < 3 ? pauseMs < 8 * HOUR_MS : hour < 6 && pauseMs <= 2 * HOUR_MS);

type Timed = { part: RunOfShowBlock; day: string; start: number; end: number };

/** The parts on the venue's own wall clock, in order. A part without a readable time belongs to no day. */
function timed(blocks: ReadonlyArray<RunOfShowBlock>): Timed[] {
  const wall = (iso: string) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(iso) ? Date.parse(`${iso.slice(0, 16)}:00Z`) : NaN);
  return blocks
    .map((part) => {
      const start = wall(part.start_at);
      const end = part.end_at ? wall(part.end_at) : NaN;
      return { part, day: part.start_at.slice(0, 10), start, end: end > start ? end : start };
    })
    .filter((t) => Number.isFinite(t.start))
    .sort((a, b) => a.start - b.start);
}

/**
 * Each day's own program. An early part belongs to the evening before only when there is one and the part follows it
 * (`stillThatNight`); otherwise it opens its own day. A send-off at 1 AM closes the night, make-up at 4 AM opens the day.
 */
function programsByDay(blocks: ReadonlyArray<RunOfShowBlock>): Map<string, Timed[]> {
  const days = new Map<string, Timed[]>();
  for (const t of timed(blocks)) days.set(t.day, [...(days.get(t.day) ?? []), t]);
  for (const day of [...days.keys()].sort()) {
    const evening = days.get(dayBefore(day));
    const parts = days.get(day)!;
    if (!evening) continue;
    let over = Math.max(...evening.map((t) => t.end));
    let n = 0;
    for (; n < parts.length && stillThatNight(new Date(parts[n]!.start).getUTCHours(), parts[n]!.start - over); n++) over = Math.max(over, parts[n]!.end);
    if (n === 0) continue;
    days.set(dayBefore(day), [...evening, ...parts.slice(0, n)]);
    if (n < parts.length) days.set(day, parts.slice(n));
    else days.delete(day);
  }
  return days;
}

/**
 * The parts this clock counts: the program being worked now, and a part somebody started and nobody finished. A line
 * dated on another day (a fitting in June, a line left behind when a date moved, the second day of a two-day event) says
 * nothing about how long tonight still runs. With nothing today it is tomorrow's program, else the last one that was,
 * else the first to come.
 */
function partsOfThisDay(blocks: ReadonlyArray<RunOfShowBlock>, now: Date): { parts: ReadonlyArray<RunOfShowBlock>; today: boolean } {
  const wallNow = venueNowMs(DEFAULT_EVENT_TZ, now);
  const today = new Date(wallNow).toISOString().slice(0, 10);
  const programs = programsByDay(blocks);
  const days = [...programs.keys()].sort();
  // Last night's program goes on past midnight until its last part is over, and a late one until the new day begins.
  const night = programs.get(dayBefore(today)) ?? [];
  const pastMidnight = night.some((t) => t.day === today);
  const newDayBegan = (programs.get(today)?.[0]?.start ?? Infinity) <= wallNow;
  const late = pastMidnight && !newDayBegan && night.some((t) => t.part.run_state === 'upcoming' || t.part.run_state === 'live');
  const stillLastNight = late || night.some((t) => t.end > wallNow);

  const current = stillLastNight ? dayBefore(today) : programs.has(today) ? today : null;
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);
  const before = days.filter((d) => d < today);
  const day = current ?? (programs.has(tomorrow) ? tomorrow : (before[before.length - 1] ?? days[0]));
  if (!day) return { parts: blocks, today: false };
  const counted = new Set(programs.get(day)!.map((t) => t.part));
  return { parts: blocks.filter((b) => b.run_state === 'live' || counted.has(b)), today: current !== null };
}

function ms(iso: string): number {
  return new Date(iso).getTime();
}

/**
 * Derive the launched-console clock from the couple's schedule blocks.
 *
 * When there are blocks: mode='program' — minutes to the next upcoming block +
 * hours remaining in the program (max end_at, else max start_at, minus now).
 * When there are none: mode='tband' — minutes since the earliest sensible
 * anchor. We anchor the T-band to (now − 1h) as a floor so a freshly-opened
 * console reads a small positive elapsed rather than a whole day; callers that
 * know the true booked window can override the anchor.
 */
export function deriveDayOfClock(
  blocks: ReadonlyArray<RunOfShowBlock>,
  now: Date = new Date(),
  tbandAnchor?: Date,
): DayOfClock {
  const nowMs = now.getTime();

  if (blocks.length > 0) {
    const { parts, today } = partsOfThisDay(blocks, now);
    const ros = deriveRunOfShow(parts, now, DEFAULT_EVENT_TZ);
    let minutesToNext: number | null = null;
    if (ros.next) {
      // The schedule stores the venue's wall clock; `now` is a real instant.
      // They only subtract meaningfully once the first is read at the venue.
      const startMs = plannedInstant(ros.next.start_at, DEFAULT_EVENT_TZ);
      if (startMs !== null) {
        minutesToNext = Math.round((startMs - nowMs) / 60000);
      }
    }

    // Hours left in the whole program: the latest end_at, else the latest
    // start_at, minus now. Clamped at 0 (never negative), and unknown past a day:
    // no program runs that long, so such a number is a wrong end time.
    // ⚠ THE OTHER HALF. `minutesToNext` above was lifted to real instants on
    // 2026-08-04 and this loop, sixteen lines below it, was left subtracting a
    // wall clock from a real timestamp — so the same phone showed a correct
    // countdown beside "~14h left" on a program with four hours to run.
    // A half-converted function is harder to spot than an unconverted one.
    let lastMs = Number.NEGATIVE_INFINITY;
    for (const b of parts) {
      const end = b.end_at ? plannedInstant(b.end_at, DEFAULT_EVENT_TZ) : null;
      const start = plannedInstant(b.start_at, DEFAULT_EVENT_TZ);
      if (end !== null) lastMs = Math.max(lastMs, end);
      else if (start !== null) lastMs = Math.max(lastMs, start);
    }
    const hoursLeftInProgram = Number.isFinite(lastMs) && lastMs - nowMs <= DAY_MS && (today || lastMs <= nowMs)
      ? Math.max(0, Math.round(((lastMs - nowMs) / 3600000) * 10) / 10)
      : null;

    return {
      mode: 'program',
      currentLabel: ros.current?.label ?? null,
      minutesToNext,
      nextLabel: ros.next?.label ?? null,
      hoursLeftInProgram,
      allDone: ros.allDone,
    };
  }

  // No run-of-show — honest T-band elapsed.
  const anchor = tbandAnchor ?? new Date(nowMs - 60 * 60 * 1000);
  const minutesElapsed = Math.max(0, Math.round((nowMs - anchor.getTime()) / 60000));
  return { mode: 'tband', minutesElapsed };
}

/**
 * What the clock leads with. "Now" is a part somebody STARTED, as the couple's Schedule and the Hub's own run of show
 * say it. Until 29 Dec 2026 it was any part whose planned time had come, so on a late day the supplier was told
 * "Now · Ceremony" while the couple read "Not started yet". A part past its time and not started is "Due to start".
 *
 * `next` is the line under a running part. Null = nothing running and nothing ahead with a readable time.
 */
export function floorClockWords(clock: Extract<DayOfClock, { mode: 'program' }>): { lead: string; label: string; next: string | null } | null {
  const { currentLabel, nextLabel, minutesToNext } = clock;
  const ahead = nextLabel && minutesToNext != null ? (minutesToNext > 0 ? `in ${formatDuration(minutesToNext)}` : 'due to start') : null;
  if (currentLabel) return { lead: 'Now', label: currentLabel, next: ahead ? `Next: ${nextLabel}, ${ahead}` : null };
  if (!nextLabel || !ahead) return null;
  return { lead: ahead === 'due to start' ? 'Due to start' : ahead, label: nextLabel, next: null };
}

/**
 * "~4.5h left in the hosts’ program" · "~20m left…" under an hour · null when under a minute is left (or unknown).
 * Never "~0h left" (supplier walk round 3, 20 Dec 2026: the floor clock said "~0h left" with the last block still to
 * come — a number that reads as "over").
 */
export function programLeftWords(hoursLeft: number | null): string | null {
  if (hoursLeft == null || !Number.isFinite(hoursLeft)) return null;
  if (hoursLeft >= 1) return `~${hoursLeft}h left in the hosts’ program`;
  const minutes = Math.round(hoursLeft * 60);
  return minutes >= 1 ? `~${minutes}m left in the hosts’ program` : null;
}

/** "2h 15m" / "45m" / "0m" — a compact H/M label from a minute count. */
export function formatDuration(totalMinutes: number): string {
  const m = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h > 0) return `${h}h ${rem}m`;
  return `${rem}m`;
}
