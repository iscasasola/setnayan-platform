import test from 'node:test';
import assert from 'node:assert/strict';
import { ownPartsAhead } from './day-program-tiles';
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { dayNowNext } from './day-moment';
import { nextAdvanceAction, remainingBlockCount } from './floor-command';
import { withTheRunningPart } from './guests-running-part';
import { homeScheduleFrom, type HomeScheduleBlock } from './home-schedule';
import { deriveRunOfShow, markPartsBefore, partsAhead, type RunOfShowBlock, type RunState } from './run-of-show';

/** A REHEARSAL NOBODY STARTED IS NOT NEXT ON THE EVENT'S DAY: every screen names one next part. All synthetic. */

const DAY = '2026-12-12';
/** An instant by Manila's clock. */
const at = (clock: string) => new Date(`${clock}:00+08:00`);
const part = (block_id: string, start: string, run_state: RunState = 'upcoming'): RunOfShowBlock => ({
  block_id, label: block_id, start_at: `${start}:00+00:00`, end_at: null, location: null, run_state, actual_start_at: null, sort_order: 1, parent_block_id: null,
});
const program = (rehearsal: RunState = 'upcoming', setUp: RunState = 'done') => [
  part('rehearsal', '2026-12-11T15:00', rehearsal), part('run-through', '2026-12-11T17:00'),
  part('set-up', '2026-12-12T08:00', setUp), part('ceremony', '2026-12-12T15:00'), part('last-dance', '2026-12-12T23:30'), part('send-off', '2026-12-13T00:30'),
];

/** What each place names next, at one moment: the team's tools, the press, Home, and the guests' program. */
async function named(rows: RunOfShowBlock[], now: Date, eventDay: string | null) {
  const team = markPartsBefore(rows, eventDay);
  const press = nextAdvanceAction(team, now);
  const home = homeScheduleFrom({ blocks: team as unknown as HomeScheduleBlock[], tasks: [], openRequests: 0, bookedVendorIds: [], nowMs: now.getTime(), tz: 'Asia/Manila', today: DAY, dayOpen: true });
  const guests = await withTheRunningPart(events(eventDay), 'e1', rows, now.getTime());
  const nn = dayNowNext({ blocks: guests, eventTz: 'Asia/Manila', nowMs: now.getTime(), nowTrigger: true });
  return {
    team: deriveRunOfShow(team, now).next?.block_id,
    ahead: partsAhead(team, now)[0]?.block_id,
    press: press.kind === 'start' ? press.label : press.kind === 'finish' ? (press.nextLabel ?? undefined) : undefined,
    home: home.next[0]?.k,
    guests: nn.ordered[nn.upNextIndex]?.block_id,
  };
}
const everywhere = (id: string) => ({ team: id, ahead: id, press: id, home: id, guests: id });

function events(day: string | null, refuse = false): SupabaseClient {
  const read = (table: string) => {
    const b: Record<string, unknown> = {
      select: () => b, eq: () => b, not: () => b,
      maybeSingle: async () => (refuse ? { data: null, error: { message: 'refused' } } : { data: { event_date: day ?? '2026-12-01', event_date_precision: day ? 'day' : 'month', venue_latitude: null, venue_longitude: null }, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: table === 'events' ? null : [], error: null }).then(ok),
    };
    return b;
  };
  return { from: read } as unknown as SupabaseClient;
}

test('on the day, everybody names the day’s own next part', async () => {
  assert.deepEqual(await named(program(), at('2026-12-12T09:00'), DAY), everywhere('ceremony'));
  // Nothing of the day started yet: the press starts the day, not the rehearsal.
  const press = nextAdvanceAction(markPartsBefore(program('upcoming', 'upcoming'), DAY), at('2026-12-12T07:00'));
  assert.deepEqual(press, { kind: 'start', blockId: 'set-up', label: 'set-up' });
});

test('a rehearsal started and never ended is still on, and the day’s first part follows it', async () => {
  const rows = program('live', 'upcoming');
  assert.deepEqual(await named(rows, at('2026-12-12T07:00'), DAY), everywhere('set-up'));
  assert.equal(deriveRunOfShow(markPartsBefore(rows, DAY), at('2026-12-12T07:00')).current?.block_id, 'rehearsal');
});

