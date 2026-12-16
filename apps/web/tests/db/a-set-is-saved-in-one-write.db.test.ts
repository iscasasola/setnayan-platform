/**
 * 🪑 A JOINED SET IS SAVED IN ONE WRITE (seating QA, PR #9108; migration 20271387244169_commit_weld_is_one_write).
 * `commit_weld` saves every piece of a welded set — each table's x, y and rotation — in one transaction, after checking
 * the caller holds the seating editor lock. When any pose is bad, or the lock is not held, NOTHING moves.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
let couple = '';
let stranger = '';
let eventId = '';
let otherEvent = '';
let lockId = '';
const t: string[] = [];

async function reset(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`).catch(() => {});
}
async function asUser<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec('SET ROLE authenticated');
  try {
    return await fn();
  } finally {
    await reset();
  }
}
async function mkUser(label: string): Promise<string> {
  return (
    await db.query<{ id: string }>(
      `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', 'customer')) RETURNING id`,
      [`${label}@weld.test`],
    )
  ).rows[0]!.id;
}
async function mkEvent(owner: string): Promise<string> {
  const e = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Weld test', 'birthday', ((now() AT TIME ZONE 'Asia/Manila')::date + 60), 'day') RETURNING event_id`,
  );
  const id = e.rows[0]!.event_id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [id, owner]);
  return id;
}
const poseOf = async (tableId: string) =>
  (
    await db.query<{ x: string; y: string; r: number }>(
      `SELECT x_pos::text AS x, y_pos::text AS y, rotation_deg AS r FROM public.event_tables WHERE table_id = $1`,
      [tableId],
    )
  ).rows[0];
const weld = (uid: string, ev: string, lock: string | null, poses: unknown) =>
  asUser(uid, async () =>
    (await db.query<{ n: number }>(`SELECT public.commit_weld($1, $2, $3::jsonb) AS n`, [ev, lock, JSON.stringify(poses)])).rows[0]!.n,
  );

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  couple = await mkUser('couple');
  stranger = await mkUser('stranger');
  eventId = await mkEvent(couple);
  otherEvent = await mkEvent(stranger);
  const rows = await db.query<{ table_id: string }>(
    `INSERT INTO public.event_tables (event_id, table_label, table_type, capacity, sort_order, x_pos, y_pos)
     VALUES ($1, 'Table 1', 'round_10', 10, 1, 10, 10), ($1, 'Table 2', 'round_10', 10, 2, 20, 20),
            ($1, 'Table 3', 'round_10', 10, 3, 30, 30) RETURNING table_id`,
    [eventId],
  );
  t.push(...rows.rows.map((r) => r.table_id));
  const got = await asUser(couple, async () =>
    (await db.query<{ r: { status: string; lock_id: string } }>(`SELECT public.acquire_seating_editor_lock($1, 'A') AS r`, [eventId])).rows[0]!.r,
  );
  assert.equal(got.status, 'acquired');
  lockId = got.lock_id;
});

after(async () => {
  await db?.close();
});

test('the lock holder saves every piece in one call, clamped and normalised', async () => {
  const n = await weld(couple, eventId, lockId, [
    { tableId: t[0], xPct: 40, yPct: 41, rotationDeg: 90 },
    { tableId: t[1], xPct: 1000, yPct: -500, rotationDeg: -90 },
  ]);
  assert.equal(n, 2);
  assert.deepEqual(await poseOf(t[0]!), { x: '40', y: '41', r: 90 });
  assert.deepEqual(await poseOf(t[1]!), { x: '900', y: '-300', r: 270 });
  assert.deepEqual(await poseOf(t[2]!), { x: '30', y: '30', r: 0 }, 'a table outside the set does not move');
});

test('a bad pose anywhere in the batch refuses it, and nothing moves', async () => {
  await assert.rejects(
    weld(couple, eventId, lockId, [
      { tableId: t[0], xPct: 1, yPct: 1, rotationDeg: 0 },
      { tableId: t[1], xPct: 'left', yPct: 1, rotationDeg: 0 },
    ]),
    /weld pose must be a table id and numbers/,
  );
  await assert.rejects(
    weld(couple, eventId, lockId, [
      { tableId: t[0], xPct: 1, yPct: 1, rotationDeg: 0 },
      { tableId: 'not-a-uuid', xPct: 1, yPct: 1, rotationDeg: 0 },
    ]),
  );
  await assert.rejects(
    weld(couple, eventId, lockId, [
      { tableId: t[0], xPct: 1, yPct: 1, rotationDeg: 0 },
      { tableId: t[0], xPct: 2, yPct: 2, rotationDeg: 0 },
    ]),
    /appears twice/,
  );
  await assert.rejects(weld(couple, eventId, lockId, []), /empty weld batch/);
  assert.deepEqual(await poseOf(t[0]!), { x: '40', y: '41', r: 90 }, 'the first piece did not move either');
});

test('without the seating lock nothing moves', async () => {
  await assert.rejects(
    weld(stranger, eventId, null, [{ tableId: t[0], xPct: 5, yPct: 5, rotationDeg: 0 }]),
    /seating_lock_not_held/,
  );
  await assert.rejects(
    weld(couple, eventId, '00000000-0000-0000-0000-000000000000', [{ tableId: t[0], xPct: 5, yPct: 5, rotationDeg: 0 }]),
    /seating_lock_not_held/,
    'a lock pinned to another lock id is refused',
  );
  assert.deepEqual(await poseOf(t[0]!), { x: '40', y: '41', r: 90 });
});

test("a lock on your own event never reaches another event's tables", async () => {
  const got = await asUser(stranger, async () =>
    (await db.query<{ r: { status: string; lock_id: string } }>(`SELECT public.acquire_seating_editor_lock($1, 'B') AS r`, [otherEvent])).rows[0]!.r,
  );
  assert.equal(got.status, 'acquired');
  const n = await weld(stranger, otherEvent, got.lock_id, [{ tableId: t[0], xPct: 5, yPct: 5, rotationDeg: 0 }]);
  assert.equal(n, 0);
  assert.deepEqual(await poseOf(t[0]!), { x: '40', y: '41', r: 90 });
});

test('anon cannot call it; signed-in callers can (their RLS decides what they reach)', async () => {
  const grants = await db.query<{ grantee: string }>(
    `SELECT grantee FROM information_schema.routine_privileges
      WHERE routine_schema = 'public' AND routine_name = 'commit_weld' AND privilege_type = 'EXECUTE'`,
  );
  const who = new Set(grants.rows.map((r) => r.grantee));
  assert.ok(who.has('authenticated'));
  assert.ok(!who.has('anon') && !who.has('PUBLIC'));
});
