import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ceremonyBlock } from '@/lib/print-pieces';
import { fromDatetimeLocalValue, toDatetimeLocalValue, wallClockDayShift } from '@/lib/schedule-datetime-local';

/**
 * 🕒 THE CEREMONY TIME TYPED UNDER THE DATE (owner 2026-10-04, "YES TO ALL" on
 * `prototypes/maker_venues_pin_and_time_2026-10-04_fable.html`, question 2):
 * *"On Apply, a 'Ceremony' block is made on the event date at that time if none
 * exists; if one exists, its time moves. If the date later moves, the ceremony
 * moves with it."*
 *
 * ONE SOURCE, TWO DOORS. The time is not stored anywhere new: it IS the start
 * of the Schedule's Ceremony block — the block the invitation prints
 * (`ceremonyBlock` · `blockTime`, lib/print-pieces.ts) and the Schedule shows.
 * The Maker drafts `ceremony_time` (`HUB_DRAFT_CEREMONY_TIME`); Apply calls
 * here. `start_at` holds the venue's WALL CLOCK in a UTC column, so every value
 * is built and read through `lib/schedule-datetime-local.ts` — never converted.
 *
 * Every write is the couple's OWN session (`event_schedule_blocks` RLS still
 * applies underneath), and every write asks for its rows back: a zero-row
 * UPDATE is success-shaped.
 */

type BlockRow = {
  block_id: string;
  block_type: string | null;
  start_at: string | null;
  end_at: string | null;
  parent_block_id: string | null;
  /** ⏰ The Schedule says the ceremony's time is not known yet (migration 20271300482585) — `start_at` is its DAY at 00:00. */
  time_tba: boolean | null;
};

const COLUMNS = 'block_id, block_type, start_at, end_at, parent_block_id, time_tba';

async function readCeremonyBlocks(supabase: SupabaseClient, eventId: string) {
  return supabase.from('event_schedule_blocks').select(COLUMNS).eq('event_id', eventId).eq('block_type', 'ceremony');
}

/**
 * The live ceremony: its time `HH:MM` (null = no ceremony, or no time yet) and
 * whether the Schedule marks that time TBA. Throws on a refused read — Apply
 * must never compare a draft against a guess.
 *
 * ⏰ A TIME-TBA CEREMONY HAS NO TIME (controller 2026-11-02, follow-up to #7158):
 * its `start_at` is the day at a placeholder 00:00, so it reads `time: null,
 * tba: true` — the box says "Time TBA" and stays empty, and a Save that
 * compares against this never sees a 00:00 to keep or write back.
 */
export async function readLiveCeremony(supabase: SupabaseClient, eventId: string): Promise<{ time: string | null; tba: boolean }> {
  const { data, error } = await readCeremonyBlocks(supabase, eventId);
  if (error) throw new Error(`Could not read the live ceremony time: ${error.message}`);
  const block = ceremonyBlock((data ?? []) as BlockRow[]);
  if (!block) return { time: null, tba: false };
  if (block.time_tba === true) return { time: null, tba: true };
  return { time: toDatetimeLocalValue(block.start_at).slice(11) || null, tba: false };
}

/** The live ceremony time, `HH:MM` — null when there is no ceremony or its time is TBA (`readLiveCeremony`). */
export async function readLiveCeremonyTime(supabase: SupabaseClient, eventId: string): Promise<string | null> {
  return (await readLiveCeremony(supabase, eventId)).time;
}

/** `iso` moved by `ms`, kept on the wall clock (pure epoch arithmetic on a UTC-written value). */
function shifted(iso: string | null, ms: number): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t + ms).toISOString() : iso;
}

/**
 * Put the Ceremony block at `day` `time` (both wall clock). `time` null = keep
 * the block's own time (the date moved, the time did not). Creates the block
 * when the Schedule has none and a time was given; otherwise moves the earliest
 * top-level ceremony — its end and its parts (the blocks inside it) by the same
 * amount, so its length and its order never change.
 *
 * Resolves `{ ok: true }` when the block stands where asked (or there was
 * nothing to move), else the reason.
 */
