import { DEFAULT_EVENT_TZ, venueNowMs, wallClockToInstant } from './schedule';
/**
 * Day-of run-of-show — shared types + pure derivation for the "now / next /
 * running ±N min" header.
 *
 * The run-state lives on `event_schedule_blocks` (run_state / actual_start_at /
 * actual_end_at, migration 20270321980372). The host/coordinator (and a booked
 * vendor) advance it via the single-winner advance_schedule_block() RPC. This
 * module is the framework-free core the header component renders from — kept
 * separate so it's unit-testable and importable from server + client without
 * dragging Supabase in.
 */

/** `skipped` (migration 20271308380805): the part did not happen — Change the schedule › Skip. Never a ✓. */
export type RunState = 'upcoming' | 'live' | 'done' | 'skipped';

/** Minimal block shape the header needs — a subset of event_schedule_blocks. */
export type RunOfShowBlock = {
  block_id: string;
  label: string;
  start_at: string;
  end_at: string | null;
  location: string | null;
  run_state: RunState;
  actual_start_at: string | null;
  /** Two parts at the same time run by these two (`byProgramOrder`). `null` for the parent is a chapter. */
  sort_order?: number | null;
  parent_block_id?: string | null;
  /** Schedule block type — feeds the per-trade relevance lens. Empty string when
   *  a legacy row has none, which the lens treats as "no rule", never a throw. */
  block_type?: string;
  /**
   * Did the organiser publish this line to the guests?
   *
   * ⚠ OPTIONAL, AND ITS ABSENCE MUST NEVER READ AS "PRIVATE". A caller that did
   * not ask for the column gets `undefined`; only an explicit `false` means the
   * guests were never told. The supplier's desk on the celebration's own page
   * is the one surface that shows a non-public line, and it MARKS it — the
   * booked-supplier read policy on `event_schedule_blocks` has no public/private
   * filter at all (it excludes only `coordinator_only`), while the anonymous
   * policy does, so this flag is the only thing that distinguishes them.
   */
  is_public?: boolean;
  before_event_day?: string | null;
};

export type RunOfShowState = {
  /** The block currently 'live' (run-state driven), if any. */
  current: RunOfShowBlock | null;
  /** The next block still 'upcoming' after the current one, if any. */
  next: RunOfShowBlock | null;
  /**
   * Signed minutes the live block is running early/late: (actual_start −
   * planned start). Positive = late, negative = early. null when nothing is
   * live or the live block has no actual_start_at yet.
   */
  driftMinutes: number | null;
  /** True once every block is done — the show has wrapped. */
  allDone: boolean;
  /** True while nothing has been advanced yet (all upcoming). */
  notStarted: boolean;
};

/** What `byProgramOrder` reads of a part. A field that was not read is absent; `null` for the parent is a chapter. */
type InProgram = { block_id: string; start_at: string; sort_order?: number | null; parent_block_id?: string | null };

/**
 * The order the program runs in: by time, then a chapter before its moments, then the number, then id. A moment is
 * numbered inside its chapter, so its number never stands beside the chapter's. `advance_schedule_block` lights "next" by
 * the same four, so the part a button names is the part that starts. Where a field was not read, the read's order stays.
 */
export function byProgramOrder(a: InProgram, b: InProgram): number {
  const ta = new Date(a.start_at).getTime();
  const tb = new Date(b.start_at).getTime();
  if (!Number.isNaN(ta) && !Number.isNaN(tb) && ta !== tb) return ta - tb;
  if (a.sort_order == null || b.sort_order == null || a.parent_block_id === undefined || b.parent_block_id === undefined) return 0;
  const moments = Number(a.parent_block_id !== null) - Number(b.parent_block_id !== null);
  if (moments !== 0) return moments;
  if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
  return a.block_id < b.block_id ? -1 : a.block_id > b.block_id ? 1 : 0;
}

/** A part as the two functions below read it. */
type Dated = { start_at: string | null; run_state?: string | null; before_event_day?: string | null };

/**
 * A part planned BEFORE the event's own first day (a rehearsal) carries that day, `before_event_day`. Every server read
 * that names "next" marks its rows here. `eventDay` is the day the hosts CHOSE (`knownEventDay`): none, and nothing is marked.
 */
