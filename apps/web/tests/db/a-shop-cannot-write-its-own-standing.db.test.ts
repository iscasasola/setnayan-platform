/**
 * A SHOP CANNOT WRITE ITS OWN STANDING (migration 20271391662865). The columns Setnayan decides ABOUT a shop are
 * neither set nor cleared by the shop's own session; the admin console and the server still write them, and an
 * ordinary profile edit is untouched — including on a shop that is currently suspended.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';

import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

async function setAuthRole(role: string | null): Promise<void> {
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role ?? '']);
}

/** Impersonate the vendor themselves (uid + role claim + SET ROLE). */
async function asVendor(uid: string): Promise<void> {
  await setAuthUid(db, uid);
  await setAuthRole('authenticated');
  await db.exec(`SET ROLE authenticated`);
}
async function asService(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null);
  await setAuthRole('service_role');
  await db.exec(`SET ROLE service_role`);
}
async function reset(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null);
  await setAuthRole(null);
}

/** A vendor account + its profile, created privileged (the real registration path). */
async function newVendor(email: string): Promise<{ uid: string; vendorProfileId: string }> {
  await reset();
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data)
     VALUES ($1, jsonb_build_object('account_type','vendor')) RETURNING id`,
    [email],
  );
  const uid = u.rows[0]!.id;
  // A vendor-typed signup already provisions its vendor_profiles row via the
  // on_auth_user_created trigger, so adopt that row rather than inserting a
  // second one (vendor_profiles_user_id_key is UNIQUE).
  const existing = await db.query<{ vendor_profile_id: string }>(
    `SELECT vendor_profile_id FROM public.vendor_profiles WHERE user_id = $1`,
    [uid],
  );
  if (existing.rows.length > 0) {
    await db.query(
      `UPDATE public.vendor_profiles
          SET business_name = 'Guard Test Vendor', location_city = 'Manila'
        WHERE user_id = $1`,
      [uid],
    );
    return { uid, vendorProfileId: existing.rows[0]!.vendor_profile_id };
  }
  const v = await db.query<{ vendor_profile_id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services)
     VALUES ($1, 'Guard Test Vendor', 'Manila', ARRAY['photography']::text[])
     RETURNING vendor_profile_id`,
    [uid],
  );
  return { uid, vendorProfileId: v.rows[0]!.vendor_profile_id };
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});

after(async () => {
  await reset();
  await db?.close();
});

// column → [a value Setnayan set, what the shop would rather have]
const STANDING: ReadonlyArray<readonly [string, string, string]> = [
  ['fraud_suspended_at', 'now()', 'NULL'],
  ['fraud_banned_at', 'now()', 'NULL'],
  ['fraud_tombstoned', 'TRUE', 'FALSE'],
  ['is_demo', 'TRUE', 'FALSE'],
  ['is_founder', 'FALSE', 'TRUE'],
  ['demotion_count', '3', '0'],
];

for (const [column, set, wanted] of STANDING) {
  test(`a shop cannot change ${column}; the server can`, async () => {
    const { uid, vendorProfileId } = await newVendor(`standing-${column}@guard.test`);
    const read = async () => {
      await reset();
      const r = await db.query<{ v: unknown }>(
        `SELECT ${column}::text AS v FROM public.vendor_profiles WHERE vendor_profile_id = $1`,
        [vendorProfileId],
      );
      return r.rows[0]!.v;
    };
    await asService();
    await db.query(`UPDATE public.vendor_profiles SET ${column} = ${set} WHERE vendor_profile_id = $1`, [vendorProfileId]);
    const stamped = await read();

    await asVendor(uid);
    await assert.rejects(
      () => db.query(`UPDATE public.vendor_profiles SET ${column} = ${wanted} WHERE vendor_profile_id = $1`, [vendorProfileId]),
      /self-grant blocked/,
    );
    assert.equal(await read(), stamped, `${column} moved`);

    // An ordinary edit still saves while the column holds its value.
    await asVendor(uid);
    await db.query(`UPDATE public.vendor_profiles SET business_name = 'Still Mine' WHERE vendor_profile_id = $1`, [vendorProfileId]);
    await reset();
    const n = await db.query<{ business_name: string }>(
      `SELECT business_name FROM public.vendor_profiles WHERE vendor_profile_id = $1`,
      [vendorProfileId],
    );
    assert.equal(n.rows[0]!.business_name, 'Still Mine');

    await asService();
    await db.query(`UPDATE public.vendor_profiles SET ${column} = ${wanted} WHERE vendor_profile_id = $1`, [vendorProfileId]);
    assert.notEqual(await read(), stamped, `the server can no longer change ${column}`);
  });
}

test('a shop cannot be BORN with a standing it was not given', async () => {
  // A customer account: no shop yet, so this is the first INSERT the owner policy admits.
  await reset();
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data)
     VALUES ('standing-born@guard.test', jsonb_build_object('account_type','customer')) RETURNING id`,
  );
  const uid = u.rows[0]!.id;
  await asVendor(uid);
  await assert.rejects(
    () =>
      db.query(
        `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, is_founder) VALUES ($1, 'Born Founder', 'Manila', TRUE)`,
        [uid],
      ),
    /self-grant blocked/,
  );
  await reset();
  await asVendor(uid);
  await db.query(`INSERT INTO public.vendor_profiles (user_id, business_name, location_city) VALUES ($1, 'Ordinary', 'Manila')`, [uid]);
  await reset();
});
