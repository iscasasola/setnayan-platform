/**
 * 👟 THE SHOE MAKER KEEPS THEIR FEET PRIVATE — the database half of the Shoe Maker's S4 (owner, 21 Dec 2026: *"make
 * ring maker and other makers live"*; specs SHOE_MAKER_PLAN_2026-12-12 S4). Migration 20271387876315, which follows the
 * cake and gown tables.
 *
 *   1 · A client (a host of the event) reads the design they sent in their own chat, with the feet they sent — and not
 *       a design in another chat. A guest of the same event and another shop read nothing.
 *   2 · The shoemaker's fit (shoe_fittings) is the shop's only: the client, their co-host and another shop read nothing.
 *   3 · A shop's library (with its prices) is the shop's only: a client in that shop's chat reads none of it directly.
 *       shoe_designs carries no column that could hold a price.
 *   4 · A person's kept feet (shoe_client_feet) are theirs alone: their co-host and the shop read nothing.
 *   5 · Nobody signed in writes any of the four tables (only the server does), and anon reaches nothing.
 *   6 · The size caps hold, and a design's shop is its chat's shop.
 *
 * Run: cd apps/web && npx tsx --test tests/db/shoe-maker-keeps-their-feet-private.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

let client: string;
let cohost: string;
let guest: string;
let makerA: string;
let makerB: string;
let otherClient: string;
let shopA: string;
let shopB: string;
let threadA: string;
let threadB: string;
let designA: string;
let designB: string;

const SHOE_TABLES = ['vendor_shoe_makers', 'shoe_designs', 'shoe_fittings', 'shoe_client_feet'] as const;
const FEET = { left: { lengthCm: 23.8, widthCm: 9.1 }, right: { lengthCm: 24, widthCm: 9.2 } };

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  const r = await db.query<Record<string, unknown>>(sql, params);
  const row = r.rows[0];
  if (!row) throw new Error(`no row: ${sql}`);
  return (row.v ?? Object.values(row)[0]) as T;
}

async function newUser(email: string, accountType: 'customer' | 'vendor'): Promise<string> {
  return one<string>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', $2::text)) RETURNING id AS v`, [email, accountType]);
}

async function shopOf(user: string, name: string): Promise<string> {
  const existing = await db.query<{ vendor_profile_id: string }>(`SELECT vendor_profile_id FROM public.vendor_profiles WHERE user_id = $1`, [user]);
  return (
    existing.rows[0]?.vendor_profile_id ??
    one<string>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services)
       VALUES ($1, $2, 'Marikina', ARRAY['custom_made_shoes']::text[]) RETURNING vendor_profile_id AS v`,
      [user, name],
    )
  );
}

/** Run `sql` as a signed-in person (RLS on). Returns the rows, or throws what the database threw. */
async function asUser(uid: string, sql: string, params: unknown[] = []): Promise<Record<string, unknown>[]> {
  await db.exec(`SET ROLE authenticated`);
  try {
    await setAuthUid(db, uid);
    return (await db.query<Record<string, unknown>>(sql, params)).rows;
  } finally {
    await db.exec(`RESET ROLE`);
    await setAuthUid(db, null);
  }
}

