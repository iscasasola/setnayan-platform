/**
 * WHO OPENS A SHOP'S BOOKING FEE (migration 20271416650410). Its owner, as before, and a Shop Manager of that shop: reading
 * only, the fee and its top-up, open or closed. Nobody else, no other bill, no change. Real sessions.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const U: Record<string, string> = {};
const O: Record<string, string> = {};
let shop = '';
let otherShop = '';
let hisOwnShop = '';
let event = '';

const NO = ['pausedManager', 'accountManager', 'helper', 'marketing', 'anotherShopsManager', 'stranger'] as const;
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

const order = async (name: string, by: string, key: string, set: { shop?: string | null; status?: string; event?: string | null } = {}) => {
  O[name] = (await one<string>(
    `INSERT INTO public.orders (event_id, user_id, vendor_profile_id, service_key, description, requested_total_php, status, reference_code)
     VALUES ($1,$2,$3,$4,'Sample',1000,$5,$6) RETURNING order_id AS v`,
    [set.event === undefined ? event : set.event, U[by], set.shop === undefined ? shop : set.shop, key, set.status ?? 'submitted', `SNT${name.toUpperCase()}`],
  ))!;
};
const fee = async (name: string, at: string, by: string, set: { kind?: string; status?: string; orderShop?: string; event?: string } = {}) => {
  const ledger =
    (await one<string>(`SELECT ledger_id AS v FROM public.booking_fee_ledger WHERE vendor_profile_id = $1`, [at])) ??
    (await one<string>(`INSERT INTO public.booking_fee_ledger (vendor_profile_id) VALUES ($1) RETURNING ledger_id AS v`, [at]));
  const booking = await one<string>(`INSERT INTO public.event_vendors (event_id, category, vendor_name) VALUES ($1,'photographer','Sample') RETURNING vendor_id AS v`, [set.event ?? event]);
  const charge = (await one<string>(
    `INSERT INTO public.booking_fee_charges (ledger_id, vendor_profile_id, event_id, proposal_amount_centavos, computed_fee_centavos, amount_charged_centavos, schedule_version, source, kind, event_vendor_id)
     VALUES ($1,$2,$3,100000,1000,1000,'t','lock',$4,$5) RETURNING charge_id AS v`,
    [ledger, at, set.event ?? event, set.kind ?? 'primary', booking],
  ))!;
  await order(name, by, `vendor_booking_fee__${charge}`, { shop: set.orderShop ?? at, status: set.status, event: set.event });
  return charge;
};

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['owner', 'manager', 'otherOwner', 'host', ...NO])
    U[who] = (await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who.toLowerCase()}@fees.test`]))!;
  const newShop = async (by: string, name: string) =>
    (await one<string>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1,$2,'Manila',ARRAY['photography']::text[],'verified',now(),'verified') RETURNING vendor_profile_id AS v`,
      [U[by], name],
    ))!;
  shop = await newShop('owner', 'Sample shop');
  otherShop = await newShop('otherOwner', 'Another shop');
  hisOwnShop = await newShop('manager', 'His own shop');
  for (const [at, who, role, duty, paused] of [
    [shop, 'manager', 'admin', 'shop_manager', false],
    [shop, 'pausedManager', 'admin', 'shop_manager', true],
    [shop, 'accountManager', 'agent', 'account_manager', false],
    [shop, 'helper', 'viewer', 'helper', false],
    [shop, 'marketing', 'viewer', 'marketing', false],
    [otherShop, 'anotherShopsManager', 'admin', 'shop_manager', false],
  ] as const)
    await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty, deactivated_at) VALUES ($1,$2,$3,$4,CASE WHEN $5 THEN now() END)`, [at, U[who], role, duty, paused]);
  const newEvent = async (name: string, member: string) => {
    const id = (await one<string>(`INSERT INTO public.events (display_name, event_type) VALUES ($1,'birthday') RETURNING event_id AS v`, [name]))!;
    await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [id, U[member]]);
    return id;
  };
  event = await newEvent('Sample Event', 'host');
  const ownersParty = await newEvent('The owner’s own party', 'owner');
  const managersParty = await newEvent('The manager’s own party', 'manager');

  await fee('fee', shop, 'owner');
  await fee('topup', shop, 'owner', { kind: 'amendment_delta' });
  await fee('cancelled', shop, 'owner', { status: 'cancelled' });
  await fee('paid', shop, 'owner', { status: 'paid' });
  await fee('otherShopsFee', otherShop, 'otherOwner');
  // The bill names one shop and the fee behind it another: neither shop's manager gets it.
  await fee('mixed', otherShop, 'owner', { orderShop: shop });
  await fee('hisCelebration', shop, 'owner', { event: managersParty });
  await order('gift', 'owner', 'vendor_gift__GIFT_CART', { event: null });
  await order('plan', 'owner', 'vendor_plan_pro', { event: null });
  await order('ownersHostOrder', 'owner', 'PAPIC_GUEST', { event: ownersParty, shop: null });
});
after(async () => {
  await db.exec('ROLLBACK');
  await db.close();
});

test('the owner and the Shop Manager open the fee and its top-up, open, paid or cancelled', async () => {
  for (const who of ['owner', 'manager']) for (const o of ['fee', 'topup', 'cancelled', 'paid']) assert.equal(await reads(who, o), true, `${who} · ${o}`);
});

test('a paused seat, an Account Manager, a Helper, Marketing and another shop do not', async () => {
  for (const who of NO) for (const o of ['fee', 'topup', 'cancelled']) assert.equal(await reads(who, o), false, `${who} · ${o}`);
  assert.equal(await reads('manager', 'otherShopsFee'), false);
  for (const who of ['manager', 'anotherShopsManager']) assert.equal(await reads(who, 'mixed'), false, `${who} · a bill and a fee of two shops`);
});

test('the owner’s own host orders stay unreadable; the shop’s gift and plan bills are the shop’s (`a-shops-own-bill-opens-for-its-managers`)', async () => {
  for (const o of ['ownersHostOrder', 'gift', 'plan']) {
    assert.equal(await reads('owner', o), true, `the owner · ${o}`);
    assert.equal(await reads('manager', o), o !== 'ownersHostOrder', `the manager · ${o}`);
  }
});

test('a celebration they are part of themselves stays closed', async () => {
  assert.equal(await reads('manager', 'hisCelebration'), false);
  assert.equal(await reads('owner', 'hisCelebration'), true);
});

test('the couple still sees no fee', async () => {
  for (const o of ['fee', 'topup']) assert.equal(await reads('host', o), false);
});

test('reading is all: no change, no cancel, no removal, no bill of their own making', async () => {
  for (const set of [`status = 'cancelled'`, 'requested_total_php = 1', `user_id = auth.uid()`, `description = 'x'`]) {
    const n = await as('manager', async () => (await db.query(`UPDATE public.orders SET ${set} WHERE order_id = $1`, [O.fee])).affectedRows ?? 0);
    assert.ok(n === 0 || String(n).startsWith('refused'), `${set}: ${n}`);
  }
  assert.match(String(await as('manager', () => db.query(`DELETE FROM public.orders WHERE order_id = $1`, [O.fee]))), /^refused/);
  assert.match(
    String(
      await as('manager', () =>
        db.query(
          `INSERT INTO public.payments (order_id, user_id, amount_php, channel, status) VALUES ($1, auth.uid(), 1000, 'gcash', 'pending')`,
          [O.fee],
        ),
      ),
    ),
    /^refused/,
    'a receipt goes through the server, never by hand',
  );
});

test('an order row with a fee’s key and somebody else’s shop on it can’t be made by hand', async () => {
  const charge = await one<string>(`SELECT replace(service_key, 'vendor_booking_fee__', '') AS v FROM public.orders WHERE order_id = $1`, [O.otherShopsFee]);
  const insert = (who: string) =>
    as(who, () =>
      db.query(
        `INSERT INTO public.orders (user_id, vendor_profile_id, service_key, description, requested_total_php, status, reference_code)
         VALUES (auth.uid(), $1, $2, 'x', 1, 'submitted', 'SNHAND')`,
        [otherShop, `vendor_booking_fee__${charge}`],
      ),
    );
  for (const who of ['manager', 'owner', 'stranger', 'anotherShopsManager']) assert.match(String(await insert(who)), /^refused: permission denied for table orders/, who);
  // And were the table's own permission ever given back, the row guard still refuses it.
  await db.exec('SAVEPOINT g');
  await db.exec('GRANT INSERT ON public.orders TO authenticated');
  const second = String(await insert('manager'));
  await db.exec('ROLLBACK TO SAVEPOINT g; RELEASE SAVEPOINT g');
  assert.match(second, /^refused/);
  assert.doesNotMatch(second, /permission denied/, 'refused by the guard itself');
});

test('the list is for the person signed in: nothing for a visitor', async () => {
  assert.equal(await one(`SELECT has_function_privilege('anon', 'public.my_shops_fee_order_ids()', 'EXECUTE') AS v`), false);
  const mine = await as('manager', async () => (await db.query<{ v: string }>(`SELECT public.my_shops_fee_order_ids() AS v`)).rows.map((r) => r.v).sort());
  assert.deepEqual(mine, [O.fee, O.topup, O.cancelled, O.paid].sort());
  assert.ok(hisOwnShop, 'he also owns a shop, and its fees are his own');
});

test('run twice, it is the same', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const { join } = await import('node:path');
  const dir = join(import.meta.dirname, '../../../../supabase/migrations');
  const sql = readFileSync(join(dir, readdirSync(dir).find((f) => f.startsWith('20271416650410_'))!), 'utf8');
  await db.exec('SAVEPOINT r');
  await db.exec(sql);
  await db.exec(sql);
  assert.equal(await reads('manager', 'fee'), true);
  await db.exec('ROLLBACK TO SAVEPOINT r; RELEASE SAVEPOINT r');
});
