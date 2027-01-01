/**
 * THE PAYMENTS OF A SHOP'S CLIENTS, FOR THE TEAM — migration 20271417500481.
 *
 * The owner and a Shop Manager read every client of the shop they name; an Account and a Branch Manager the clients given
 * to them; a Helper, Marketing and Event Crew none. A shop that is not theirs answers nothing, and with no shop named the
 * function answers as before: the caller's own shops.
 *
 * Run (from apps/web): tsx --test tests/db/the-money-page-answers-the-team.db.test.ts
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
before(async () => {
  db = (await createReplayedDb()).db;
});
after(async () => {
  await db?.close();
});
beforeEach(reset);

async function reset(): Promise<void> {
  await db.exec(`ROLLBACK`).catch(() => {});
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`).catch(() => {});
}
async function as<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec(`SET ROLE authenticated`);
  try {
    return await fn();
  } finally {
    await reset();
  }
}
const q = <T>(sql: string, params: unknown[] = []) => db.query<T>(sql, params).then((r) => r.rows);
const one = async (sql: string, params: unknown[] = []) => (await q<{ v: string }>(sql, params))[0]!.v;

let seq = 0;
const newUser = () =>
  one(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id AS v`, [`money-${++seq}@test.local`]);
const newShop = (owner: string) =>
  one(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, $2, 'Manila', ARRAY['photography']::text[], 'verified', NOW(), 'verified') RETURNING vendor_profile_id AS v`,
    [owner, `Shop ${++seq}`],
  );
async function seat(shop: string, role: string, duty: string, user?: string): Promise<{ user: string; seat: string }> {
  const who = user ?? (await newUser());
  return {
    user: who,
    seat: await one(
      `INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty) VALUES ($1, $2, $3::public.vendor_team_role, $4) RETURNING vendor_team_member_id AS v`,
      [shop, who, role, duty],
    ),
  };
}
const TWO_STEPS = JSON.stringify([
  { seq: 1, label: 'First payment', amount_php: 15000, due_date: '2027-02-01' },
  { seq: 2, label: 'Balance', amount_php: 15000, due_date: '2027-08-01' },
]);
/** A booked client of the shop: with a plan of two steps, or with only an agreed price. */
async function client(shop: string, name: string, plan: boolean) {
  const host = await newUser();
  const event = await one(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ($1, 'birthday', '2027-09-11', 'day') RETURNING event_id AS v`,
    [name],
  );
  await q(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [event, host]);
  const thread = await one(
    `INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, inquiry_status) VALUES ($1, $2, $3, 'accepted') RETURNING thread_id AS v`,
    [event, shop, host],
  );
  const booking = await one(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, total_cost_php) VALUES ($1, 'photographer', 'Shop', 'contracted', $2, 30000) RETURNING vendor_id AS v`,
    [event, shop],
  );
  if (plan) await q(`INSERT INTO public.event_vendor_payment_plan (event_id, event_vendor_id, instances_json) VALUES ($1, $2, $3::jsonb)`, [event, booking, TWO_STEPS]);
  return { event, thread, booking };
}
const give = (thread: string, memberId: string | null) => q(`UPDATE public.chat_threads SET handled_by_member_id = $2 WHERE thread_id = $1`, [thread, memberId]);
/** The clients whose payments this person reads, for a named shop or (`null`) with no shop named. */
const reads = (uid: string, shop: string | null) =>
  as(uid, async () => {
    const rows = shop
      ? await q<{ n: string }>(`SELECT DISTINCT event_name AS n FROM public.vendor_payday_installments($1) ORDER BY 1`, [shop])
      : await q<{ n: string }>(`SELECT DISTINCT event_name AS n FROM public.vendor_payday_installments() ORDER BY 1`);
    return rows.map((r) => r.n);
  });

async function world() {
  const owner = await newUser();
  const shop = await newShop(owner);
  return { owner, shop, planned: await client(shop, 'A planned', true), priced: await client(shop, 'B priced', false) };
}
const ALL = ['A planned', 'B priced'];