async function seen(uid: string, table: string, where = 'TRUE', params: unknown[] = []): Promise<number> {
  return (await asUser(uid, `SELECT 1 FROM public.${table} WHERE ${where}`, params)).length;
}

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  await setAuthUid(db, null);

  client = await newUser('shoe-client@test.test', 'customer');
  cohost = await newUser('shoe-cohost@test.test', 'customer');
  guest = await newUser('shoe-guest@test.test', 'customer');
  otherClient = await newUser('shoe-other@test.test', 'customer');
  makerA = await newUser('shoe-shop-a@test.test', 'vendor');
  makerB = await newUser('shoe-shop-b@test.test', 'vendor');
  shopA = await shopOf(makerA, 'Sapatos ni Andres');
  shopB = await shopOf(makerB, 'Bota ni Berto');

  const eventA = await one<string>(`INSERT INTO public.events (display_name, event_type) VALUES ('Ana turns 30', 'birthday') RETURNING event_id AS v`);
  const eventB = await one<string>(`INSERT INTO public.events (display_name, event_type) VALUES ('Cora turns 40', 'birthday') RETURNING event_id AS v`);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'couple'), ($1, $4, 'guest')`, [eventA, client, cohost, guest]);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [eventB, otherClient]);

  const thread = `INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, inquiry_status) VALUES ($1, $2, $3, 'accepted') RETURNING thread_id AS v`;
  threadA = await one<string>(thread, [eventA, shopA, client]);
  threadB = await one<string>(thread, [eventB, shopB, otherClient]);

  // What the server writes (service role = no RLS here).
  const send = `INSERT INTO public.shoe_designs (vendor_profile_id, thread_id, config, design, feet, created_by)
                VALUES ($1, $2, '{"v":1}'::jsonb, '{"title":"Bride · Heels","rows":[]}'::jsonb, $3::jsonb, $4) RETURNING design_id AS v`;
  designA = await one<string>(send, [shopA, threadA, JSON.stringify(FEET), client]);
  designB = await one<string>(send, [shopB, threadB, null, otherClient]);
  await db.query(`INSERT INTO public.shoe_fittings (design_id, fit, updated_by) VALUES ($1, '{"last":"A-37"}'::jsonb, $2), ($3, '{"last":"B-40"}'::jsonb, $4)`, [designA, makerA, designB, makerB]);
  await db.query(`INSERT INTO public.vendor_shoe_makers (vendor_profile_id, options) VALUES ($1, '{"v":1}'::jsonb)`, [shopA]);
  await db.query(`INSERT INTO public.shoe_client_feet (user_id, feet) VALUES ($1, $2::jsonb)`, [client, JSON.stringify(FEET)]);
});

after(async () => {
  await db?.close();
});

test('replay applies every migration incl. the shoe maker tables', () => {
  assert.equal(replay.applied, replay.total);
});

test('1 · a client reads the design they sent, with their feet; a guest and another shop read nothing', async () => {
  assert.equal(await seen(client, 'shoe_designs', 'design_id = $1', [designA]), 1, 'the client cannot read their own design');
  assert.equal(await seen(cohost, 'shoe_designs', 'design_id = $1', [designA]), 1, 'their co-host cannot read the design');
  assert.equal(await seen(makerA, 'shoe_designs', 'design_id = $1', [designA]), 1, 'their shoemaker cannot read the design');
  const row = (await asUser(client, `SELECT feet FROM public.shoe_designs WHERE design_id = $1`, [designA]))[0];
  assert.deepEqual(row?.feet, FEET, 'their feet did not come back as they sent them');
  assert.equal(await seen(client, 'shoe_designs', 'design_id = $1', [designB]), 0, 'the client reads another couple’s design');
  assert.equal(await seen(guest, 'shoe_designs'), 0, 'a guest of the same event reads the design');
  assert.equal(await seen(makerB, 'shoe_designs', 'design_id = $1', [designA]), 0, 'another shop reads the design');
  assert.equal(await seen(otherClient, 'shoe_designs', 'design_id = $1', [designA]), 0, 'another couple reads the design');
});

test('2 · the shoemaker’s fit is the shop’s only', async () => {
  assert.equal(await seen(makerA, 'shoe_fittings', 'design_id = $1', [designA]), 1, 'the shop cannot read its own fit');
  assert.equal(await seen(client, 'shoe_fittings'), 0, 'the client reads the shoemaker’s fit');
  assert.equal(await seen(cohost, 'shoe_fittings'), 0, 'their co-host reads the shoemaker’s fit');
  assert.equal(await seen(guest, 'shoe_fittings'), 0, 'a guest reads the shoemaker’s fit');
  assert.equal(await seen(makerB, 'shoe_fittings', 'design_id = $1', [designA]), 0, 'another shop reads the fit');
  assert.equal(await seen(makerB, 'shoe_fittings', 'design_id = $1', [designB]), 1, 'shop B cannot read its own fit');
});

test('3 · a shop’s library is the shop’s; a design row holds no price', async () => {
  assert.equal(await seen(makerA, 'vendor_shoe_makers'), 1, 'the shop cannot read its own library');
  assert.equal(await seen(client, 'vendor_shoe_makers'), 0, 'a client in that shop’s chat reads its library (with its prices) directly');
  assert.equal(await seen(makerB, 'vendor_shoe_makers'), 0, 'another shop reads the library');
  const cols = (await db.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'shoe_designs'`)).rows.map((r) => r.column_name);
  assert.ok(cols.includes('feet') && cols.includes('design'), `shoe_designs columns did not read: ${cols.join(', ')}`);
  const money = cols.filter((c) => /cost|price|centavos|estimate|line/i.test(c));
  assert.deepEqual(money, [], `shoe_designs carries a money column: ${money.join(', ')}`);
});

