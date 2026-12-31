/**
 * A SCHEDULE KEEPS ITS DAY WHILE THE DATE IS OPEN (20271417500468). A host who lets an exact day go (a few dates, a month,
 * nothing) and later picks another one moves every line together, as from one exact day to another. Proven on the schema
 * as shipped, through the real `moveScheduleWithDate`, as the person's own session.
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import type { SupabaseClient } from '@supabase/supabase-js';
// Side effect: installs the `server-only` shim, so the real server module below can be imported.
import './supabase-over-pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
let lib: typeof import('../../lib/ceremony-time.server');
let couple = '';
let E = '';

const one = async <T>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows[0]!;
async function reset() {
  await db.exec('RESET ROLE').catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`).catch(() => {});
}
async function as(uid: string, sql: string, p: unknown[]): Promise<{ data: unknown; error: { message: string } | null }> {
  try {
    await setAuthUid(db, uid);
    await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
    await db.exec('SET ROLE authenticated');
    return { data: (await db.query<{ r: unknown }>(sql, p)).rows[0]?.r ?? null, error: null };
  } catch (e) {
    return { data: null, error: { message: (e as Error).message } };
  } finally {
    await reset();
  }
}
const client = (uid: string) =>
  ({
    rpc: (name: string, a: { p_event_id: string; p_to_day: string }) => {
      assert.equal(name, 'move_event_schedule_with_date');
      return as(uid, 'SELECT public.move_event_schedule_with_date(p_event_id => $1, p_to_day => $2) AS r', [a.p_event_id, a.p_to_day]);
    },
  }) as unknown as SupabaseClient;

const day = (d: string) => db.query(`UPDATE public.events SET event_date = $2, event_date_precision = 'day' WHERE event_id = $1`, [E, d]);
const month = (m: string) => db.query(`UPDATE public.events SET event_date = $2, event_date_precision = 'month' WHERE event_id = $1`, [E, `${m}-01`]);
const fewDates = () => db.query(`UPDATE public.events SET event_date = NULL WHERE event_id = $1`, [E]);
const line = (label: string, at: string, end: string | null = null) =>
  db.query(`INSERT INTO public.event_schedule_blocks (event_id, label, start_at, end_at, block_type) VALUES ($1, $2, $3, $4, 'custom')`, [E, label, `${at}Z`, end && `${end}Z`]);
const put = (label: string, at: string) =>
  db.query(`UPDATE public.event_schedule_blocks SET start_at = $3 WHERE event_id = $1 AND label = $2`, [E, label, `${at}Z`]);
const lines = async () =>
  (await db.query<{ l: string }>(`SELECT label || ' ' || to_char(start_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS l FROM public.event_schedule_blocks WHERE event_id = $1 ORDER BY start_at, label`, [E])).rows.map((r) => r.l);
const recorded = async () =>
  (await db.query<{ d: string }>(`SELECT anchor_day::text AS d FROM public.event_schedule_day_anchor WHERE event_id = $1`, [E])).rows[0]?.d ?? null;
/** The new day is picked: the date is written, then the Schedule asked to follow, as the date's own door does. */
const pick = async (d: string, who = couple) => {
  await day(d);
  return lib.moveScheduleWithDate({ supabase: client(who), eventId: E, fromDay: null, toDay: d });
};
const person = async (email: string) =>
  (await one<{ id: string }>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', 'customer')) RETURNING id`, [email])).id;

before(async () => {
  db = (await createReplayedDb()).db;
  await reset();
  lib = await import('../../lib/ceremony-time.server');
  couple = await person('open-date-couple@schedule.test');
});
after(async () => {
  await reset();
  await db?.close?.();
});
beforeEach(async () => {
  E = (await one<{ e: string }>(`INSERT INTO public.events (display_name, event_type, ceremony_type, event_date, event_date_precision) VALUES ('Open date', 'wedding', 'civil', '2031-02-23', 'day') RETURNING event_id AS e`)).e;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [E, couple]);
});

test('an exact day, a month, another exact day: every line moves together and keeps its time', async () => {
  await line('Hair', '2031-02-23 04:00');
  await line('Ceremony', '2031-02-23 15:00', '2031-02-23 16:00');
  await line('Send-off', '2031-02-24 01:00');
  await month('2031-08');
  assert.equal(await recorded(), '2031-02-23');
  assert.deepEqual(await pick('2031-08-20'), { ok: true, status: 'moved', moved: 3 });
  assert.deepEqual(await lines(), ['Hair 2031-08-20 04:00', 'Ceremony 2031-08-20 15:00', 'Send-off 2031-08-21 01:00']);
  // The move's own shift is not a move by hand: the record is the new day, and asking again moves nothing.
  assert.equal(await recorded(), '2031-08-20');
  assert.deepEqual(await pick('2031-08-20'), { ok: true, status: 'aligned', moved: 0 });
});

test('the same through a few dates, and through both', async () => {
  await line('Ceremony', '2031-02-23 15:00');
  await fewDates();
  await month('2031-09');
  await fewDates();
  assert.deepEqual(await pick('2031-09-06'), { ok: true, status: 'moved', moved: 1 });
  assert.deepEqual(await lines(), ['Ceremony 2031-09-06 15:00']);
});

test('nine moved by hand and one left: the record goes and nothing moves again', async () => {
  for (let n = 0; n < 10; n++) await line(`L${n}`, `2031-02-23 1${n}:00`);
  await month('2031-08');
  for (let n = 0; n < 9; n++) {
    await put(`L${n}`, `2031-08-20 1${n}:00`);
    assert.equal(await recorded(), null);
  }
  const before = await lines();
  // The host is at it: nothing moves, and nothing is said.
  assert.deepEqual(await pick('2031-08-20'), { ok: true, status: 'unchanged', moved: 0 });
  assert.deepEqual(await lines(), before);
});