test('the owner and a Shop Manager read the whole shop, the same rows', async () => {
  const w = await world();
  const manager = await seat(w.shop, 'admin', 'shop_manager');
  assert.deepEqual(await reads(w.owner, w.shop), ALL);
  assert.deepEqual(await reads(manager.user, w.shop), ALL);
  const rows = (uid: string) => as(uid, () => q(`SELECT * FROM public.vendor_payday_installments($1) ORDER BY event_vendor_id, seq`, [w.shop]));
  assert.deepEqual(await rows(manager.user), await rows(w.owner));
  assert.deepEqual(await as(w.owner, () => q(`SELECT * FROM public.vendor_payday_installments() ORDER BY event_vendor_id, seq`)), await rows(w.owner), 'named or not, the owner reads one list');
});

test('an Account and a Branch Manager read the clients given to them, until one is taken back', async () => {
  const w = await world();
  for (const duty of ['account_manager', 'branch_manager']) {
    const s = await seat(w.shop, 'agent', duty);
    assert.deepEqual(await reads(s.user, w.shop), [], `${duty}: nobody given yet`);
    await give(w.planned.thread, s.seat);
    assert.deepEqual(await reads(s.user, w.shop), ['A planned'], duty);
    await give(w.planned.thread, null);
    await give(w.priced.thread, s.seat);
    assert.deepEqual(await reads(s.user, w.shop), ['B priced'], `${duty}: the arm without a plan`);
    await give(w.priced.thread, null);
    assert.deepEqual(await reads(s.user, w.shop), [], `${duty}: taken back`);
  }
});

test('a Helper, Marketing and Event Crew read none, also with a client in their hands', async () => {
  const w = await world();
  for (const duty of ['helper', 'marketing', 'event_crew']) {
    const s = await seat(w.shop, 'viewer', duty);
    await give(w.planned.thread, s.seat).catch(() => {});
    assert.deepEqual(await reads(s.user, w.shop), [], duty);
  }
});

test('a paused seat reads none', async () => {
  const w = await world();
  const manager = await seat(w.shop, 'admin', 'shop_manager');
  const account = await seat(w.shop, 'agent', 'account_manager');
  await give(w.planned.thread, account.seat);
  assert.deepEqual([await reads(manager.user, w.shop), await reads(account.user, w.shop)], [ALL, ['A planned']]);
  await q(`UPDATE public.vendor_team_members SET deactivated_at = NOW() WHERE vendor_team_member_id = ANY ($1::uuid[])`, [[manager.seat, account.seat]]);
  assert.deepEqual([await reads(manager.user, w.shop), await reads(account.user, w.shop)], [[], []]);
});

test('a shop named that is not theirs answers nothing, and two shops of one person never mix', async () => {
  const w = await world();
  const other = await newShop(await newUser());
  await client(other, 'C other', true);
  assert.deepEqual(await reads(w.owner, other), [], 'an owner is a stranger in another shop');
  assert.deepEqual(await reads(await newUser(), w.shop), []);
  // The owner of the first shop is also a Shop Manager in the second.
  await seat(other, 'admin', 'shop_manager', w.owner);
  assert.deepEqual(await reads(w.owner, w.shop), ALL);
  assert.deepEqual(await reads(w.owner, other), ['C other']);
  assert.deepEqual(await reads(w.owner, null), ALL, 'no shop named: their own');
});

test('with no shop named a teammate reads nothing, and nobody signed out may ask', async () => {
  const w = await world();
  const manager = await seat(w.shop, 'admin', 'shop_manager');
  assert.deepEqual(await reads(manager.user, null), []);
  const may = (role: string) => one(`SELECT has_function_privilege($1, 'public.vendor_payday_installments(uuid)', 'EXECUTE')::text AS v`, [role]);
  assert.deepEqual([await may('anon'), await may('authenticated')], ['false', 'true']);
  assert.equal(await one(`SELECT count(*)::text AS v FROM pg_proc WHERE proname = 'vendor_payday_installments'`), '1', 'one function: a call without a shop has one meaning');
});