export function markPartsBefore<T extends Dated>(rows: readonly T[], eventDay: string | null): T[] {
  return rows.map((b) => (eventDay && b.start_at && b.start_at.slice(0, 10) < eventDay ? { ...b, before_event_day: eventDay } : b));
}

/**
 * Nobody started it, and the event's first day has come: it is never "next" any more, and no longer left to do. A part
 * that runs, or ran, is not; neither is last night's after midnight, which was planned for the day itself.
 * `advance_schedule_block` leaves the same parts out, on the same clock (Manila).
 */
export function dayWentPast(b: Dated, now: Date = new Date()): boolean {
  if (!b.before_event_day || (b.run_state ?? 'upcoming') !== 'upcoming') return false;
  return new Date(venueNowMs(DEFAULT_EVENT_TZ, now)).toISOString().slice(0, 10) >= b.before_event_day;
}

/**
 * Derive the now/next/drift view from the run-state on the blocks. Pure — no
 * wall clock dependency for "current" (run-state is the source of truth, set by
 * advance_schedule_block); the wall clock only feeds the live-block drift label.
 */
/**
 * A stored wall clock → the real instant it denotes at the venue.
 *
 * EXPORTED because three surfaces need it and three copies is how the day-of
 * clock drifted apart in the first place. Any comparison between a schedule
 * time and `now` (or any other real timestamp) must go through here.
 *
 * Returns null if the value or the zone cannot be read, so a caller reports
 * nothing rather than a wrong number.
 */
export function plannedInstant(iso: string, tz: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m;
  return wallClockToInstant(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), tz);
}

export function deriveRunOfShow(
  blocks: ReadonlyArray<RunOfShowBlock>,
  now: Date = new Date(),
  /**
   * The venue's timezone. REQUIRED to state how far ahead or behind the day is
   * running, and omitted deliberately by callers that do not have it — in which
   * case no drift is reported at all.
   *
   * WHY: `start_at` is the venue's WALL CLOCK stored in a UTC column;
   * `actual_start_at` is a real timestamp written by NOW(). Subtracting one from
   * the other mixes two different kinds of value and yields a constant error
   * equal to the venue's UTC offset — so pressing "Start" exactly on time
   * announced the wedding was running 480 MINUTES AHEAD, on the couple's page,
   * the guests' site, the vendor's console and the emcee's desk at once.
   *
   * A wrong number here is worse than none: it tells a coordinator to rush a
   * wedding that is perfectly on time. So without a timezone this reports
   * nothing rather than guessing.
   */
  eventTz?: string,
): RunOfShowState {
  const ordered = blocks.filter((b) => !dayWentPast(b, now)).sort(byProgramOrder);
  const current = ordered.find((b) => b.run_state === 'live') ?? null;

  // Next = the first 'upcoming' block after the current one (or the first
  // upcoming overall when nothing is live yet).
  let next: RunOfShowBlock | null = null;
  if (current) {
    const idx = ordered.findIndex((b) => b.block_id === current.block_id);
    next = ordered.slice(idx + 1).find((b) => b.run_state === 'upcoming') ?? null;
  } else {
    next = ordered.find((b) => b.run_state === 'upcoming') ?? null;
  }

  let driftMinutes: number | null = null;
  if (current?.actual_start_at && eventTz) {
    // The planned time must become a REAL instant before it can be compared
    // with one. Without that conversion the two values are not the same kind
    // of thing and the difference is meaningless.
    const planned = plannedInstant(current.start_at, eventTz);
    const actual = new Date(current.actual_start_at).getTime();
    if (planned !== null && !Number.isNaN(actual)) {
      driftMinutes = Math.round((actual - planned) / 60000);
    }
  }

  const total = ordered.length;
  // A skipped part is over too: the show has wrapped once every part ran or was skipped.
  const doneCount = ordered.filter((b) => b.run_state === 'done' || b.run_state === 'skipped').length;
  const upcomingCount = ordered.filter((b) => b.run_state === 'upcoming').length;

  return {
    current,
    next,
    driftMinutes,
    allDone: total > 0 && doneCount === total,
    notStarted: total > 0 && upcomingCount === total,
  };
}

