/**
 * lib/home-schedule.ts — HOME'S SCHEDULE WIDGET, AS FACTS (owner 2026-11-01, DECISION_LOG "SCHEDULE AND BUDGET GO TO
 * HOME" · "HOME PROTOTYPE APPROVED"; corpus SCHEDULE_CHAPTERS_BUILD_PLAN §5, approved prototype
 * `prototypes/home_frames_where_you_act_2026-11-01/`).
 *
 * Owner, verbatim: *"Happening now: chapter with exact schedule if there is"* · *"What's next: next schedule/s"* ·
 * *"Multiple schedules can run at the same time. So all happening now will show."* · and on the doors: *"Keep the
 * doors"*.
 *
 *   HAPPENING NOW — EVERY chapter running now (a chapter is a top-level `event_schedule_blocks` row, read through
 *                   `chaptersFromBlocks`), each with its running moment when one is (the "exact schedule"). Never only
 *                   the first: `pickTriggerNowNext` returns ONE block, which is why this reader exists (§5 ⚠).
 *   WHAT'S NEXT   — the next chapter, or all of them when they start together; then the group after ("Then").
 *   THE DOORS     — N to approve (open supplier requests) · Release (the last week, ◆ PRO on Free) · N need you (the
 *                   same person or crew in two places at once, `findTaskClashes`) · N owe times (a booked supplier the
 *                   schedule names on nothing yet).
 *
 * Pure: no React, no I/O, no clock of its own (`nowMs` is handed in). Every time is a WALL CLOCK at the venue
 * (`lib/schedule-chapters.ts`), compared with now only through `plannedInstant` — never a zone sum of its own.
 */
import { ownTimesNoticeWords } from './supplier-own-times';
import { TIME_TBA, chaptersFromBlocks, clockWords, findTaskClashes, wallDay, type Chapter, type MomentLike, type TaskRow } from '@/lib/schedule-chapters';
import { deriveRunOfShow, partsAhead, plannedInstant, type RunOfShowBlock, type RunState } from '@/lib/run-of-show';
import { blocksWithAClock } from '@/lib/supplier-schedule';

/** One stored block, as the widget reads it — chapters and their moments in ONE read (`HOME_SCHEDULE_FIELDS`). */
export type HomeScheduleBlock = {
  block_id: string;
  parent_block_id: string | null;
  label: string;
  start_at: string | null;
  end_at: string | null;
  location: string | null;
  spot: string | null;
  responsible_vendor_ids?: string[] | null;
  time_tba?: boolean | null;
  run_state?: RunState | null;
  actual_start_at?: string | null;
  sort_order?: number | null;
  before_event_day?: string | null;
} & Record<string, unknown>;

/**
 * One line of a face: the chapter (k) and when · what · where (v). `chapterId` is what a tap on it opens.
 * 📅 Today's "next on the schedule" fact (owner 3 Dec 2026, "TODAY, PLANNED SIMPLY") reads two more words off the same
 * line: `clock` — its start as the venue's wall clock ("6:00 AM", or "Time TBA") — and, for a chapter running now,
 * `until` — when it ends ("4:30 PM"; absent when the chapter keeps no end).
 */
export type HomeScheduleLine = { chapterId: string; k: string; v: string; clock?: string; until?: string };

export type HomeScheduleFacts = {
  /** How many chapters the event has — 0 = none yet (a measured zero: the read answered). */
  chapters: number;
  /** ⏰ How many of them keep no clock yet (`time_tba`) — Today says "N chapters need a time" when none has one. */
  untimed?: number;
  /** Every chapter running now, in start order. */
  now: HomeScheduleLine[];
  /** The next chapter(s) — every one starting at the same minute. */
  next: HomeScheduleLine[];
  /** The group after `next` (drawn only when nothing is running). */
  then: HomeScheduleLine[];
  /** Open supplier requests (`event_schedule_suggestions`, status open). */
  toApprove: number;
  /** Clashes — the same person or crew in two places at once. */
  needYou: number;
  /** Booked suppliers the schedule names on nothing yet. */
  oweTimes: number;
  /**
   * 🕕 The supplier who most recently set their OWN times (`supplier_own_times`, owner 16 Nov "SCHEDULE MODEL" rule 3):
   * their shop name and "Crew call 11:00 AM · arrives 12:00 PM · done 10:00 PM". Null = nobody has, or none is booked.
   */
  timesSet?: { shop: string; words: string } | null;
};

/** What a chapter is busy for: its own end, else its last moment's end or start, else one hour. */
function chapterEndMs(c: Chapter, kids: readonly HomeScheduleBlock[], tz: string): number | null {
  const start = plannedInstant(c.start_at, tz);
  if (start === null) return null;
  const own = c.end_at ? plannedInstant(c.end_at, tz) : null;
  if (own !== null && own > start) return own;
  let last = start;
  for (const k of kids) {
    const e = k.end_at ? plannedInstant(k.end_at, tz) : null;
    const s = k.start_at ? plannedInstant(k.start_at, tz) : null;
    last = Math.max(last, e ?? s ?? last);
  }
  return last > start ? last : start + 60 * 60_000;
}