test('while the date is open a changed time, a line past midnight, a new line and a removed one keep the record', async () => {
  await line('Hair', '2031-02-23 08:00');
  await line('Dinner', '2031-02-23 18:00');
  await line('Send-off', '2031-02-23 23:30');
  await month('2031-08');
  await put('Dinner', '2031-02-23 19:00');
  await put('Send-off', '2031-02-24 00:30');
  await line('Toast', '2031-02-23 20:00');
  await db.query(`DELETE FROM public.event_schedule_blocks WHERE event_id = $1 AND label = 'Hair'`, [E]);
  assert.equal(await recorded(), '2031-02-23');
  assert.deepEqual(await pick('2031-08-20'), { ok: true, status: 'moved', moved: 3 });
  assert.deepEqual(await lines(), ['Dinner 2031-08-20 19:00', 'Toast 2031-08-20 20:00', 'Send-off 2031-08-21 00:30']);
});

test('when the last line of that day is removed, the record goes', async () => {
  await line('Ceremony', '2031-02-23 15:00');
  await month('2031-08');
  await db.query(`DELETE FROM public.event_schedule_blocks WHERE event_id = $1`, [E]);
  assert.equal(await recorded(), null);
  assert.deepEqual(await pick('2031-08-20'), { ok: true, status: 'unchanged', moved: 0 }, 'an empty Schedule is nothing to report');
});

test('A, a month, A again: the Schedule already stands there', async () => {
  await line('Ceremony', '2031-02-23 15:00');
  await month('2031-08');
  assert.deepEqual(await pick('2031-02-23'), { ok: true, status: 'aligned', moved: 0 });
  assert.deepEqual(await lines(), ['Ceremony 2031-02-23 15:00']);
});

test('A to B without a move, a month, then C: it moves from A, where it stands', async () => {
  await line('Ceremony', '2031-02-23 15:00');
  await day('2031-03-10');
  await month('2031-08');
  assert.equal(await recorded(), '2031-02-23');
  assert.deepEqual(await pick('2031-08-20'), { ok: true, status: 'moved', moved: 1 });
  assert.deepEqual(await lines(), ['Ceremony 2031-08-20 15:00']);
});

test('a two-day event through a month: day two stays day two, also after a line went from one day to the other', async () => {
  await db.query(`UPDATE public.events SET event_days = 2, event_end_date = '2031-02-24' WHERE event_id = $1`, [E]);
  await line('Ceremony', '2031-02-23 15:00');
  await line('Games', '2031-02-23 17:00');
  await line('Brunch', '2031-02-24 10:00');
  await db.query(`UPDATE public.events SET event_end_date = NULL WHERE event_id = $1`, [E]);
  await month('2031-08');
  await put('Games', '2031-02-24 14:00');
  assert.deepEqual(await pick('2031-08-20'), { ok: true, status: 'moved', moved: 3 });
  assert.deepEqual(await lines(), ['Ceremony 2031-08-20 15:00', 'Brunch 2031-08-21 10:00', 'Games 2031-08-21 14:00']);
});

test('where the old day isn’t known nothing is guessed: one old day, several, some on the new day, none at all', async () => {
  await month('2031-08');
  await line('Ceremony', '2031-04-05 15:00');
  await line('Send-off', '2031-04-06 01:00');
  assert.equal(await recorded(), null);
  // One day (its night counts with it): the date's own sentence.
  assert.deepEqual(await pick('2031-08-20'), { ok: false, error: 'no-anchor' });
  await month('2031-08');
  await line('Brunch', '2031-04-06 10:00');
  assert.deepEqual(await pick('2031-08-20'), { ok: false, error: lib.SCHEDULE_ON_OLD_DAYS });
  const before = await lines();
  await month('2031-08');
  await line('Late party', '2031-08-21 01:00');
  assert.deepEqual(await pick('2031-08-20'), { ok: true, status: 'unchanged', moved: 0 }, 'a line on the new day or its night: the host is at it');
  assert.deepEqual(await lines(), [...before, 'Late party 2031-08-21 01:00']);
});

test('an older row whose day was never marked as one counts when a line stands on it', async () => {
  await db.query(`UPDATE public.events SET event_date_precision = 'year' WHERE event_id = $1`, [E]);
  await db.query(`DELETE FROM public.event_schedule_day_anchor WHERE event_id = $1`, [E]);
  await line('Ceremony', '2031-02-23 15:00');
  assert.deepEqual(await pick('2031-08-20'), { ok: true, status: 'moved', moved: 1 });
});

test('a helper with edit on the Schedule moves it; one who only looks, and a stranger, do not', async () => {
  await line('Ceremony', '2031-02-23 15:00');
  const [edits, looks, stranger] = [await person('open-date-edit@schedule.test'), await person('open-date-view@schedule.test'), await person('open-date-none@schedule.test')];
  for (const [uid, level] of [[edits, 'edit'], [looks, 'view']] as const) {
    await db.query(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json)
       VALUES ($1, $2, 'wedding_planner_external', now(), jsonb_build_object('areas', jsonb_build_object('schedule', $3::text)))`,
      [E, uid, level],
    );
  }
  await month('2031-08');
  for (const uid of [looks, stranger]) {
    const r = await pick('2031-08-20', uid);
    assert.match(r.ok ? 'moved' : r.error, /not_allowed/);
    assert.deepEqual(await lines(), ['Ceremony 2031-02-23 15:00']);
  }
  assert.deepEqual(await pick('2031-08-20', edits), { ok: true, status: 'moved', moved: 1 });
});