/** The part the day is at, as one word to compare: what a page was drawn with against what the live read says now. */
export const partOn = (d: Pick<RunOfShowState, 'current' | 'next' | 'notStarted'>): string => (d.notStarted ? 'not started' : `${d.current?.block_id ?? ''}>${d.next?.block_id ?? ''}`);

/** What is still to come, in program order: after the part that runs, or all of it when none does. Its first is `next`. */
export function partsAhead(blocks: ReadonlyArray<RunOfShowBlock>, now: Date = new Date()): RunOfShowBlock[] {
  const ordered = blocks.filter((b) => !dayWentPast(b, now)).sort(byProgramOrder);
  const live = ordered.findIndex((b) => b.run_state === 'live');
  return ordered.slice(live + 1).filter((b) => b.run_state === 'upcoming');
}

// ── Guest "What's happening now" trigger read (owner directive 2026-07-23) ──
//
// Guest surfaces historically infer "now" from the wall clock. When the host /
// coordinator has actually started the run of show (some block advanced past
// 'upcoming'), the run-state pointer is the truth and the clock is only a
// fallback. These helpers are generic over any block shape carrying an
// OPTIONAL run_state so both the /[slug] widgets (full ScheduleBlockRow) and
// the day-of cards (trimmed shapes) share one derivation — per the § 5 study,
// the derivation lives in lib/ so the in-flight 5-tab hub rebuild can re-home
// the panels without reimplementing it.

type MaybeRunStateBlock = {
  block_id: string;
  start_at: string;
  sort_order?: number | null;
  parent_block_id?: string | null;
  run_state?: RunState | null;
  before_event_day?: string | null;
};

/**
 * True once the host/coordinator has actually taken the wheel — any block is
 * 'live' or 'done'. While false, guest surfaces MUST keep their wall-clock
 * inference (the pointer is unset; there is nothing to follow). Missing /
 * undefined run_state (callers that don't select it) counts as 'upcoming'.
 */
export function hasRunShowSignal(
  blocks: ReadonlyArray<{ run_state?: RunState | null }>,
): boolean {
  return blocks.some((b) => b.run_state === 'live' || b.run_state === 'done');
}

/**
 * Trigger-driven now/next over an arbitrary block shape.
 *
 * Returns null when the show hasn't started (no 'live'/'done' block) — the
 * caller falls back to time inference. Otherwise:
 *   • current — the single 'live' block (advance_schedule_block is
 *     single-winner, so at most one). null = "between moments", INCLUDING the
 *     case where the live block is a private (is_public=false) row the guest
 *     can't see — the caller must degrade gracefully, never tease it.
 *   • next — the first 'upcoming' block after current (or the first upcoming
 *     overall when nothing visible is live).
 */
export function pickTriggerNowNext<T extends MaybeRunStateBlock>(
  blocks: ReadonlyArray<T>,
  now: Date = new Date(),
): { current: T | null; next: T | null } | null {
  if (!hasRunShowSignal(blocks)) return null;
  const ordered = blocks.filter((b) => !dayWentPast(b, now)).sort(byProgramOrder);
  const currentIdx = ordered.findIndex((b) => b.run_state === 'live');
  const current = currentIdx >= 0 ? (ordered[currentIdx] ?? null) : null;
  const searchFrom = currentIdx >= 0 ? currentIdx + 1 : 0;
  const next =
    ordered
      .slice(searchFrom)
      .find((b) => (b.run_state ?? 'upcoming') === 'upcoming') ?? null;
  return { current, next };
}

/** Human "running 12 min late" / "8 min early" / "on time" label. */
export function driftLabel(driftMinutes: number | null): string | null {
  if (driftMinutes == null) return null;
  if (driftMinutes === 0) return 'on time';
  const n = Math.abs(driftMinutes);
  const unit = n === 1 ? 'min' : 'min';
  return driftMinutes > 0 ? `${n} ${unit} behind` : `${n} ${unit} ahead`;
}