const SHORT_DAY = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
/** "Sat, Nov 7" from a wall-clock day (its UTC components ARE the venue's day). */
function dayWords(iso: string): string {
  const d = wallDay(iso);
  if (!d) return '';
  const t = Date.parse(`${d}T00:00:00Z`);
  return Number.isFinite(t) ? SHORT_DAY.format(new Date(t)) : '';
}

function placeOf(b: { location: string | null; spot: string | null }): string | null {
  if (b.location && b.spot) return `${b.location} · ${b.spot}`;
  return b.location ?? b.spot ?? null;
}

/** The day as it is run: null until a part was started, then the running part and the parts after it. */
function startedDay(blocks: readonly HomeScheduleBlock[], now: Date): { current: RunOfShowBlock | null; ahead: RunOfShowBlock[] } | null {
  const parts = blocksWithAClock(blocks)
    .filter((b): b is HomeScheduleBlock & { start_at: string } => b.start_at !== null)
    .map((b): RunOfShowBlock => ({ ...b, run_state: b.run_state ?? 'upcoming', actual_start_at: b.actual_start_at ?? null, block_type: undefined }));
  const day = deriveRunOfShow(parts, now);
  return parts.length === 0 || day.notStarted ? null : { current: day.current, ahead: partsAhead(parts, now) };
}

/**
 * The event's blocks + what waits on the hosts → the widget's facts. `today` is the venue's day ("2026-12-12"): a line
 * on it says only its clock; any other day says "Sat, Nov 7 · 2:00 PM".
 */
