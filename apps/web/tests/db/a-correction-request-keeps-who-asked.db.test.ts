/** A request to change a locked detail keeps who asked (migration 20271417500474); nobody new files or reads one. */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb } from './replay-migrations';

let db: PGlite;
const OWNER = '0c000000-0000-4000-8000-000000000001';
const MANAGER = '0c000000-0000-4000-8000-000000000002';
let shop = '';

before(async () => {
  db = (await createReplayedDb()).db;
  for (const id of [OWNER, MANAGER]) {
    await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [id, `${id.slice(-2)}@example.test`]);
    await db.query(`INSERT INTO public.users (user_id, email) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [id, `${id.slice(-2)}@example.test`]);
  }
  shop = (
    await db.query<{ vendor_profile_id: string }>(
      `INSERT INTO public.vendor_profiles (business_name, business_slug, user_id) VALUES ('Sample Studio', 'sample-studio-asks', $1) RETURNING vendor_profile_id`,
      [OWNER],
    )
  ).rows[0]!.vendor_profile_id;
  await db.query(
    `INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty) VALUES ($1, $2, 'admin', 'shop_manager') ON CONFLICT DO NOTHING`,
    [shop, MANAGER],
  );
});
after(async () => {
  await db?.close();
});

async function as<T>(uid: string, run: () => Promise<T>): Promise<T> {
  await db.query('BEGIN');
  try {
    await db.query(`SELECT set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)`, [JSON.stringify({ sub: uid, role: 'authenticated' }), uid]);
    await db.query('SET LOCAL ROLE authenticated');
    return await run();
  } finally {
    await db.query('ROLLBACK');
  }
}
const file = (by: string | null) =>
  db.query(`INSERT INTO public.vendor_correction_requests (vendor_profile_id, field_key, requested_value, requested_by) VALUES ($1, 'hq_address', 'x', $2)`, [shop, by]);

test('the owner files with no name or their own, never somebody else’s', async () => {
  await as(OWNER, () => file(null));
  await as(OWNER, () => file(OWNER));
  await assert.rejects(as(OWNER, () => file(MANAGER)), /row-level security/);
});

test('a Shop Manager still files and reads none through the database itself', async () => {
  await assert.rejects(as(MANAGER, () => file(MANAGER)), /row-level security/);
  await file(MANAGER);
  const seen = await as(MANAGER, () => db.query(`SELECT id FROM public.vendor_correction_requests WHERE vendor_profile_id = $1`, [shop]));
  assert.equal(seen.rows.length, 0);
  const owners = await as(OWNER, () => db.query<{ requested_by: string }>(`SELECT requested_by FROM public.vendor_correction_requests WHERE vendor_profile_id = $1`, [shop]));
  assert.deepEqual(owners.rows.map((r) => r.requested_by), [MANAGER]);
});
