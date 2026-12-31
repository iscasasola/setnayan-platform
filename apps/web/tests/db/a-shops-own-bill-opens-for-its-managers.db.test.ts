/**
 * WHO OPENS A BILL OF THE SHOP ITSELF (migration 20271417500461): its plan, seats, branches, tools and gifts, for no event.
 * Its owner and an unpaused Shop Manager read it, whichever of them started it. Reading only, and nobody else.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const U: Record<string, string> = {};
const O: Record<string, string> = {};
let shop = '';
let event = '';

const NO = ['pausedManager', 'accountManager', 'branchManager', 'helper', 'marketing', 'eventCrew', 'anotherShopsManager', 'otherOwner', 'host', 'stranger'] as const;
const one = async <T,>(sql: string, args: unknown[] = []) => (await db.query<{ v: T }>(sql, args)).rows[0]?.v ?? null;

/** As this person; what they did is thrown away. */
async function as<T>(who: string, fn: () => Promise<T>): Promise<T | string> {
  await db.exec('SAVEPOINT s');
  try {
    await setAuthUid(db, U[who]!);
    await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', true)`);
    await db.exec('SET LOCAL ROLE authenticated');
    return await fn();
  } catch (e) {
    return `refused: ${(e as Error).message}`;
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT s; RELEASE SAVEPOINT s');
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
}
const reads = async (who: string, order: string) => (await as(who, () => one<string>(`SELECT order_id AS v FROM public.orders WHERE order_id = $1`, [O[order]]))) === O[order];
/** Whatever is done in here is thrown away. */
async function aside(fn: () => Promise<void>) {
  await db.exec('SAVEPOINT aside');
  try {
    await fn();
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT aside; RELEASE SAVEPOINT aside');
  }
}

const order = async (name: string, by: string, key: string, set: { shop?: string | null; status?: string; event?: string | null } = {}) => {
  O[name] = (await one<string>(
    `INSERT INTO public.orders (event_id, user_id, vendor_profile_id, service_key, description, requested_total_php, status, reference_code)
     VALUES ($1,$2,$3,$4,'Sample',1000,$5,$6) RETURNING order_id AS v`,
    [set.event ?? null, U[by], set.shop === undefined ? shop : set.shop, key, set.status ?? 'submitted', `SNT${name.toUpperCase()}`],
  ))!;
};
const BILLS = ['plan', 'seat', 'gift', 'tool', 'paidPlan', 'cancelledSeat', 'managersSeat'] as const;

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['owner', 'manager', 'secondManager', ...NO])
    U[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who.toLowerCase()}@bills.test`]))!;
  const newShop = async (by: string, name: string) =>
    (await one<string>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1,$2,'Manila',ARRAY['photography']::text[],'verified',now(),'verified') RETURNING vendor_profile_id AS v`,
      [U[by], name],
    ))!;
  shop = await newShop('owner', 'Sample shop');
  const otherShop = await newShop('otherOwner', 'Another shop');
  for (const [at, who, role, duty, paused] of [
    [shop, 'manager', 'admin', 'shop_manager', false],
    [shop, 'secondManager', 'admin', 'shop_manager', false],
    [shop, 'pausedManager', 'admin', 'shop_manager', true],
    [shop, 'accountManager', 'agent', 'account_manager', false],
    [shop, 'branchManager', 'agent', 'branch_manager', false],
    [shop, 'helper', 'viewer', 'helper', false],
    [shop, 'marketing', 'viewer', 'marketing', false],
    [shop, 'eventCrew', 'viewer', 'event_crew', false],
    [otherShop, 'anotherShopsManager', 'admin', 'shop_manager', false],
  ] as const)
    await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty, deactivated_at) VALUES ($1,$2,$3,$4,CASE WHEN $5 THEN now() END)`, [at, U[who], role, duty, paused]);
  event = (await one<string>(`INSERT INTO public.events (display_name, event_type) VALUES ('Sample Event','birthday') RETURNING event_id AS v`))!;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [event, U.host]);

  await order('plan', 'owner', 'vendor_subscription__a');
  await order('seat', 'owner', 'vendor_extra_seat__a');
  await order('gift', 'owner', 'vendor_gift__GIFT_CART');
  await order('tool', 'owner', 'vendor_tool_cake_tool');
  await order('paidPlan', 'owner', 'vendor_subscription__b', { status: 'paid' });
  await order('cancelledSeat', 'owner', 'vendor_extra_seat__b', { status: 'cancelled' });
  await order('managersSeat', 'manager', 'vendor_extra_seat__c');
  await order('otherShopsPlan', 'otherOwner', 'vendor_subscription__c', { shop: otherShop });
  // Not bills of the shop: a host's purchases, with and without an event, and one from the time orders named the shop booked.
  await order('hosts', 'host', 'PAPIC_GUEST', { shop: null, event });
  await order('hostsBooking', 'host', 'photography', { event });
  await order('ownersOwn', 'owner', 'PAPIC_GUEST', { shop: null });
  await order('forAnEvent', 'owner', 'vendor_3d_booth_event', { event });
});
after(async () => {
  await db.exec('ROLLBACK');
  await db.close();
});

test('the owner and a Shop Manager read a bill either of them started, open, paid or cancelled', async () => {
  for (const who of ['owner', 'manager', 'secondManager']) for (const o of BILLS) assert.equal(await reads(who, o), true, `${who} · ${o}`);
});

test('a paused seat, the other roles, another shop and a host read none', async () => {
  for (const who of NO) for (const o of BILLS) assert.equal(await reads(who, o), false, `${who} · ${o}`);
  for (const who of ['owner', 'manager']) assert.equal(await reads(who, 'otherShopsPlan'), false, `${who} · another shop's`);
});

