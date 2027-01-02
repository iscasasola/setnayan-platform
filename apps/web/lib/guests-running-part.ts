import type { SupabaseClient } from '@supabase/supabase-js';
import { markPartsBefore, plannedInstant } from '@/lib/run-of-show';
import { venueNowMs } from '@/lib/schedule';
import { readEventFirstDay } from '@/lib/event-first-day';

/**
 * 🕰 THE PART THE GUESTS ARE IN (owner, 2 Jan 2027: the guests' "Happening now" follows the started part).
 *
 * The team can start a moment guests don't read. The chapter around it is still where the day is, so the server hands
 * that chapter out as running, in the same field and the same shape as a chapter somebody started itself:
 *   · a line of the guests' own that is running always wins, and nothing is asked;
 *   · the chapter's start is its own: the one already shown for it, else its planned time. The moment's never leaves here;
 *   · a start goes out to the minute, for every line alike;
 *   · a part with no chapter on the guests' schedule changes nothing: they read the day as before.
 *
 * EVERY server read of the guests' schedule that says what is running ends in this one function (`fetchPublicScheduleBlocks`,
 * `/api/live/run-of-show`, `fetchRunOfShowBlocks(…, true)`, the event's pulse), so they can't tell guests two things.
 * 🔒 `admin` is the service client; only chapter ids are read. A read that fails leaves the lines as they were.
 */
export type GuestLine = {
  block_id: string;
  start_at: string;
  parent_block_id?: string | null;
  run_state?: string | null;
  actual_start_at?: string | null;
  actual_end_at?: string | null;
  before_event_day?: string | null;
};

const MINUTE = 60_000;
/** Parts run on their day: with no chapter within two days of now, nothing is asked. */
const NEAR_MS = 48 * 60 * MINUTE;

const toTheMinute = (ms: number): string => new Date(Math.floor(ms / MINUTE) * MINUTE).toISOString();

function startedToTheMinute<T extends GuestLine>(line: T): T {
  const ms = line.actual_start_at ? Date.parse(line.actual_start_at) : NaN;
  return Number.isFinite(ms) ? { ...line, actual_start_at: toTheMinute(ms) } : line;
}

/** The chapter as guests read it while a part inside it runs: what a chapter started itself looks like. Pure. */
export function asStartedChapter<T extends GuestLine>(chapter: T, tz: string): T {
  const planned = plannedInstant(chapter.start_at, tz);
  return {
    ...chapter,
    run_state: 'live',
    actual_start_at: chapter.actual_start_at ?? (planned === null ? null : toTheMinute(planned)),
    ...('actual_end_at' in chapter ? { actual_end_at: null } : {}),
  };
}

export async function withTheRunningPart<T extends GuestLine>(
  admin: SupabaseClient,
  eventId: string,
  lines: readonly T[],
  now: number = Date.now(),
): Promise<T[]> {
  return withoutWaitingForABygonePart(admin, eventId, await withTheRunningPartOnly(admin, eventId, lines, now), now);
}

/** A part of a day before the event that nobody started is never the guests' next (`dayWentPast`). Asked only when an
 *  earlier day's part still waits; the event's day goes out only once it has come. */
async function withoutWaitingForABygonePart<T extends GuestLine>(admin: SupabaseClient, eventId: string, lines: T[], now: number): Promise<T[]> {
  const today = new Date(venueNowMs(undefined, new Date(now))).toISOString().slice(0, 10);
  if (!lines.some((b) => (b.run_state ?? 'upcoming') === 'upcoming' && b.start_at.slice(0, 10) < today)) return lines;
  const day = await readEventFirstDay(admin, eventId);
  return day && day <= today ? markPartsBefore(lines, day) : lines;
}

async function withTheRunningPartOnly<T extends GuestLine>(admin: SupabaseClient, eventId: string, lines: readonly T[], now: number): Promise<T[]> {
  const shown = lines.map(startedToTheMinute);
  if (shown.some((b) => b.run_state === 'live')) return shown;
  if (!shown.some((b) => b.parent_block_id == null && Math.abs(Date.parse(b.start_at) - now) < NEAR_MS)) return shown;
  const { data, error } = await admin
    .from('event_schedule_blocks')
    .select('parent_block_id')
    .eq('event_id', eventId)
    .eq('run_state', 'live')
    .not('parent_block_id', 'is', null);
  if (error) {
    console.error('[supabase-error] lib/guests-running-part.ts · from:event_schedule_blocks.select', error);
    return shown;
  }
  const running = new Set((data ?? []).map((b) => (b as { parent_block_id: string }).parent_block_id));
  if (!shown.some((b) => b.parent_block_id == null && running.has(b.block_id))) return shown;
  const { data: place, error: placeError } = await admin.from('events').select('venue_latitude, venue_longitude').eq('event_id', eventId).maybeSingle();
  if (placeError || !place) {
    if (placeError) console.error('[supabase-error] lib/guests-running-part.ts · from:events.select', placeError);
    return shown;
  }
  // Loaded when it is needed: the map of time zones never rides along with a page that only formats a schedule.
  const { venueZoneFromCoords } = await import('@/lib/venue-zone');
  const at = place as { venue_latitude: number | null; venue_longitude: number | null };
  const tz = venueZoneFromCoords(at.venue_latitude, at.venue_longitude);
  return shown.map((b) => (b.parent_block_id == null && running.has(b.block_id) ? asStartedChapter(b, tz) : b));
}