test('4 · kept feet are the person’s alone', async () => {
  assert.equal(await seen(client, 'shoe_client_feet'), 1, 'the person cannot read their own kept feet');
  assert.equal(await seen(cohost, 'shoe_client_feet'), 0, 'their co-host reads their kept feet');
  assert.equal(await seen(makerA, 'shoe_client_feet'), 0, 'their shoemaker reads their kept feet');
  assert.equal(await seen(otherClient, 'shoe_client_feet'), 0, 'another person reads their kept feet');
});

test('5 · nobody signed in writes the shoe tables, and anon reaches nothing', async () => {
  const stamp: Record<(typeof SHOE_TABLES)[number], string> = { vendor_shoe_makers: 'updated_at', shoe_designs: 'created_at', shoe_fittings: 'fit_at', shoe_client_feet: 'updated_at' };
  for (const t of SHOE_TABLES) {
    await assert.rejects(asUser(makerA, `DELETE FROM public.${t}`), /permission denied/i, `${t}: a signed-in session may DELETE`);
    await assert.rejects(asUser(client, `UPDATE public.${t} SET ${stamp[t]} = now()`), /permission denied/i, `${t}: a signed-in session may UPDATE`);
  }
  await assert.rejects(
    asUser(client, `INSERT INTO public.shoe_designs (vendor_profile_id, thread_id, config, design) VALUES ($1, $2, '{}'::jsonb, '{}'::jsonb)`, [shopA, threadA]),
    /permission denied/i,
    'a client may write a design straight through the API',
  );
  await assert.rejects(asUser(client, `INSERT INTO public.shoe_client_feet (user_id, feet) VALUES ($1, '{}'::jsonb)`, [client]), /permission denied/i, 'a person may write kept feet straight through the API');
  await db.exec(`SET ROLE anon`);
  try {
    for (const t of SHOE_TABLES) await assert.rejects(db.query(`SELECT 1 FROM public.${t}`), /permission denied/i, `anon reads ${t}`);
  } finally {
    await db.exec(`RESET ROLE`);
  }
});

test('6 · the caps hold, and a design’s shop is its chat’s', async () => {
  const big = (n: number) => JSON.stringify({ pad: 'x'.repeat(n) });
  const ins = `INSERT INTO public.shoe_designs (vendor_profile_id, thread_id, config, design, feet) VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb)`;
  await assert.rejects(db.query(ins, [shopA, threadA, big(9000), '{}', null]), /check constraint/i, 'a config over its cap was stored');
  await assert.rejects(db.query(ins, [shopA, threadA, '{}', '{}', big(5000)]), /check constraint/i, 'feet over their cap were stored');
  await assert.rejects(db.query(`INSERT INTO public.vendor_shoe_makers (vendor_profile_id, options) VALUES ($1, $2::jsonb)`, [shopB, big(17000)]), /check constraint/i, 'a library over its cap was stored');
  await assert.rejects(db.query(ins, [shopB, threadA, '{}', '{}', null]), /must be its chat/i, 'a design was filed under a shop that is not the chat’s');
  await assert.rejects(db.query(`INSERT INTO public.shoe_client_feet (user_id, feet) VALUES ($1, '[]'::jsonb)`, [otherClient]), /check constraint/i, 'kept feet that are not an object were stored');
});
