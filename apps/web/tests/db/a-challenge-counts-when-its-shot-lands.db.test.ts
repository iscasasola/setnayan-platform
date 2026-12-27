/**
 * 🏆 A CHALLENGE COUNTS WHEN ITS SHOT LANDS — the guest lane's own function (`completeMissionWithShot`) against the
 * REAL replayed schema and the REAL `papic_complete_mission`, so every rule below is Postgres's answer:
 *   1 · the shot counts it once, however often it is told, and a "yes, share" given in between stays;
 *   2 · a retake replaces it and starts private; a late older shot never takes a newer one's place;
 *   3 · another celebration's challenge, another guest's, a removed one and another guest's photo count nothing —
 *       and nothing is thrown, so the shot itself is kept.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
process.env.NEXT_PUBLIC_PAPIC_GAMES_V1 = 'true';
import './supabase-over-pglite';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createReplayedDb, type ReplayResult } from './replay-migrations';
import { createPgliteRestClient } from './pglite-postgrest';
import { completeMissionWithShot, readMissionId } from '../../lib/papic-games';

let replay: ReplayResult;
let db: PGlite;
let admin: SupabaseClient;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  const rest = await createPgliteRestClient(db);
  // PostgREST answers a function that returns one value with the value itself; the stand-in hands back its row.
  const rpc = async (fn: string, args: Record<string, unknown>) => {
    const { data, error } = await rest.rpc(fn, args);
    return { data: error ? null : ((data as unknown as Array<Record<string, unknown>>)[0]?.[fn] ?? null), error };
  };
  admin = { from: rest.from, rpc } as unknown as SupabaseClient;
});
after(async () => {
  await db?.close();
});

const one = async (sql: string, vals: unknown[]) => Object.values((await db.query<Record<string, string>>(sql, vals)).rows[0]!)[0]!;
const event = () =>
  one(`INSERT INTO public.events (display_name, event_type, event_date) VALUES ('Shots', 'birthday', CURRENT_DATE + 30) RETURNING event_id`, []);
const guest = (eventId: string) =>
  one(
    `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category) VALUES ($1,'Shot','Guest','both','friends') RETURNING guest_id`,
    [eventId],
  );
const mission = (eventId: string, target: string | null = null) =>
  one(
    `INSERT INTO public.papic_missions (event_id, mission_type, source, prompt, target_guest_id) VALUES ($1,'prompt','couple','A toast.',$2) RETURNING mission_id`,
    [eventId, target],
  );
const shot = (eventId: string, guestId: string, minute: number) =>
  one(
    `INSERT INTO public.papic_guest_captures (event_id, guest_id, r2_object_key, captured_at) VALUES ($1,$2,$3, NOW() - INTERVAL '1 hour' + ($4::int * INTERVAL '1 minute')) RETURNING capture_id`,
    [eventId, guestId, `k-${guestId}-${minute}-${Math.random()}`, minute],
  );
const completions = async (missionId: string) =>
  (
    await db.query<{ guest_id: string; capture_id: string; consent_to_share: boolean }>(
      `SELECT guest_id, capture_id, consent_to_share FROM public.papic_mission_completions WHERE mission_id = $1`,
      [missionId],
    )
  ).rows;

test('1 · counted once, however often it is told, and the share answer given in between stays', async () => {
  const e = await event();
  const g = await guest(e);
  const m = await mission(e);
  const c = await shot(e, g, 1);
  assert.equal(await completeMissionWithShot(admin, { guestId: g, missionId: m, captureId: c }), true);
  assert.deepEqual(await completions(m), [{ guest_id: g, capture_id: c, consent_to_share: false }]);
  await db.query(`UPDATE public.papic_mission_completions SET consent_to_share = true WHERE mission_id = $1`, [m]);
  assert.equal(await completeMissionWithShot(admin, { guestId: g, missionId: m, captureId: c }), true);
  assert.deepEqual(await completions(m), [{ guest_id: g, capture_id: c, consent_to_share: true }]);
});

test('2 · a retake replaces it and starts private; a late older shot does not take its place', async () => {
  const e = await event();
  const g = await guest(e);
  const m = await mission(e);
  const older = await shot(e, g, 1);
  const first = await shot(e, g, 2);
  const retake = await shot(e, g, 3);
  await completeMissionWithShot(admin, { guestId: g, missionId: m, captureId: first });
  await db.query(`UPDATE public.papic_mission_completions SET consent_to_share = true WHERE mission_id = $1`, [m]);
  assert.equal(await completeMissionWithShot(admin, { guestId: g, missionId: m, captureId: older }), true, 'the challenge IS counted');
  assert.deepEqual(await completions(m), [{ guest_id: g, capture_id: first, consent_to_share: true }]);
  assert.equal(await completeMissionWithShot(admin, { guestId: g, missionId: m, captureId: retake }), true);
  assert.deepEqual(await completions(m), [{ guest_id: g, capture_id: retake, consent_to_share: false }]);
});

test('3 · a challenge that is not this guest’s to play counts nothing, and nothing is thrown', async () => {
  const e = await event();
  const g = await guest(e);
  const other = await guest(e);
  const mine = await shot(e, g, 1);
  const theirs = await shot(e, other, 1);
  const elsewhere = await mission(await event());
  const forOther = await mission(e, other);
  const hidden = await mission(e);
  await db.query(`UPDATE public.papic_missions SET is_active = false WHERE mission_id = $1`, [hidden]);
  const open = await mission(e);
  for (const m of [elsewhere, forOther, hidden]) {
    assert.equal(await completeMissionWithShot(admin, { guestId: g, missionId: m, captureId: mine }), false);
    assert.deepEqual(await completions(m), []);
  }
  assert.equal(await completeMissionWithShot(admin, { guestId: g, missionId: open, captureId: theirs }), false);
  assert.deepEqual(await completions(open), []);
  // …and the same challenge IS theirs to play with their own shot (positive control).
  assert.equal(await completeMissionWithShot(admin, { guestId: g, missionId: open, captureId: mine }), true);
  assert.equal(await completeMissionWithShot(admin, { guestId: other, missionId: forOther, captureId: theirs }), true);
});

test('4 · a database that cannot be reached is "not counted", never an error', async () => {
  const broken = { from: () => { throw new Error('down'); } } as unknown as SupabaseClient;
  assert.equal(await completeMissionWithShot(broken, { guestId: 'g', missionId: 'm', captureId: 'c' }), false);
});

test('5 · only an id is read as a challenge; an older page sends none', () => {
  assert.equal(readMissionId(undefined), null);
  assert.equal(readMissionId('x'), null);
  assert.equal(readMissionId('A2A2A2A2-0000-4000-8000-00000000000A'), 'A2A2A2A2-0000-4000-8000-00000000000A');
});
