/**
 * A SHOP MANAGER SETS THE SHOP'S DAYS, on the replayed schema, each write as that person's own session:
 *   1 · the schedules and what stands on them: the owner and a Shop Manager write; every other role, a paused seat and a
 *       seat of another shop write nothing; nobody of the team deletes a schedule;
 *   2 · a link names a schedule and a service of its own shop, whoever writes it;
 *   3 · the four booking rules go through one function, which writes those four and no other column;
 *   4 · a place on a waiting list: what the shop and the server write stays theirs.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
let shop: string;
let other: string;
let owner: string;
let client: string;
let card: string;
let otherCard: string;
let otherPool: string;
const who: Record<string, string> = {};
const REFUSED = ['account_manager', 'branch_manager', 'marketing', 'event_crew', 'helper', 'elsewhere', 'paused'];

const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows[0]!;

async function newUser(name: string): Promise<string> {
  return (await one<{ id: string }>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', 'customer')) RETURNING id`, [`${name}@days.test`])).id;
}
async function newShop(userId: string, name: string): Promise<string> {
  return (await one<{ id: string }>(`INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services) VALUES ($1, $2, 'Manila', ARRAY['photography']::text[]) RETURNING vendor_profile_id AS id`, [userId, name])).id;
}
async function seat(at: string, duty: string, name: string): Promise<string> {
  const id = await newUser(name);
  const rank = duty === 'shop_manager' ? 'admin' : duty === 'account_manager' || duty === 'branch_manager' ? 'agent' : 'viewer';
  await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty) VALUES ($1, $2, $3, $4)`, [at, id, rank, duty]);
  return id;
}
async function asUser<T>(uid: string | null, fn: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec(`SET ROLE authenticated`);
  try {
    return await fn();
  } finally {
    await db.exec(`RESET ROLE`);
    await setAuthUid(db, null);
  }
}
/** How many rows that person's write touched; 0 when the database refuses it. */
async function wrote(uid: string | null, sql: string, args: unknown[] = []): Promise<number> {
  return asUser(uid, async () => {
    try {
      return (await db.query(sql, args)).affectedRows ?? 0;
    } catch (e) {
      assert.match(String((e as Error).message), /row-level security|permission denied/, sql);
      return 0;
    }
  });
}
const newPool = async (at: string, name: string) =>
  (await one<{ id: string }>(`INSERT INTO public.vendor_schedule_pools (vendor_profile_id, pool_label, calendar_name, is_vendor_created) VALUES ($1, $2, $2, true) RETURNING pool_id AS id`, [at, name])).id;
const newCard = async (at: string) =>
  (await one<{ id: string }>(`INSERT INTO public.vendor_services (vendor_profile_id, category, is_active) VALUES ($1, 'photography', false) RETURNING vendor_service_id AS id`, [at])).id;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await setAuthUid(db, null);
  owner = await newUser('owner');
  shop = await newShop(owner, 'Days Sample');
  other = await newShop(await newUser('other-owner'), 'Another Sample');
  for (const duty of ['shop_manager', 'marketing', 'account_manager', 'branch_manager', 'event_crew', 'helper']) who[duty] = await seat(shop, duty, duty);
  who.elsewhere = await seat(other, 'shop_manager', 'elsewhere');
  who.paused = await seat(shop, 'shop_manager', 'paused');
  await db.query(`UPDATE public.vendor_team_members SET deactivated_at = NOW() WHERE user_id = $1`, [who.paused]);
  client = await newUser('client');
  card = await newCard(shop);
  otherCard = await newCard(other);
  otherPool = await newPool(other, 'Another calendar');
});
after(async () => {
  await db?.close();
});

test('1 · who writes the schedules', async () => {
  const add = `INSERT INTO public.vendor_schedule_pools (vendor_profile_id, pool_label, calendar_name, is_vendor_created) VALUES ($1, $2, $2, true)`;
  const put = `UPDATE public.vendor_schedule_pools SET daily_booking_capacity = 3 WHERE pool_id = $1`;
  const link = `INSERT INTO public.vendor_schedule_pool_categories (vendor_profile_id, category_key, pool_id) VALUES ($1, $2, $3)`;
  const pool = await newPool(shop, 'Saturdays');
  for (const [name, uid] of [['owner', owner], ['manager', who.shop_manager!]] as const) {
    assert.equal(await wrote(uid, add, [shop, `By ${name}`]), 1, name);
    assert.equal(await wrote(uid, put, [pool]), 1, name);
    assert.equal(await wrote(uid, link, [shop, `key_${name}`, pool]), 1, name);
  }
  for (const name of REFUSED) {
    assert.equal(await wrote(who[name]!, add, [shop, `By ${name}`]), 0, name);
    assert.equal(await wrote(who[name]!, put, [pool]), 0, name);
    assert.equal(await wrote(who[name]!, link, [shop, `key_${name}`, pool]), 0, name);
  }
  assert.equal(await wrote(who.shop_manager!, `DELETE FROM public.vendor_schedule_pools WHERE pool_id = $1`, [pool]), 0, 'a schedule is switched off, never deleted');
});

