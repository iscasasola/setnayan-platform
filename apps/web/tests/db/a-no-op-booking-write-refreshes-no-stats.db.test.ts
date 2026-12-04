/**
 * A NO-OP BOOKING WRITE REFRESHES NO STATS (migration 20271377385347, owner GO 4 Dec 2026).
 *
 * Live: `rpc/expire_stale_lock_requests` and `rpc/nudge_stale_lock_requests` timed out (57014) with no lock request
 * pending. Each is one UPDATE on event_vendors, and the statement-level trigger refreshed four materialized views even
 * for a statement that changed no row. The UPDATE half now reads its transition table and returns when it is empty.
 *
 * The signal is a stale view, read end to end: a shop created after the last refresh is ABSENT from
 * vendor_full_completed_events_stats until something refreshes it (the view LEFT JOINs every vendor_profiles row).
 *   · a zero-row UPDATE, and both lock sweeps with nothing pending → the new shop is still absent (no refresh ran);
 *   · an UPDATE that changes one row → the new shop appears (the refresh ran).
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

async function newShop(tag: string): Promise<string> {
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data)
     VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`noop-refresh-${tag}@example.com`],
  );
  const v = await db.query<{ vendor_profile_id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services)
     VALUES ($1, 'No-op Refresh Studio', 'Manila', ARRAY['photography']::text[])
     RETURNING vendor_profile_id`,
    [u.rows[0]!.id],
  );
  return v.rows[0]!.vendor_profile_id;
}

/** Is the shop in the view yet? It only gets there through a refresh. */
async function inView(vendorProfileId: string): Promise<boolean> {
  const r = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM public.vendor_full_completed_events_stats WHERE vendor_profile_id = $1`,
    [vendorProfileId],
  );
  return r.rows[0]!.n === 1;
}

test('the UPDATE path is its own transition-table trigger; INSERT and DELETE keep the shipped one', async () => {
  const r = await db.query<{ tgname: string; def: string }>(
    `SELECT tgname, pg_get_triggerdef(oid) AS def FROM pg_trigger
      WHERE tgrelid = 'public.event_vendors'::regclass AND tgname LIKE 'event_vendors_refresh_completed_stats%'
      ORDER BY tgname`,
  );
  assert.deepEqual(r.rows.map((x) => x.tgname), ['event_vendors_refresh_completed_stats', 'event_vendors_refresh_completed_stats_update']);
  assert.match(r.rows[0]!.def, /AFTER INSERT OR DELETE ON public\.event_vendors FOR EACH STATEMENT/);
  assert.match(r.rows[1]!.def, /AFTER UPDATE ON public\.event_vendors REFERENCING NEW TABLE AS ev_changed FOR EACH STATEMENT/);
  const fn = await db.query<{ def: string }>(`SELECT pg_get_functiondef('public.refresh_vendor_completed_events_stats_now'::regproc) AS def`);
  for (const mv of ['identity_clusters', 'vendor_proof_events', 'vendor_public_completed_events_stats', 'vendor_full_completed_events_stats']) {
    assert.match(fn.rows[0]!.def, new RegExp(`REFRESH MATERIALIZED VIEW CONCURRENTLY public\\.${mv};`), `${mv} left the one refresh list`);
  }
});

test('a zero-row UPDATE and both empty lock sweeps run no refresh; a real change still does', async () => {
  // A booking row to change later, then a fresh refresh so the view starts current.
  const anchor = await newShop('anchor');
  const ev = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type) VALUES ('No-op Refresh Day', 'birthday') RETURNING event_id`,
  );
  const row = await db.query<{ vendor_id: string }>(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id)
     VALUES ($1, 'photographer', 'No-op Refresh Studio', 'shortlisted', $2) RETURNING vendor_id`,
    [ev.rows[0]!.event_id, anchor],
  );
  assert.equal(await inView(anchor), true, 'precondition: the INSERT trigger refreshed the view');

  const late = await newShop('late');
  assert.equal(await inView(late), false, 'precondition: a shop made after the refresh is not in the view yet');

  const pending = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM public.event_vendors WHERE lock_request_state = 'pending'`,
  );
  assert.equal(pending.rows[0]!.n, 0, 'precondition: nothing pending, as in production');

  await db.query(`UPDATE public.event_vendors SET status = 'complete' WHERE vendor_id = gen_random_uuid()`);
  await db.query(`SELECT * FROM public.nudge_stale_lock_requests(1, 200)`);
  await db.query(`SELECT * FROM public.expire_stale_lock_requests(200)`);
  assert.equal(await inView(late), false, 'a statement that changed no row ran the four-view refresh');

  await db.query(`UPDATE public.event_vendors SET updated_at = NOW() WHERE vendor_id = $1`, [row.rows[0]!.vendor_id]);
  assert.equal(await inView(late), true, 'an UPDATE that changed a row no longer refreshes the view');
});
