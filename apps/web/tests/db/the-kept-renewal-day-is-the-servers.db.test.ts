/**
 * vendor_profiles.renewal_held_due_at (20271417500497): written and read by the server only. Synthetic shops only.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: ReplayResult['db'];
let shop: string;
let user: string;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  user = (await db.query<{ id: string }>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ('kept-day@example.test', jsonb_build_object('account_type','customer')) RETURNING id`)).rows[0]!.id;
  shop = (
    await db.query<{ vendor_profile_id: string }>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility, next_renewal_due_at)
       VALUES ($1, 'Kept Day Test Shop', 'Pasig', ARRAY['photography']::text[], 'verified', NOW(), 'verified', '2027-09-11 04:20:33.123456+00') RETURNING vendor_profile_id`,
      [user],
    )
  ).rows[0]!.vendor_profile_id;
});
after(async () => {
  await replay?.db.close?.();
});

async function asShop(sql: string): Promise<string | null> {
  await setAuthUid(db, user);
  await db.exec('SET ROLE authenticated');
  try {
    await db.query(sql);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  } finally {
    await db.exec('RESET ROLE');
  }
}

test('a shop cannot read it', async () => {
  assert.match((await asShop(`SELECT renewal_held_due_at FROM public.vendor_profiles WHERE vendor_profile_id = '${shop}'`)) ?? 'read', /permission denied/);
});

test('a shop cannot set it, move it or clear it, nor the lapse stamp beside it; its own fields still save', async () => {
  const set = (v: string) => `UPDATE public.vendor_profiles SET renewal_held_due_at = ${v} WHERE vendor_profile_id = '${shop}'`;
  assert.match((await asShop(set(`'2027-03-30'`))) ?? 'saved', /set by Setnayan only/);
  await db.query(set(`'2027-03-30'`));
  assert.match((await asShop(set('NULL'))) ?? 'saved', /set by Setnayan only/);
  assert.match((await asShop(`UPDATE public.vendor_profiles SET papers_lapsed_at = NOW() WHERE vendor_profile_id = '${shop}'`)) ?? 'saved', /set by Setnayan only/);
  assert.equal(await asShop(`UPDATE public.vendor_profiles SET location_city = 'Marikina' WHERE vendor_profile_id = '${shop}'`), null);
  await db.query(set('NULL'));
});

test('the server keeps the day to the microsecond and gives it back', async () => {
  await db.query(`UPDATE public.vendor_profiles SET renewal_held_due_at = next_renewal_due_at, next_renewal_due_at = NOW() + INTERVAL '14 days' WHERE vendor_profile_id = $1`, [shop]);
  await db.query(`UPDATE public.vendor_profiles SET next_renewal_due_at = renewal_held_due_at, renewal_held_due_at = NULL WHERE vendor_profile_id = $1`, [shop]);
  const r = await db.query<{ same: boolean; held: string | null }>(
    `SELECT next_renewal_due_at = '2027-09-11 04:20:33.123456+00'::timestamptz AS same, renewal_held_due_at AS held FROM public.vendor_profiles WHERE vendor_profile_id = $1`,
    [shop],
  );
  assert.deepEqual([r.rows[0]!.same, r.rows[0]!.held], [true, null]);
});