export function homeScheduleFrom(i: {
  blocks: readonly HomeScheduleBlock[];
  tasks: readonly TaskRow[];
  openRequests: number;
  bookedVendorIds: readonly string[];
  nowMs: number;
  tz: string;
  today: string;
  /**
   * 📅 The event has NO date yet (walk 13 Nov 2026, F-W2-01). Its seeded blocks are stamped on a placeholder day —
   * `anchorIso` in `lib/schedule.ts` uses six months from the day they were seeded — so a day word on them is invented
   * ("Prep · Thu, May 13" for a couple who picked June 19). Undated, a line says its clock only, never a day.
   */
  undated?: boolean;
  /**
   * ▶ The Day is open (`eventClockOf(event).theDayOpen`, the Schedule page's own gate). Then, once a part was started,
   * now and next are the ones Schedule names (`deriveRunOfShow`) — never what the clock says should be on.
   */
  dayOpen?: boolean;
  /** 🕕 The supplier who last set their own times (`latestTimesSet`) — passed through to the card. */
  timesSet?: HomeScheduleFacts['timesSet'];
}): HomeScheduleFacts {
  const chapters = chaptersFromBlocks(i.blocks);
  const kidsOf = new Map<string, HomeScheduleBlock[]>();
  for (const b of i.blocks) {
    if (b.parent_block_id) kidsOf.set(b.parent_block_id, [...(kidsOf.get(b.parent_block_id) ?? []), b]);
  }
  const when = (iso: string) => {
    const clock = clockWords(iso);
    if (i.undated) return clock;
    return wallDay(iso) === i.today ? clock : [dayWords(iso), clock].filter(Boolean).join(' · ');
  };

  const run = i.dayOpen ? startedDay(i.blocks, new Date(i.nowMs)) : null;
  const now: HomeScheduleLine[] = [];
  const upcoming: Array<{ at: number; line: HomeScheduleLine }> = [];
  for (const c of chapters) {
    const kids = (kidsOf.get(c.block_id) ?? []).slice().sort((a, b) => String(a.start_at ?? '').localeCompare(String(b.start_at ?? '')));
    // ⏰ TIME TBA (#7151, `time_tba`): the chapter's DAY is known, its clock is not — never "happening now" (a guessed
    // midnight), and in What's next only from a later day, saying "Time TBA" in place of a clock.
    if (c.time_tba) {
      const day = wallDay(c.start_at);
      const dayStart = plannedInstant(`${day}T00:00`, i.tz);
      if (day > i.today && dayStart !== null) {
        upcoming.push({ at: dayStart, line: { chapterId: c.block_id, k: c.label, v: [i.undated ? null : dayWords(c.start_at), TIME_TBA, placeOf(c)].filter(Boolean).join(' · '), clock: TIME_TBA } });
      }
      continue;
    }
    const start = plannedInstant(c.start_at, i.tz);
    const end = chapterEndMs(c, kids, i.tz);
    if (start === null || end === null) continue;
    if (start <= i.nowMs && i.nowMs < end) {
      // The exact line: the moment running inside it, if one is (its end, else the next moment's start, else the chapter's).
      const running = kids.find((k, n) => {
        const ks = k.start_at ? plannedInstant(k.start_at, i.tz) : null;
        if (ks === null || ks > i.nowMs) return false;
        const ke = k.end_at ? plannedInstant(k.end_at, i.tz) : null;
        const after = kids[n + 1]?.start_at ? plannedInstant(kids[n + 1]!.start_at!, i.tz) : null;
        return i.nowMs < (ke ?? after ?? end);
      });
      const v = running
        ? [clockWords(running.start_at), running.label, placeOf(running)].filter(Boolean).join(' · ')
        : [clockWords(c.start_at), placeOf(c)].filter(Boolean).join(' · ');
      // Its end as the venue's clock: its own end, else its last moment's — never the one-hour guess.
      const lastKid = kids.at(-1);
      const until = clockWords(c.end_at) || clockWords(lastKid?.end_at ?? null) || '';
      now.push({ chapterId: c.block_id, k: c.label, v, clock: clockWords(c.start_at), ...(until ? { until } : {}) });
    } else if (start > i.nowMs) {
      upcoming.push({ at: start, line: { chapterId: c.block_id, k: c.label, v: [when(c.start_at), placeOf(c)].filter(Boolean).join(' · '), clock: clockWords(c.start_at) } });
    }
  }
  upcoming.sort((a, b) => a.at - b.at);
  const firstAt = upcoming[0]?.at;
  let next = upcoming.filter((u) => u.at === firstAt).map((u) => u.line);
  const thenAt = upcoming.find((u) => u.at !== firstAt)?.at;
  let then = thenAt === undefined ? [] : upcoming.filter((u) => u.at === thenAt).map((u) => u.line);
  if (run) {
    const line = (b: RunOfShowBlock): HomeScheduleLine => {
      const own = i.blocks.find((x) => x.block_id === b.block_id)!;
      return { chapterId: b.parent_block_id ?? b.block_id, k: b.label, v: [when(b.start_at), placeOf(own)].filter(Boolean).join(' · '), clock: clockWords(b.start_at) };
    };
    // No "until": the part's planned end says nothing once it runs by hand.
    now.splice(0, now.length, ...(run.current ? [line(run.current)] : []));
    next = run.ahead.slice(0, 1).map(line);
    then = run.ahead.slice(1, 2).map(line);
  }

  // ⚠ Clashes — every task placed on its moment and that moment's chapter (`findTaskClashes`, flagged never blocked).
  const byId = new Map(i.blocks.map((b) => [b.block_id, b]));
  const at = i.tasks.flatMap((task) => {
    const m = byId.get(task.block_id);
    if (!m || !m.start_at) return [];
    const moment: MomentLike = { block_id: m.block_id, start_at: m.start_at, end_at: m.end_at, location: m.location, spot: m.spot };
    const parent = m.parent_block_id ? byId.get(m.parent_block_id) : null;
    return [{ task, moment, chapter: parent ? { location: parent.location, spot: parent.spot } : null }];
  });
  const needYou = findTaskClashes(at).length;

  // Who the schedule names: tagged on a block, or holding a task.
  const named = new Set<string>();
  for (const b of i.blocks) for (const v of b.responsible_vendor_ids ?? []) named.add(v);
  for (const t of i.tasks) if (t.vendor_id) named.add(t.vendor_id);
  const oweTimes = new Set(i.bookedVendorIds.filter((v) => !named.has(v))).size;

  return { chapters: chapters.length, untimed: chapters.filter((c) => c.time_tba).length, now, next, then, toApprove: i.openRequests, needYou, oweTimes, timesSet: i.timesSet ?? null };
}

/** Release shows in the last week before the day, and on the day (plan §3b: "Release (one week out, Pro)"). */
export const RELEASE_DAYS_BEFORE = 7;
export function releaseOpen(daysToGo: number | null): boolean {
  return daysToGo !== null && daysToGo >= 0 && daysToGo <= RELEASE_DAYS_BEFORE;
}

/* ── 🕕 "Lumière Studio set their times" (owner 16 Nov "SCHEDULE MODEL", rule 3) ───────────────────────────── */

export type OwnTimesRow = { vendor_profile_id: string; call_clock: string | null; arrive_clock: string | null; done_clock: string | null; updated_at: string };

/** The newest row that still holds a time, from a shop on this event's list — its name and its times, as the drawing. */
export function latestTimesSet(
  rows: readonly OwnTimesRow[],
  vendors: readonly { vendor_name: string | null; marketplace_vendor_id: string | null }[],
): HomeScheduleFacts['timesSet'] {
  for (const r of rows) {
    const words = ownTimesNoticeWords({ call: r.call_clock, arrive: r.arrive_clock, done: r.done_clock });
    const shop = vendors.find((v) => v.marketplace_vendor_id === r.vendor_profile_id)?.vendor_name?.trim();
    if (words && shop) return { shop, words };
  }
  return null;
}
