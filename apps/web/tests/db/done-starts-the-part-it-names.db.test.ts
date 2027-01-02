/**
 * "DONE — START THE NEXT PART" STARTS THE PART IT NAMES. One order for the button (`byProgramOrder`) and the database
 * (`advance_schedule_block`): by time, a chapter before its moments, then the number, then id. Each program here is
 * pressed from its first part to its last: what the button names before a press is what the press lights.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';
import { byProgramOrder, deriveRunOfShow, markPartsBefore, type RunOfShowBlock } from '@/lib/run-of-show';
import { buildDefaultChapters } from '@/lib/schedule';

let replay: ReplayResult;
let db: ReplayResult['db'];
let host = '';

type Part = { label: string; at: string; n: number; in?: string; tba?: boolean };

async function event(parts: readonly Part[]): Promise<string> {
  await db.exec(`RESET ROLE`);
  await setAuthUid(db, null);
  const eventId = (await db.query<{ event_id: string }>(`INSERT INTO public.events (display_name, event_type) VALUES ('Next part', 'birthday') RETURNING event_id`)).rows[0]!.event_id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple') ON CONFLICT DO NOTHING`, [eventId, host]);
  await db.query(`DELETE FROM public.event_schedule_blocks WHERE event_id = $1`, [eventId]);
  const ids = new Map<string, string>();
  for (const p of [...parts].sort((a, b) => Number(Boolean(a.in)) - Number(Boolean(b.in)))) {
    const r = await db.query<{ block_id: string }>(
      `INSERT INTO public.event_schedule_blocks (event_id, label, start_at, sort_order, parent_block_id, time_tba, is_public) VALUES ($1, $2, $3, $4, $5, $6, NOT $6::boolean) RETURNING block_id`,
      [eventId, p.label, p.at, p.n, p.in ? ids.get(p.in) : null, p.tba ?? false],
    );
    if (!p.in) ids.set(p.label, r.rows[0]!.block_id);
  }
  await setAuthUid(db, host);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec(`SET ROLE authenticated`);
  return eventId;
}

const rows = async (eventId: string) =>
  (await db.query<RunOfShowBlock>(
    `SELECT block_id, label, to_char(start_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS start_at, NULL AS end_at, NULL AS location,
            run_state::text AS run_state, NULL AS actual_start_at, sort_order, parent_block_id
       FROM public.event_schedule_blocks b WHERE event_id = $1 AND NOT time_tba
        AND NOT EXISTS (SELECT 1 FROM public.event_schedule_blocks c WHERE c.block_id = b.parent_block_id AND c.time_tba)`,
    [eventId],
  )).rows;

/** Press what the button offers until it offers nothing; what ran, in order. */
async function pressThrough(eventId: string): Promise<string[]> {
  const ran: string[] = [];
  const count = (await rows(eventId)).length;
  for (let i = 0; i < count; i += 1) {
    const now = deriveRunOfShow(await rows(eventId));
    assert.ok(now.next, `after ${ran.at(-1)} the button names nothing, with parts left`);
    await db.query(`SELECT public.advance_schedule_block($1)`, [(now.current ?? now.next).block_id]);
    const then = deriveRunOfShow(await rows(eventId));
    assert.equal(then.current?.label, now.next.label, 'the part that started is the part the button named');
    assert.equal(then.current?.block_id, now.next.block_id);
    ran.push(now.next.label);
  }
  const last = deriveRunOfShow(await rows(eventId));
  await db.query(`SELECT public.advance_schedule_block($1)`, [last.current!.block_id]);
  assert.equal(deriveRunOfShow(await rows(eventId)).allDone, true);
  return ran;
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  host = (await db.query<{ id: string }>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ('host@next.test', '{"account_type":"customer"}') RETURNING id`)).rows[0]!.id;
});

after(async () => {
  await db?.close?.();
});

test('our own starting schedule, first to last: each chapter, then its moments, each once', async () => {
  const { chapters, moments } = buildDefaultChapters('catholic', '2027-03-01', null);
  const nameOf = new Map(chapters.map((c) => [c.key, c.label]));
  const eventId = await event([
    ...chapters.map((c) => ({ label: c.label, at: c.start_at, n: c.sort_order })),
    ...moments.map((m) => ({ label: `${nameOf.get(m.parent_key)}: ${m.label}`, at: m.start_at, n: m.sort_order, in: nameOf.get(m.parent_key) })),
  ]);
  const shown = chapters.flatMap((c) => [c.label, ...moments.filter((m) => m.parent_key === c.key).map((m) => `${c.label}: ${m.label}`)]);
  assert.ok(shown.length > 12, 'the starting schedule has its moments');
  assert.deepEqual(await pressThrough(eventId), shown);
});

test('a part whose time was changed runs at its new time, whatever number it kept', async () => {
  const eventId = await event([
    { label: 'Arrival', at: '2027-03-01T15:00:00Z', n: 10 },
    { label: 'Dinner', at: '2027-03-01T18:00:00Z', n: 20 },
    { label: 'Photos', at: '2027-03-01T16:00:00Z', n: 30 },
  ]);
  assert.deepEqual(await pressThrough(eventId), ['Arrival', 'Photos', 'Dinner']);
});

test('two chapters at one time run by their number, before the moments at that time', async () => {
  const eventId = await event([
    { label: 'Dinner', at: '2027-03-01T18:00:00Z', n: 300 },
    { label: 'Photo booth', at: '2027-03-01T18:00:00Z', n: 200 },
    { label: 'Grace', at: '2027-03-01T18:00:00Z', n: 5, in: 'Dinner' },
    { label: 'Cake', at: '2027-03-01T19:00:00Z', n: 1 },
  ]);
  assert.deepEqual(await pressThrough(eventId), ['Photo booth', 'Dinner', 'Grace', 'Cake']);
});

test('a part moved to before the one that is on is not lit by "next"; once the last is done, the button offers it', async () => {
  const eventId = await event([
    { label: 'Arrival', at: '2027-03-01T15:00:00Z', n: 10 },
    { label: 'Dinner', at: '2027-03-01T18:00:00Z', n: 20 },
  ]);
  const press = async () => {
    const now = deriveRunOfShow(await rows(eventId));
    await db.query(`SELECT public.advance_schedule_block($1)`, [(now.current ?? now.next)!.block_id]);
  };
  await press();
  await press();
  assert.equal(deriveRunOfShow(await rows(eventId)).current?.label, 'Dinner');
  await db.exec(`RESET ROLE`);
  await db.query(`INSERT INTO public.event_schedule_blocks (event_id, label, start_at, sort_order) VALUES ($1, 'Photos', '2027-03-01T16:00:00Z', 30)`, [eventId]);
  await db.exec(`SET ROLE authenticated`);
  await press();
  const now = deriveRunOfShow(await rows(eventId));
  assert.equal(now.current, null);
  assert.equal(now.next?.label, 'Photos');
  assert.equal(now.allDone, false);
  await press();
  await press();
  assert.equal(deriveRunOfShow(await rows(eventId)).allDone, true);
});

test('a chapter with no time, and its moments, are neither named nor lit', async () => {
  const eventId = await event([
    { label: 'Arrival', at: '2027-03-01T15:00:00Z', n: 10 },
    { label: 'Surprise', at: '2027-03-01T00:00:00Z', n: 20, tba: true },
    { label: 'The song', at: '2027-03-01T16:00:00Z', n: 10, in: 'Surprise' },
    { label: 'Dinner', at: '2027-03-01T18:00:00Z', n: 30 },
  ]);
  assert.deepEqual(await pressThrough(eventId), ['Arrival', 'Dinner']);
});

test('the program’s order is one list: sorting the rows gives what the presses gave', async () => {
  const eventId = await event([
    { label: 'B', at: '2027-03-01T18:00:00Z', n: 2 },
    { label: 'a moment', at: '2027-03-01T18:00:00Z', n: 1, in: 'B' },
    { label: 'A', at: '2027-03-01T18:00:00Z', n: 1 },
  ]);
  const sorted = (await rows(eventId)).sort(byProgramOrder).map((r) => r.label);
  assert.deepEqual(sorted, ['A', 'B', 'a moment']);
  assert.deepEqual(await pressThrough(eventId), sorted);
});

/** A day by its distance from today in Manila, and the program of an event on a chosen day (or a month). */
const dayAt = (n: number) => new Date(Date.now() + (8 + 24 * n) * 3_600_000).toISOString().slice(0, 10);
async function dated(first: number, last: number | null, parts: readonly (readonly [string, number, string])[], precision = 'day') {
  const eventId = await event(parts.map(([label, day, clock], n) => ({ label, at: `${dayAt(day)}T${clock}:00Z`, n })));
  await db.exec(`RESET ROLE`);
  await setAuthUid(db, null);
  await db.query(`UPDATE public.events SET event_date = $2, event_date_precision = $3, event_end_date = $4 WHERE event_id = $1`, [eventId, dayAt(first), precision, last === null ? null : dayAt(last)]);
  await setAuthUid(db, host);
  await db.exec(`SET ROLE authenticated`);
  const seen = async () => deriveRunOfShow(markPartsBefore(await rows(eventId), precision === 'month' ? null : dayAt(first)));
  /** Presses what the button offers; what it named next is what runs then. */
  const press = async () => {
    const was = await seen();
    await db.query(`SELECT public.advance_schedule_block($1)`, [(was.current ?? was.next)!.block_id]);
    const is = await seen();
    assert.equal(is.current?.label, was.next?.label, 'the part that started is the part the button named');
    return is.current?.label ?? null;
  };
  return { seen, press };
}

test('once the event’s day has come, a rehearsal nobody started is not next', async () => {
  const e = await dated(0, null, [['Rehearsal', -1, '15:00'], ['Rehearsal dinner', -1, '18:00'], ['Ceremony', 0, '15:00'], ['Dinner', 0, '18:00']]);
  assert.equal(await e.press(), 'Ceremony');
  assert.equal(await e.press(), 'Dinner');
  assert.equal(await e.press(), null);
  assert.equal((await e.seen()).allDone, true);
});

test('a rehearsal that was started and never ended still runs; the part after it is the day’s own', async () => {
  const e = await dated(0, null, [['Rehearsal', -1, '15:00'], ['Rehearsal dinner', -1, '18:00'], ['Ceremony', 0, '15:00']]);
  const first = (await e.seen()).next!;
  assert.equal(first.label, 'Ceremony');
  const rehearsal = (await db.query<{ block_id: string }>(`SELECT block_id FROM public.event_schedule_blocks WHERE label = 'Rehearsal' AND event_id = (SELECT event_id FROM public.event_schedule_blocks WHERE block_id = $1)`, [first.block_id])).rows[0]!;
  await db.query(`SELECT public.advance_schedule_block($1)`, [rehearsal.block_id]);
  const now = await e.seen();
  assert.deepEqual([now.current?.label, now.next?.label], ['Rehearsal', 'Ceremony']);
  assert.equal(await e.press(), 'Ceremony');
});

test('after midnight, last night’s parts are still next', async () => {
  const e = await dated(-1, null, [['Rehearsal', -2, '15:00'], ['Reception', -1, '18:00'], ['Last dance', -1, '23:30'], ['Send-off', 0, '00:30']]);
  assert.equal(await e.press(), 'Reception');
  assert.equal(await e.press(), 'Last dance');
  assert.equal(await e.press(), 'Send-off');
});

test('a two-day event: the first day’s parts stay next on the second', async () => {
  const e = await dated(-1, 0, [['Walk-through', -2, '15:00'], ['Welcome night', -1, '18:00'], ['Ceremony', 0, '15:00']]);
  assert.equal(await e.press(), 'Welcome night');
  assert.equal(await e.press(), 'Ceremony');
});

test('before the event’s day a rehearsal runs, and with only a month chosen nothing is left out', async () => {
  const parts = [['Rehearsal', -1, '15:00'], ['Rehearsal dinner', -1, '18:00'], ['Ceremony', 1, '15:00']] as const;
  for (const e of [await dated(1, null, parts), await dated(0, null, parts, 'month')]) {
    assert.equal(await e.press(), 'Rehearsal');
    assert.equal(await e.press(), 'Rehearsal dinner');
    assert.equal(await e.press(), 'Ceremony');
  }
});
