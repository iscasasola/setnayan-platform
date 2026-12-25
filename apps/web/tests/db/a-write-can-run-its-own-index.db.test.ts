/**
 * A WRITE CAN RUN ITS OWN INDEX (shop walk, 25 Dec 2026).
 *
 * Postgres works out an index expression, a CHECK and a DEFAULT as the person doing the write. If one of them calls a
 * function that person may not run, the write is refused, and only sometimes: an UPDATE that touches no indexed column
 * and finds room on its page never asks. A verified shop could save its tagline and not its settings, with nothing in the
 * policy or the table's grants to say why (`vendor_profiles_verified_registration_key_idx`, 20271359913146).
 *
 * So it is asked of the whole schema, not of that one index.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});

/** Every function an index, a CHECK or a DEFAULT of a public table calls. */
const CALLED = `
  WITH called AS (
    SELECT 'index' AS kind, i.indrelid AS rel, i.indexrelid::regclass::text AS obj, d.refobjid AS fn
      FROM pg_index i JOIN pg_depend d ON d.classid = 'pg_class'::regclass AND d.objid = i.indexrelid AND d.refclassid = 'pg_proc'::regclass
    UNION ALL
    SELECT 'check', c.conrelid, c.conname::text, d.refobjid
      FROM pg_constraint c JOIN pg_depend d ON d.classid = 'pg_constraint'::regclass AND d.objid = c.oid AND d.refclassid = 'pg_proc'::regclass
     WHERE c.contype = 'c' AND c.conrelid <> 0
    UNION ALL
    SELECT 'default', a.adrelid, a.adnum::text, d.refobjid
      FROM pg_attrdef a JOIN pg_depend d ON d.classid = 'pg_attrdef'::regclass AND d.objid = a.oid AND d.refclassid = 'pg_proc'::regclass
  )
  SELECT k.relname || ' · ' || called.kind || ' ' || called.obj || ' · ' || p.oid::regprocedure::text AS what,
         has_function_privilege('authenticated', p.oid, 'EXECUTE') AS can_run,
         has_any_column_privilege('authenticated', k.oid, 'INSERT') OR has_any_column_privilege('authenticated', k.oid, 'UPDATE') AS can_write
    FROM called
    JOIN pg_class k ON k.oid = called.rel AND k.relnamespace = 'public'::regnamespace
    JOIN pg_proc p ON p.oid = called.fn`;

test('no table a signed-in person may write calls a function they may not run', async () => {
  const { rows } = await db.query<{ what: string; can_run: boolean; can_write: boolean }>(CALLED);
  assert.ok(rows.some((r) => r.what.includes('booking_fee_registration_key')), 'the walk no longer finds the index it was written for');
  assert.deepEqual(rows.filter((r) => r.can_write && !r.can_run).map((r) => r.what), []);
});

test('a verified shop saves a detail through its own session', async () => {
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ('index@walk.test', jsonb_build_object('account_type','vendor')) RETURNING id`,
  );
  const uid = u.rows[0]!.id;
  await db.query(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services)
     SELECT $1, 'Index Walk Shop', 'Manila', ARRAY['photography']::text[]
      WHERE NOT EXISTS (SELECT 1 FROM public.vendor_profiles WHERE user_id = $1)`,
    [uid],
  );
  await db.query(
    `UPDATE public.vendor_profiles SET verification_state = 'verified', last_verified_at = NOW(), registration_number_raw = 'DTI-55512345' WHERE user_id = $1`,
    [uid],
  );
  await db.query(`SELECT set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)`, [
    uid,
    JSON.stringify({ sub: uid, role: 'authenticated' }),
  ]);
  await db.exec('SET ROLE authenticated');
  try {
    // `same_day_available` is indexed, so this row is written afresh and the expression index is asked every time.
    const r = await db.query(`UPDATE public.vendor_profiles SET same_day_available = TRUE, compatible_ceremony_types = ARRAY['catholic'] WHERE user_id = $1 RETURNING vendor_profile_id`, [uid]);
    assert.equal(r.rows.length, 1);
  } finally {
    await db.exec('RESET ROLE');
  }
});