test('2 · a link names a schedule and a service of its own shop', async () => {
  const pool = await newPool(shop, 'Studio');
  const category = `INSERT INTO public.vendor_schedule_pool_categories (vendor_profile_id, category_key, pool_id) VALUES ($1, $2, $3)`;
  const service = `INSERT INTO public.vendor_schedule_calendar_services (vendor_service_id, pool_id, vendor_profile_id) VALUES ($1, $2, $3)`;
  for (const uid of [owner, who.shop_manager!]) {
    await assert.rejects(asUser(uid, () => db.query(category, [shop, 'across', otherPool])), /schedule_not_yours/);
    await assert.rejects(asUser(uid, () => db.query(service, [card, otherPool, shop])), /schedule_not_yours/);
    await assert.rejects(asUser(uid, () => db.query(service, [otherCard, pool, shop])), /card_not_yours/);
  }
  assert.equal(await wrote(who.shop_manager!, service, [card, pool, shop]), 1);
  await assert.rejects(asUser(who.shop_manager!, () => db.query(`UPDATE public.vendor_schedule_calendar_services SET pool_id = $1 WHERE vendor_service_id = $2`, [otherPool, card])), /schedule_not_yours/);
});

test('3 · the four booking rules, and no other column', async () => {
  const set = (uid: string | null, at: string, changes: object) =>
    asUser(uid, async () => (await one<{ ok: boolean }>(`SELECT public.set_shop_booking_rules($1, $2::jsonb) AS ok`, [at, JSON.stringify(changes)])).ok);
  const rules = () => one<{ a: number; b: number | null; c: boolean; d: number; n: string }>(
    `SELECT booking_min_days AS a, booking_max_months AS b, waitlist_enabled AS c, max_waitlist_acceptances AS d, business_name AS n FROM public.vendor_profiles WHERE vendor_profile_id = $1`, [shop]);
  assert.equal(await set(owner, shop, { booking_min_days: 14 }), true);
  const before = await rules();
  assert.equal(before.a, 14);
  assert.equal(await set(who.shop_manager!, shop, { waitlist_enabled: true, max_waitlist_acceptances: 2 }), true);
  const now = await rules();
  assert.deepEqual([now.a, now.c, now.d], [14, true, 2], 'a rule that was not named stays');
  for (const name of REFUSED) assert.equal(await set(who[name]!, shop, { booking_min_days: 1 }), false, name);
  assert.equal(await set(null, shop, { booking_min_days: 1 }), false);
  assert.equal(await set(owner, shop, {}), false);
  for (const key of ['business_name', 'website_url', 'verification_state']) {
    await assert.rejects(set(owner, shop, { [key]: 'x' }), /not written here/, key);
  }
  assert.deepEqual(await rules(), now);
});

test('4 · a place on a waiting list keeps what the shop and the server write', async () => {
  const day = '2027-09-04';
  await asUser(client, () =>
    db.query(`INSERT INTO public.vendor_date_waitlist (vendor_profile_id, user_id, requested_date, status, accepted_at, notified_at, created_at) VALUES ($1, $2, $3, 'notified', NOW(), NOW(), '2020-01-01')`, [shop, client, day]));
  const row = () => one<{ status: string; picked: boolean; told: boolean; fresh: boolean }>(
    `SELECT status, accepted_at IS NOT NULL AS picked, notified_at IS NOT NULL AS told, created_at > NOW() - INTERVAL '1 hour' AS fresh FROM public.vendor_date_waitlist WHERE user_id = $1`, [client]);
  assert.deepEqual(await row(), { status: 'pending', picked: false, told: false, fresh: true });
  const mine = (set: string) => asUser(client, () => db.query(`UPDATE public.vendor_date_waitlist SET ${set} WHERE user_id = $1`, [client]));
  await mine(`accepted_at = NOW(), notified_at = NOW(), status = 'converted'`);
  assert.deepEqual(await row(), { status: 'pending', picked: false, told: false, fresh: true });
  // The shop picks: the place stays picked through a save of the client's own.
  await db.query(`UPDATE public.vendor_date_waitlist SET accepted_at = NOW() WHERE user_id = $1`, [client]);
  await mine(`accepted_at = NULL, created_at = '2020-01-01'`);
  assert.deepEqual(await row(), { status: 'pending', picked: true, told: false, fresh: true });
  // The server told them the day is open: that stays too, and another day is a new place at the end of the line.
  await db.query(`UPDATE public.vendor_date_waitlist SET notified_at = NOW(), status = 'notified' WHERE user_id = $1`, [client]);
  await assert.rejects(mine(`status = 'pending'`), /row-level security/);
  assert.equal((await row()).status, 'notified');
  await mine(`requested_date = '2027-09-11'`);
  assert.deepEqual(await row(), { status: 'pending', picked: false, told: false, fresh: true });
  await mine(`status = 'cancelled'`);
  assert.equal((await row()).status, 'cancelled');
});
