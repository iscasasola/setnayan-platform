/**
 * A SHOP'S PLANNING STEPS ARE ITS OWN — migration 20271417500480.
 *
 * A supplier reads, adds and removes the steps it added itself. The hosts read all of theirs, and whoever coordinates the
 * event reads its steps on their own seat: while that seat is on and has the schedule, and a step that names an amount
 * (in its field or typed in its words) only when they may see amounts.
 *
 * Run (from apps/web): tsx --test tests/db/a-shops-planning-steps-are-its-own.db.test.ts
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

let seq = 0;
async function newUser(): Promise<string> {
  return (await q<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [`steps-${++seq}@test.local`]))[0]!.id;
}
async function newShop(owner: string): Promise<string> {
  return (await q<{ v: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, $2, 'Manila', ARRAY['photography']::text[], 'verified', NOW(), 'verified') RETURNING vendor_profile_id AS v`,
    [owner, `Shop ${++seq}`]))[0]!.v;
}
async function seat(shop: string, role: string, duty: string): Promise<string> {
  const user = await newUser();
  await q(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty) VALUES ($1, $2, $3::public.vendor_team_role, $4)`, [shop, user, role, duty]);
  return user;
}

/** The Account Manager is given this client: the conversation is theirs. */
const give = (event: string, shop: string, user: string) =>
  q(`UPDATE public.chat_threads SET handled_by_member_id = (SELECT vendor_team_member_id FROM public.vendor_team_members WHERE vendor_profile_id = $2 AND user_id = $3)
      WHERE event_id = $1 AND vendor_profile_id = $2`, [event, shop, user]);

type World = { event: string; host: string; owner: string; shop: string; otherOwner: string; otherShop: string };
async function step(event: string, shop: string | null, by: string, label: string, amount: number | null, notes: string | null = null): Promise<void> {
  await q(
    `INSERT INTO public.event_preparation_items (event_id, vendor_profile_id, due_date, label, kind, amount_php, source_tag, created_by, notes)
     VALUES ($1, $2, (NOW() AT TIME ZONE 'Asia/Manila')::date + 10, $3, $4, $5, $6, $7, $8)`,
    [event, shop, label, amount === null ? 'task' : 'payment', amount, shop ? 'vendor_prep' : 'couple_manual', by, notes]);
}
/** One event, two suppliers with an open chat, and their steps beside the hosts' own. */
async function world(): Promise<World> {
  const host = await newUser();
  const event = (await q<{ e: string }>(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('A celebration', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS e`))[0]!.e;
  await q(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [event, host]);
  const owner = await newUser();
  const shop = await newShop(owner);
  const otherOwner = await newUser();
  const otherShop = await newShop(otherOwner);
  for (const s of [shop, otherShop]) {
    await q(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, inquiry_status) VALUES ($1, $2, $3, 'accepted')`, [event, s, host]);
  }
  await step(event, null, host, 'Hosts: buy candles', null, 'About ₱5,000, ask Tita');
  await step(event, null, host, 'Hosts: call the church', null);
  await step(event, null, host, 'Hosts: pay the florist', 8000);
  await step(event, shop, owner, 'Shop one: send the songs', null, 'By email');
  await step(event, otherShop, otherOwner, 'Shop two: second payment', 5000);
  return { event, host, owner, shop, otherOwner, otherShop };
}
const labels = (uid: string, event: string) =>
  as(uid, async () => (await q<{ label: string }>(`SELECT label FROM public.event_preparation_items WHERE event_id = $1 ORDER BY label`, [event])).map((r) => r.label));
const ALL = ['Hosts: buy candles', 'Hosts: call the church', 'Hosts: pay the florist', 'Shop one: send the songs', 'Shop two: second payment'];
/** No amount in the field and none typed; one of the two has no notes at all. */
const NO_AMOUNT = ['Hosts: call the church', 'Shop one: send the songs'];

async function coordinator(event: string, areas: Record<string, string>, shopIs: 'none' | 'in a chat' | 'booked' = 'none'): Promise<string> {
  const user = await newUser();
  if (shopIs !== 'none') {
    const s = await newShop(user);
    await q(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, inquiry_status) VALUES ($1, $2, $3, 'accepted')`, [event, s, user]);
    if (shopIs === 'booked') {
      await q(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id) VALUES ($1, 'photographer', 'Their shop', 'contracted', $2)`, [event, s]);
    }
  }
  await q(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'coordinator')`, [event, user]);
  await q(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, permissions_json, accepted_at)
           VALUES ($1, $2, 'wedding_planner_external', $3::jsonb, NOW())`, [event, user, JSON.stringify({ areas })]);
  return user;
}