test('at 00:30 after the day, last night’s parts are still next', async () => {
  const rows = program().map((b) => (b.block_id === 'ceremony' ? { ...b, run_state: 'done' as const } : b));
  assert.deepEqual(await named(rows, at('2026-12-13T00:30'), DAY), everywhere('last-dance'));
});

test('a two-day event: the first day’s part stays next on the second day', async () => {
  const rows = [part('walk-through', '2026-12-10T15:00'), part('welcome', '2026-12-11T17:00', 'done'), part('songs', '2026-12-11T19:00'), part('ceremony', '2026-12-12T15:00')];
  assert.deepEqual(await named(rows, at('2026-12-12T09:00'), '2026-12-11'), everywhere('songs'));
});

test('before the day a rehearsal runs, and with only a month chosen nothing is left out', async () => {
  const rows = program('done', 'upcoming');
  assert.deepEqual(await named(rows, at('2026-12-11T16:00'), DAY), everywhere('run-through'));
  assert.deepEqual(await named(program('done'), at('2026-12-12T09:00'), null), everywhere('run-through'));
});

test('what nobody started is not left to do, and the day can be over', () => {
  const rows = markPartsBefore(program().map((b) => (b.start_at < DAY ? b : { ...b, run_state: 'done' as const })), DAY);
  assert.equal(deriveRunOfShow(rows, at('2026-12-13T02:00')).allDone, true);
  assert.equal(remainingBlockCount(rows, at('2026-12-13T02:00')), 0);
  assert.equal(remainingBlockCount(rows, at('2026-12-11T10:00')), 2);
  // Only a rehearsal on the list, never started: nobody says that everything has run.
  const only = deriveRunOfShow(markPartsBefore([part('rehearsal', '2026-12-11T15:00')], DAY), at('2026-12-12T09:00'));
  assert.deepEqual([only.allDone, only.next], [false, null]);
});

test('a guest’s line says nothing of the event’s day before it comes, and a refused read leaves the lines as they were', async () => {
  const rows = program('done', 'upcoming');
  const before = await withTheRunningPart(events(DAY), 'e1', rows, at('2026-12-11T16:00').getTime());
  assert.ok(before.every((b) => b.before_event_day === undefined));
  const refused = await withTheRunningPart(events(DAY, true), 'e1', rows, at('2026-12-12T09:00').getTime());
  assert.ok(refused.every((b) => b.before_event_day === undefined));
});

test('a shop’s own part, and the part the change sheet opens on, are the day’s own', () => {
  const rows = markPartsBefore(program(), DAY);
  const own = rows.map((b) => b.block_id);
  const onDay = ownPartsAhead(rows, own, at('2026-12-12T09:00'));
  assert.ok(onDay.length > 0 && onDay.every((b) => b.start_at >= DAY));
  assert.equal(ownPartsAhead(rows, own, at('2026-12-11T10:00')).length, rows.length - 1, 'before the day, a rehearsal is ahead too');
  const sheet = readFileSync(new URL('../app/vendor-dashboard/on-the-day/live/[eventId]/_components/floor-command/change-the-schedule.tsx', import.meta.url), 'utf8');
  assert.match(sheet, /run_state === 'live'\) \?\? movable\.find\(\(p\) => !dayWentPast\(p\)\) \?\? movable\[0\]/);
});

test('every read that names "next" marks its rows', () => {
  for (const f of [
    'app/_actions/run-of-show.ts', 'app/join/crew/[token]/page.tsx', 'app/dashboard/[eventId]/page.tsx', 'app/dashboard/[eventId]/schedule/page.tsx',
    'app/vendor-dashboard/clients/[eventId]/page.tsx', 'app/vendor-dashboard/on-the-day/live/[eventId]/_components/stage-script/stage-script.tsx', 'lib/home-schedule.server.ts', 'lib/guests-running-part.ts',
  ]) assert.match(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), /markPartsBefore\(/, f);
  assert.match(readFileSync(new URL('../app/api/live/run-of-show/[eventId]/route.ts', import.meta.url), 'utf8'), /before_event_day:/);
});
