/**
 * A FRAUD WIPE REFRESHES THE REVIEW STATS (migration 20271378739449, owner "Yes, start it" 6 Dec 2026).
 *
 * The admin ban-and-wipe voids a shop's reviews and then refreshes the views that read them. The raw
 * vendor_review_stats had no refresh PostgREST could call (refresh_vendor_review_stats() RETURNS trigger), so the
 * star breakdown kept the voided reviews until the next vendor_reviews write. The four REFRESH lines now live in the
 * callable refresh_vendor_review_stats_now(), which the trigger PERFORMs and the wipe calls.
 *
 *   · the function exists, RETURNS void, is SECURITY DEFINER, holds the four views, and is service_role only;
 *   · the trigger function calls it (one list, no second copy);
 *   · calling it actually refreshes: a shop created after the last refresh is ABSENT from vendor_review_stats (the
 *     view LEFT JOINs every vendor_profiles row) until the call, and present after it.
 */
import { test, before, after } from 'node:test';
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

test('refresh_vendor_review_stats_now() is a callable SECURITY DEFINER refresh of the four review views', async () => {
  const r = await db.query<{ rettype: string; secdef: boolean; def: string }>(
    `SELECT p.prorettype::regtype::text AS rettype, p.prosecdef AS secdef, pg_get_functiondef(p.oid) AS def
       FROM pg_proc p WHERE p.oid = 'public.refresh_vendor_review_stats_now()'::regprocedure`,
  );
  assert.equal(r.rows.length, 1, 'refresh_vendor_review_stats_now() does not exist');
  assert.equal(r.rows[0]!.rettype, 'void', 'must RETURN void — a trigger function cannot be called through PostgREST');
  assert.equal(r.rows[0]!.secdef, true, 'must be SECURITY DEFINER to refresh views it does not own');
  for (const mv of ['identity_clusters', 'vendor_proof_events', 'vendor_review_stats', 'vendor_trusted_review_stats']) {
    assert.match(r.rows[0]!.def, new RegExp(`REFRESH MATERIALIZED VIEW CONCURRENTLY public\\.${mv};`), `${mv} left the one refresh list`);
  }
});

test('only service_role may execute it — anon and authenticated may not', async () => {
  const r = await db.query<{ role: string; ok: boolean }>(
    `SELECT role, has_function_privilege(role, 'public.refresh_vendor_review_stats_now()', 'EXECUTE') AS ok
       FROM unnest(ARRAY['anon','authenticated','service_role']) AS role ORDER BY role`,
  );
  assert.deepEqual(
    r.rows.map((x) => [x.role, x.ok]),
    [['anon', false], ['authenticated', false], ['service_role', true]],
  );
});

test('the shipped trigger function calls the one list instead of carrying its own', async () => {
  const r = await db.query<{ def: string }>(`SELECT pg_get_functiondef('public.refresh_vendor_review_stats'::regproc) AS def`);
  assert.match(r.rows[0]!.def, /PERFORM public\.refresh_vendor_review_stats_now\(\);/);
  assert.doesNotMatch(r.rows[0]!.def, /REFRESH MATERIALIZED VIEW/, 'a second copy of the refresh list drifts');
  const t = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM pg_trigger
      WHERE tgrelid = 'public.vendor_reviews'::regclass AND tgname = 'vendor_reviews_refresh_stats'
        AND tgfoid = 'public.refresh_vendor_review_stats'::regproc`,
  );
  assert.equal(t.rows[0]!.n, 1, 'the vendor_reviews trigger no longer fires the refresh');
});

test('calling it refreshes vendor_review_stats: a new shop appears only after the call', async () => {
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data)
     VALUES ('review-refresh-now@example.com', jsonb_build_object('account_type','customer')) RETURNING id`,
  );
  const v = await db.query<{ vendor_profile_id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services)
     VALUES ($1, 'Review Refresh Studio', 'Manila', ARRAY['photography']::text[])
     RETURNING vendor_profile_id`,
    [u.rows[0]!.id],
  );
  const id = v.rows[0]!.vendor_profile_id;
  const inView = async () =>
    (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM public.vendor_review_stats WHERE vendor_profile_id = $1`, [id]))
      .rows[0]!.n === 1;

  assert.equal(await inView(), false, 'precondition: nothing refreshed vendor_review_stats since the shop was created');
  await db.query(`SELECT public.refresh_vendor_review_stats_now()`);
  assert.equal(await inView(), true, 'the callable refresh did not refresh vendor_review_stats');
});