test('a shop’s owner, Shop Manager and Account Manager read the steps their shop added, and no other', async () => {
  const w = await world();
  const manager = await seat(w.shop, 'admin', 'shop_manager');
  const account = await seat(w.shop, 'agent', 'account_manager');
  assert.deepEqual(await labels(account, w.event), [], 'a client that was not given to them');
  await give(w.event, w.shop, account);
  for (const uid of [w.owner, manager, account]) assert.deepEqual(await labels(uid, w.event), ['Shop one: send the songs']);
  assert.deepEqual(await labels(w.otherOwner, w.event), ['Shop two: second payment']);
});

test('a Helper, Marketing and Event Crew seat reads none', async () => {
  const w = await world();
  for (const duty of ['helper', 'marketing', 'event_crew']) assert.deepEqual(await labels(await seat(w.shop, 'viewer', duty), w.event), [], duty);
});

test('the hosts read, tick and remove every step of their event', async () => {
  const w = await world();
  assert.deepEqual(await labels(w.host, w.event), ALL);
  await as(w.host, async () => {
    const ticked = await q(`UPDATE public.event_preparation_items SET completed_at = NOW() WHERE event_id = $1 RETURNING item_id`, [w.event]);
    assert.equal(ticked.length, ALL.length);
    const gone = await q(`DELETE FROM public.event_preparation_items WHERE event_id = $1 AND label LIKE 'Shop two%' RETURNING item_id`, [w.event]);
    assert.equal(gone.length, 1);
  });
});

test('a coordinator reads the event’s steps; one that names an amount only with the amounts on', async () => {
  const w = await world();
  assert.deepEqual(await labels(await coordinator(w.event, { schedule: 'view', budget: 'view' }), w.event), ALL);
  // Closed: an amount in its field, and one typed in the notes. Read: a step with plain notes, and one with none.
  assert.deepEqual(await labels(await coordinator(w.event, { schedule: 'view' }), w.event), NO_AMOUNT);
});

test('a coordinator whose shop is also on the event keeps the steps, on the coordinator’s seat', async () => {
  const w = await world();
  for (const shopIs of ['in a chat', 'booked'] as const) {
    assert.deepEqual(await labels(await coordinator(w.event, { schedule: 'edit', vendors: 'edit' }, shopIs), w.event), NO_AMOUNT, shopIs);
  }
});

test('a coordinator whose seat is switched off reads none, and one who is a supplier needs the schedule', async () => {
  const w = await world();
  assert.deepEqual(await labels(await coordinator(w.event, { schedule: '', guest_list: '', seat_plan: '', vendors: '' }), w.event), []);
  assert.deepEqual(await labels(await coordinator(w.event, { vendors: 'view' }, 'in a chat'), w.event), []);
});

test('somebody not on the event reads none', async () => {
  const w = await world();
  assert.deepEqual(await labels(await newUser(), w.event), []);
});

test('a shop adds and removes its own steps only, and a reading seat neither', async () => {
  const w = await world();
  const account = await seat(w.shop, 'agent', 'account_manager');
  await give(w.event, w.shop, account);
  const helper = await seat(w.shop, 'viewer', 'helper');
  const add = (uid: string, shop: string) =>
    as(uid, () =>
      q(`INSERT INTO public.event_preparation_items (event_id, vendor_profile_id, due_date, label, kind, source_tag, created_by)
         VALUES ($1, $2, (NOW() AT TIME ZONE 'Asia/Manila')::date + 5, 'New step', 'task', 'vendor_prep', $3) RETURNING item_id`, [w.event, shop, uid]));
  const drop = (uid: string, label: string) =>
    as(uid, async () => (await q(`DELETE FROM public.event_preparation_items WHERE event_id = $1 AND label = $2 RETURNING item_id`, [w.event, label])).length);

  assert.equal((await add(account, w.shop)).length, 1);
  await assert.rejects(add(helper, w.shop), /row-level security/);
  await assert.rejects(add(account, w.otherShop), /row-level security/);
  assert.equal(await drop(helper, 'New step'), 0);
  assert.equal(await drop(account, 'Shop two: second payment'), 0);
  assert.equal(await drop(account, 'Hosts: call the church'), 0);
  assert.equal(await drop(account, 'New step'), 1);
});