export async function placeCeremonyBlock({
  supabase,
  eventId,
  day,
  time,
  fromDay = null,
}: {
  supabase: SupabaseClient;
  eventId: string;
  /** YYYY-MM-DD — the event's day as it stands after Apply. */
  day: string;
  /** HH:MM, or null to keep the ceremony's own time. */
  time: string | null;
  /**
   * The day the event WAS on, when only the date moved: the ceremony follows
   * only if it stood on that day (a ceremony the couple put on another day —
   * a civil rite the week before — stays where they put it).
   */
  fromDay?: string | null;
}): Promise<{ ok: true; wrote: 'created' | 'moved' | 'none' } | { ok: false; error: string }> {
  const { data, error } = await readCeremonyBlocks(supabase, eventId);
  if (error) return { ok: false, error: error.message };
  const block = ceremonyBlock((data ?? []) as BlockRow[]);

  if (!block) {
    if (!time) return { ok: true, wrote: 'none' };
    const start = fromDatetimeLocalValue(`${day}T${time}`);
    if (!start) return { ok: false, error: 'bad-time' };
    const { data: rows, error: insErr } = await supabase
      .from('event_schedule_blocks')
      .insert({ event_id: eventId, label: 'Ceremony', block_type: 'ceremony', start_at: start, is_public: true })
      .select('block_id');
    if (insErr || !rows?.length) return { ok: false, error: insErr?.message ?? 'no-row' };
    return { ok: true, wrote: 'created' };
  }

  // ⏰ A TIME-TBA CEREMONY (migration 20271300482585): its 00:00 is a placeholder, never a time to keep. With no
  // typed time nothing is written (the date's move is `moveScheduleWithDate`'s job); a typed time is written and
  // clears the flag. Its parts do not walk — they were never measured from a real clock.
  const tba = block.time_tba === true;
  if (tba && !time) return { ok: true, wrote: 'none' };

  const current = toDatetimeLocalValue(block.start_at);
  if (!time && fromDay && current.slice(0, 10) !== fromDay) return { ok: true, wrote: 'none' };
  const next = fromDatetimeLocalValue(`${day}T${time ?? current.slice(11)}`);
  if (!next || !block.start_at) return { ok: false, error: 'bad-time' };
  const delta = Date.parse(next) - Date.parse(block.start_at);
  if (delta === 0 && !tba) return { ok: true, wrote: 'none' };

  const { data: moved, error: upErr } = await supabase
    .from('event_schedule_blocks')
    .update({
      start_at: next,
      end_at: tba ? null : shifted(block.end_at, delta),
      ...(tba ? { time_tba: false } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('block_id', block.block_id)
    .eq('event_id', eventId)
    .select('block_id');
  if (upErr || !moved?.length) return { ok: false, error: upErr?.message ?? 'no-row' };
  if (tba) return { ok: true, wrote: 'moved' };

  // Its parts walk with it.
  const { data: parts, error: partsErr } = await supabase
    .from('event_schedule_blocks')
    .select('block_id, start_at, end_at')
    .eq('event_id', eventId)
    .eq('parent_block_id', block.block_id);
  if (partsErr) return { ok: false, error: partsErr.message };
  for (const p of (parts ?? []) as Array<{ block_id: string; start_at: string | null; end_at: string | null }>) {
    if (!p.start_at) continue;
    const { error: pErr } = await supabase
      .from('event_schedule_blocks')
      .update({ start_at: shifted(p.start_at, delta), end_at: shifted(p.end_at, delta), updated_at: new Date().toISOString() })
      .eq('block_id', p.block_id)
      .eq('event_id', eventId);
    if (pErr) return { ok: false, error: pErr.message };
  }
  return { ok: true, wrote: 'moved' };
}

/**
 * 📅 THE WHOLE SCHEDULE FOLLOWS THE DATE (owner 2026-10-04, DECISION_LOG
 * "CHANGING THE EVENT DATE MOVES THE WHOLE SCHEDULE", verbatim: *"Yes if
 * possible"*). When Apply moves the event to `toDay`, EVERY block of the
 * event's Schedule — every type, parents and their parts alike, the
 * coordinator's own prep too — moves by the same number of days, each keeping
 * its own wall-clock time. Order, lengths and nesting are therefore unchanged.
 *
 * 🔒 ALL OR NOTHING, ONCE, AND FROM WHERE IT STANDS (2026-10-04, train-g audit
 * and review). ONE SQL function, `public.move_event_schedule_with_date`
 * (migration 20271264726195): one statement in one transaction, the event row
 * locked, run only once the live date IS `toDay`. The distance is measured
 * from the day the Schedule STANDS ON (`event_schedule_day_anchor`, seeded by
 * a trigger the first time an exact date changes) — never from a day the
 * caller names — so the same move asked twice finds it already there, and a
 * date sent back by a path that does not move the Schedule can never make a
 * real move be skipped. A HAND edit of the Schedule (the Schedule page, the
 * typed ceremony time) forgets that record, and the next exact date change
 * seeds it again from the day it changed FROM — so a move is never measured
 * from where the blocks no longer are. It checks the caller itself (the couple or a Schedule
 * edit delegate) and refuses anyone else. A failure means NOTHING moved.
 *
 * Answers, said as they are:
 *   · `moved`   — every block moved (`moved` = how many);
 *   · `aligned` — the Schedule already stands on `toDay` (a second Apply) — true;
 *   · `stale`   — the live date is no longer `toDay` (changed again meanwhile);
 *   · `no-anchor` — no day to measure from — nothing moved.
 * The last two are NOT ok: the host expected a move and none happened.
 *
 * It never creates or deletes a block — placing the ceremony at a typed time
 * stays `placeCeremonyBlock`'s job, run AFTER this one.
 *
 * Asked when the new day is exact (`YYYY-MM-DD`) and isn't the day before the save. A date that was a month, a few dates or
 * open (`fromDay` null) moves the Schedule from the day it stands on, which the database keeps meanwhile
 * (20271417500468). Where it doesn't know that day nothing moves, and that is NOT ok when no line stands on the new day
 * (`none_on_the_day`; `error` is then `SCHEDULE_ON_OLD_DAYS` unless all stand on ONE other day, `stands_on`). A first date
 * over an empty Schedule, or a Schedule the host has begun to move, is nothing to report.
 * The couple's OWN session calls it (the function reads `auth.uid()`).
 */
export type ScheduleMove =
  | { ok: true; status: 'moved' | 'aligned' | 'unchanged'; moved: number }
  | { ok: false; error: string };

/** Nothing moved, and the lines stand on several days, none of them the new one. */
export const SCHEDULE_ON_OLD_DAYS = 'old-days';

export async function moveScheduleWithDate({
  supabase,
  eventId,
  fromDay,
  toDay,
}: {
  supabase: SupabaseClient;
  eventId: string;
  /** YYYY-MM-DD the event was on before this save, or null when it was not one day (or the caller doesn't know). */
  fromDay: string | null;
  /** YYYY-MM-DD the event is on after this Apply, or null when it is not one day. */
  toDay: string | null;
}): Promise<ScheduleMove> {
  if (toDay === null || (fromDay !== null && wallClockDayShift(fromDay, toDay) === 0)) return { ok: true, status: 'unchanged', moved: 0 };
  const { data, error } = await supabase.rpc('move_event_schedule_with_date', {
    p_event_id: eventId,
    p_to_day: toDay,
  });
  if (error) return { ok: false, error: error.message };
  const answer = (data ?? {}) as { status?: unknown; moved?: unknown; stands_on?: unknown; none_on_the_day?: unknown };
  const moved = Number(answer.moved);
  if ((answer.status === 'moved' || answer.status === 'aligned') && Number.isInteger(moved) && moved >= 0) {
    return { ok: true, status: answer.status, moved };
  }
  if (fromDay === null && answer.status === 'no-anchor' && !answer.stands_on) {
    return answer.none_on_the_day === true ? { ok: false, error: SCHEDULE_ON_OLD_DAYS } : { ok: true, status: 'unchanged', moved: 0 };
  }
  return { ok: false, error: typeof answer.status === 'string' ? answer.status : 'no-answer' };
}