test('nothing else of the person who started a bill opens with it', async () => {
  for (const o of ['ownersOwn', 'forAnEvent', 'hosts', 'hostsBooking']) assert.equal(await reads('manager', o), false, o);
  assert.equal(await reads('owner', 'ownersOwn'), true);
});

test('a host’s order after its event is gone stays closed to the shop', async () => {
  await aside(async () => {
    await db.query(`UPDATE public.orders SET event_id = NULL WHERE order_id = ANY($1)`, [[O.hosts, O.hostsBooking]]);
    for (const who of ['owner', 'manager']) for (const o of ['hosts', 'hostsBooking']) assert.equal(await reads(who, o), false, `${who} · ${o}`);
    assert.equal(await reads('host', 'hosts'), true, 'and is still theirs');
  });
});

test('after a handover the new owner reads the shop’s bills, and the old one only what they started', async () => {
  await aside(async () => {
    await db.query(`UPDATE public.vendor_profiles SET user_id = $2 WHERE vendor_profile_id = $1`, [shop, U.secondManager]);
    await db.query(`UPDATE public.vendor_team_members SET deactivated_at = now() WHERE vendor_profile_id = $1 AND user_id = $2`, [shop, U.owner]);
    for (const o of BILLS) assert.equal(await reads('secondManager', o), true, `the new owner · ${o}`);
    assert.equal(await reads('owner', 'managersSeat'), false);
    assert.equal(await reads('owner', 'plan'), true);
  });
});

test('reading is all: no change, no cancel, no removal, no bill or payment by hand', async () => {
  for (const set of [`status = 'cancelled'`, 'requested_total_php = 1', `user_id = auth.uid()`, `description = 'x'`]) {
    const n = await as('manager', async () => (await db.query(`UPDATE public.orders SET ${set} WHERE order_id = $1`, [O.plan])).affectedRows ?? 0);
    assert.ok(n === 0 || String(n).startsWith('refused'), `${set}: ${n}`);
  }
  assert.match(String(await as('manager', () => db.query(`DELETE FROM public.orders WHERE order_id = $1`, [O.plan]))), /^refused/);
  assert.match(
    String(await as('manager', () => db.query(`INSERT INTO public.payments (order_id, user_id, amount_php, channel, status) VALUES ($1, auth.uid(), 1000, 'gcash', 'pending')`, [O.plan]))),
    /^refused/,
  );
  assert.match(
    String(
      await as('manager', () =>
        db.query(
          `INSERT INTO public.orders (user_id, vendor_profile_id, service_key, description, requested_total_php, status, reference_code) VALUES (auth.uid(), $1, 'vendor_extra_seat__z', 'x', 1, 'submitted', 'SNHAND')`,
          [shop],
        ),
      ),
    ),
    /^refused/,
  );
});

test('the list is for the person signed in: nothing for a visitor', async () => {
  assert.equal(await one(`SELECT has_function_privilege('anon', 'public.my_shops_bill_order_ids()', 'EXECUTE') AS v`), false);
  const mine = await as('manager', async () => (await db.query<{ v: string }>(`SELECT public.my_shops_bill_order_ids() AS v`)).rows.map((r) => r.v).sort());
  assert.deepEqual(mine, BILLS.map((b) => O[b]).sort());
});

test('run twice, it is the same', async () => {
  const sql = readFileSync(join(import.meta.dirname, '../../../../supabase/migrations/20271417500461_a_shops_own_bill_opens_for_its_managers.sql'), 'utf8');
  await aside(async () => {
    await db.exec(sql);
    await db.exec(sql);
    assert.equal(await reads('manager', 'plan'), true);
    assert.equal(await reads('helper', 'plan'), false);
  });
});
