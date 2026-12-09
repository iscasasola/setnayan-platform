/**
 * PAPIC: A STAGED SHOT LANDS ONCE. Migration 20271382259175, run against the
 * REPLAYED schema.
 *
 *   • papic_pending_records is service-role only. A signed-in user and an anon
 *     visitor can neither read nor write it, because it holds the identity that
 *     records a shot.
 *   • It stores only the token's sha-256 hex. A raw token, or anything that is
 *     not 64 hex characters, is refused, and one hash can sit on one row only.
 *   • One staged row per (lane, owner, shot, phase). A re-stage upserts.
 *   • The claim that /api/papic/landed sends (lib/papic-upload/landed.server.ts)
 *     is a compare-and-set on token_used_at, so a token works ONCE. A second
 *     claim with the same hash changes no row.
 *   • The ONE CLAIM per phase (lib/papic-upload/staged-claim.server.ts): the
 *     lease the phone's own record, the ping and the sweep all take is a
 *     compare-and-set on tried_at. Two recorders at once: one lease. A recorded
 *     phase cannot be leased. Only the holder whose lease is still the row's
 *     marks it recorded (a lease is never cleared; it runs out).
 *   • The sweep's order puts never-tried rows first, then the longest since a try.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import { createReplayedDb, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
let eventId = '';

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  const r = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type) VALUES ('a staged shot lands once', 'birthday') RETURNING event_id`,
  );
  eventId = r.rows[0]!.event_id;
});
after(async () => {
  await db?.close();
});

const OWNER = '6b2d8a0c-7f9d-4e1a-9b3c-4d5e6f708192';
const CCID = '7c3e9b1d-8a0e-4f2b-8c4d-5e6f70819203';
const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');

async function stage(over: Record<string, unknown> = {}): Promise<string | null> {
  const row = {
    lane: 'guest',
    owner_id: OWNER,
    client_capture_id: CCID,
    phase: 'record',
    land_token_hash: hashOf('token-record'),
    ...over,
  };
  try {
    await db.query(
      `INSERT INTO public.papic_pending_records (lane, event_id, owner_id, client_capture_id, phase, land_token_hash)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [row.lane, eventId, row.owner_id, row.client_capture_id, row.phase, row.land_token_hash],
    );
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

test('the service role stages a phase; the same phase of the same shot twice is refused (a re-stage upserts)', async () => {
  assert.equal(await stage(), null);
  assert.match((await stage({ land_token_hash: hashOf('another') })) ?? '', /papic_pending_records_phase_uniq|duplicate key/i);
});

test('only a sha-256 hex is stored, and one hash sits on one row only', async () => {
  assert.match((await stage({ phase: 'display', land_token_hash: 'raw-token-not-a-hash' })) ?? '', /papic_pending_records_token_chk/);
  assert.match((await stage({ phase: 'display', land_token_hash: hashOf('x').toUpperCase() })) ?? '', /papic_pending_records_token_chk/);
  assert.match((await stage({ phase: 'display' })) ?? '', /papic_pending_records_token_uniq|duplicate key/i);
});

test('it refuses an unknown lane or phase', async () => {
  assert.match((await stage({ lane: 'booth', land_token_hash: hashOf('l') })) ?? '', /papic_pending_records_lane_chk/);
  assert.match((await stage({ phase: 'poster', land_token_hash: hashOf('p') })) ?? '', /papic_pending_records_phase_chk/);
});

test('🔒 a signed-in user and an anon visitor can neither read nor write it', async () => {
  for (const role of ['authenticated', 'anon']) {
    await db.exec(`SET ROLE ${role}`);
    try {
      await assert.rejects(db.query(`SELECT count(*) FROM public.papic_pending_records`), /permission denied/i, `${role} read the staged rows`);
      await assert.rejects(
        db.query(`UPDATE public.papic_pending_records SET token_used_at = NULL`),
        /permission denied/i,
        `${role} could reset a used token`,
      );
      await assert.rejects(db.query(`DELETE FROM public.papic_pending_records`), /permission denied/i, `${role} could delete staged rows`);
    } finally {
      await db.exec(`RESET ROLE`);
    }
  }
});

test('a token works once: the second compare-and-set claim changes no row', async () => {
  const h = hashOf('token-full');
  assert.equal(await stage({ phase: 'full', land_token_hash: h }), null);
  // The claim lib/papic-upload/landed.server.ts sends: update … where hash = $1 and token_used_at is null.
  const claim = () =>
    db.query<{ pending_id: string }>(
      `UPDATE public.papic_pending_records SET token_used_at = now()
        WHERE land_token_hash = $1 AND token_used_at IS NULL
        RETURNING pending_id`,
      [h],
    );
  assert.equal((await claim()).rows.length, 1, 'the first ping claims the row');
  assert.equal((await claim()).rows.length, 0, 'a replayed ping claims nothing');
});

test('a staged row goes with its event', async () => {
  const r = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type) VALUES ('gone', 'birthday') RETURNING event_id`,
  );
  const gone = r.rows[0]!.event_id;
  await db.query(
    `INSERT INTO public.papic_pending_records (lane, event_id, owner_id, client_capture_id, phase, land_token_hash)
     VALUES ('seat', $1, $2, $3, 'record', $4)`,
    [gone, OWNER, CCID, hashOf('gone')],
  );
  await db.query(`DELETE FROM public.events WHERE event_id = $1`, [gone]);
  const n = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.papic_pending_records WHERE event_id = $1`, [gone]);
  assert.equal(n.rows[0]!.n, 0);
});

test('🔒 one claim per phase: two recorders at once get one lease; a recorded phase none', async () => {
  const h = hashOf('token-claim');
  await db.query(
    `INSERT INTO public.papic_pending_records (lane, event_id, owner_id, client_capture_id, phase, land_token_hash)
     VALUES ('seat', $1, $2, $3, 'record', $4)`,
    [eventId, OWNER, '8d4f0c2e-9b1f-4a3c-9d5e-6f7081920314', h],
  );
  // The lease claimStagedPhase sends: tried_at set where the phase is open and nobody holds a fresh lease.
  const lease = (at: string) =>
    db.query<{ pending_id: string }>(
      `UPDATE public.papic_pending_records SET tried_at = $2::timestamptz
        WHERE land_token_hash = $1 AND recorded_at IS NULL
          AND (tried_at IS NULL OR tried_at < now() - interval '2 minutes')
        RETURNING pending_id`,
      [h, at],
    );
  const phone = new Date().toISOString();
  const ping = new Date(Date.now() + 1).toISOString();
  assert.equal((await lease(phone)).rows.length, 1, 'the first recorder takes the lease');
  assert.equal((await lease(ping)).rows.length, 0, 'the second recorder must hear busy');

  // The mark settleStagedClaim sends: only while tried_at is still the holder's own lease.
  const mark = (at: string) =>
    db.query(
      `UPDATE public.papic_pending_records SET recorded_at = now()
        WHERE land_token_hash = $1 AND tried_at = $2::timestamptz AND recorded_at IS NULL RETURNING pending_id`,
      [h, at],
    );
  assert.equal((await mark(ping)).rows.length, 0, 'a recorder without the lease marked the phase');
  assert.equal((await mark(phone)).rows.length, 1, 'the holder could not mark its own phase');
  await db.query(`UPDATE public.papic_pending_records SET tried_at = now() - interval '1 hour' WHERE land_token_hash = $1`, [h]);
  assert.equal((await lease(new Date().toISOString())).rows.length, 0, 'a recorded phase was leased again');
});

test('🔒 a give-back expires only its own lease, and frees the phase at once', async () => {
  const h = hashOf('token-give-back');
  await db.query(
    `INSERT INTO public.papic_pending_records (lane, event_id, owner_id, client_capture_id, phase, land_token_hash)
     VALUES ('seat', $1, $2, $3, 'record', $4)`,
    [eventId, OWNER, '1b7e2c4d-5f60-4a71-8b92-a3b4c5d6e7f8', h],
  );
  const lease = (at: string) =>
    db.query(
      `UPDATE public.papic_pending_records SET tried_at = $2::timestamptz
        WHERE land_token_hash = $1 AND recorded_at IS NULL
          AND (tried_at IS NULL OR tried_at < now() - interval '2 minutes')
        RETURNING pending_id`,
      [h, at],
    );
  // The give-back settleStagedClaim sends: tried_at to just past the lease's end, only where it is the holder's own.
  const giveBack = (at: string) =>
    db.query(
      `UPDATE public.papic_pending_records SET tried_at = now() - interval '2 minutes' - interval '1 millisecond'
        WHERE land_token_hash = $1 AND tried_at = $2::timestamptz AND recorded_at IS NULL RETURNING pending_id`,
      [h, at],
    );
  const sweep = new Date().toISOString();
  assert.equal((await lease(sweep)).rows.length, 1);
  assert.equal((await giveBack(new Date(Date.now() - 60_000).toISOString())).rows.length, 0, 'a stale holder gave back a lease it does not hold');
  assert.equal((await giveBack(sweep)).rows.length, 1, 'the holder could not give its lease back');
  const ping = new Date(Date.now() + 5).toISOString();
  assert.equal((await lease(ping)).rows.length, 1, 'a ping waited out a lease that was given back');
  assert.equal((await giveBack(sweep)).rows.length, 0, 'the old holder wiped the new lease');
  const { rows } = await db.query<{ tried_at: Date | null }>(`SELECT tried_at FROM public.papic_pending_records WHERE land_token_hash = $1`, [h]);
  assert.equal(rows[0]!.tried_at?.toISOString(), ping);
});

test('the sweep takes never-tried rows first, then the longest since a try', async () => {
  const shot = '9e5a1d3f-0c2a-4b4d-8e6f-708192031425';
  const rows: Array<[string, string | null]> = [
    ['display', new Date(Date.now() - 10 * 60_000).toISOString()],
    ['full', null],
    ['record', new Date(Date.now() - 60 * 60_000).toISOString()],
  ];
  for (const [phase, tried] of rows) {
    await db.query(
      `INSERT INTO public.papic_pending_records (lane, event_id, owner_id, client_capture_id, phase, land_token_hash, tried_at, staged_at)
       VALUES ('vendor', $1, $2, $3, $4, $5, $6, now() - interval '2 hours')`,
      [eventId, OWNER, shot, phase, hashOf(`sweep-${phase}`), tried],
    );
  }
  // The order lib/papic-upload/landed.server.ts landStagedRecords sends.
  const q = await db.query<{ phase: string }>(
    `SELECT phase FROM public.papic_pending_records
      WHERE client_capture_id = $1 AND recorded_at IS NULL
      ORDER BY tried_at ASC NULLS FIRST, staged_at ASC`,
    [shot],
  );
  assert.deepEqual(q.rows.map((r) => r.phase), ['full', 'record', 'display']);
});
