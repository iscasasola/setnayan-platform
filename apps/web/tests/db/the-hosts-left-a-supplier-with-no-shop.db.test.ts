/**
 * THE HOSTS LEFT A SUPPLIER WHO HAS NO SHOP HERE, and took that back.
 *
 * Nobody can answer for a supplier the hosts typed themselves, so a host ends that booking alone. The payment stays, nothing is
 * deleted, and "We still have them" gives back exactly what stood.
 *
 * Run (from apps/web): tsx --test tests/db/the-hosts-left-a-supplier-with-no-shop.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

const FILE = join(dirname(fileURLToPath(import.meta.url)), '../../../../supabase/migrations/20271417500488_the_hosts_left_a_supplier_with_no_shop.sql');

let db: PGlite;
before(async () => {
  db = (await createReplayedDb()).db;
});
after(async () => {
  await db?.close();
});

const rows = async <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows;
const v = async <T = string>(sql: string, args: unknown[] = []) => (await rows<{ v: T }>(sql, args))[0]?.v as T;
async function as<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec(`SET ROLE authenticated`);
  try {
    return await fn();
  } finally {
    await db.exec(`RESET ROLE`);
    await setAuthUid(db, null);
    await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`);
  }
}
let n = 0;
const person = () => v(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id AS v`, [`left-${++n}-${Date.now()}@t.local`]);

/** A venue the hosts typed: ₱30,000 in two payments, ₱10,000 logged, a schedule item, and the seat its person was given. */
async function typed(status: 'contracted' | 'deposit_paid' | 'considering' | 'shortlisted', paid = true, category = 'venue') {
  const [host, partner, coordinator, other, theirs] = [await person(), await person(), await person(), await person(), await person()];
  const event = await v(`INSERT INTO public.events (for_whom, display_name, event_type, event_date, event_date_precision) VALUES ('someone','A celebration','birthday','2030-06-01','day') RETURNING event_id AS v`);
  for (const u of [host, partner]) await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1,$2,'couple')`, [event, u]);
  await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, permissions_json, accepted_at) VALUES ($1,$2,'wedding_planner_external','{"vendors":"edit"}'::jsonb,now())`, [event, coordinator]);
  const card = await v(`INSERT INTO public.event_manual_vendors (event_id, business_name, address) VALUES ($1,'Lake House','3 Lake St') RETURNING manual_vendor_id AS v`, [event]);
  const line = await v(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, manual_vendor_id, status, source, total_cost_php) VALUES ($1,$4::public.vendor_category,'Lake House',$2,$3::public.vendor_status,'host_manual',30000) RETURNING vendor_id AS v`,
    [event, card, status, category],
  );
  for (const [label, day] of [['First payment', '2030-01-10'], ['Balance', '2030-05-10']])
    await db.query(`INSERT INTO public.event_vendor_line_items (event_id, vendor_id, label, amount_php, due_date) VALUES ($1,$2,$3,15000,$4::date)`, [event, line, label, day]);
  if (paid) await db.query(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php) VALUES ($1,$2,10000)`, [event, line]);
  await db.query(`INSERT INTO public.event_schedule_blocks (event_id, block_type, label, start_at, responsible_vendor_ids) VALUES ($1,'custom','Doors open','2030-06-01T08:00:00+08:00',ARRAY[$2]::uuid[])`, [event, line]);
  await db.query(`INSERT INTO public.event_moderators (event_id, user_id, role_subtype, permissions_json, accepted_at, opened_by_event_vendor_id) VALUES ($1,$2,'wedding_planner_external','{}'::jsonb,now(),$3)`, [event, theirs, line]);
  return { host, partner, coordinator, other, theirs, event, line };
}
type T = Awaited<ReturnType<typeof typed>>;
type R = { result: string; ask_id?: string };
const leave = (who: string, b: T) => as(who, () => v<R>(`SELECT public.hosts_leave_supplier($1) AS v`, [b.line]));
const back = (who: string, b: T) => as(who, () => v<R>(`SELECT public.hosts_still_have_supplier($1) AS v`, [b.line]));
const status = (b: T) => v(`SELECT status::text AS v FROM public.event_vendors WHERE vendor_id = $1`, [b.line]);
const marks = (b: T) => rows<{ state: string }>(`SELECT state FROM public.booking_end_asks WHERE event_vendor_id = $1 ORDER BY asked_at, state`, [b.line]).then((r) => r.map((x) => x.state));
/** Everything the event holds about them, row by row. Only the clock of a write is left out. */
const all = async (b: T) => {
  const out: Record<string, unknown> = {};
  for (const table of ['event_vendors', 'event_manual_vendors', 'event_vendor_line_items', 'event_vendor_payments', 'event_schedule_blocks', 'event_moderators', 'guest_groups', 'events'])
    out[table] = (await rows<{ r: Record<string, unknown> }>(`SELECT to_jsonb(t) AS r FROM public.${table} t WHERE t.event_id = $1`, [b.event]))
      .map(({ r }) => JSON.stringify(Object.entries(r).filter(([k]) => k !== 'updated_at' && !k.endsWith('_rev')).sort()))
      .sort();
  return out;
};

for (const was of ['contracted', 'deposit_paid', 'considering', 'shortlisted'] as const)
  test(`${was}: left, everything stays on record; taken back, row by row as it was`, async () => {
    const b = await typed(was);
    const stood = await all(b);
    assert.deepEqual(Object.values(stood).map((r) => (r as unknown[]).length).slice(0, 6), [1, 1, 2, 1, 1, 2], 'fixture');
    assert.equal((await leave(b.host, b)).result, 'left');
    assert.ok(['considering', 'shortlisted'].includes(await status(b)));
    const left = await all(b);
    for (const same of ['event_manual_vendors', 'event_vendor_line_items', 'event_vendor_payments', 'event_schedule_blocks', 'guest_groups', 'events']) assert.deepEqual(left[same], stood[same], `${same} changed by leaving`);
    assert.deepEqual(await rows(`SELECT state, reason, vendor_profile_id, asked_side, asked_by, closed_at IS NOT NULL AS closed FROM public.booking_end_asks WHERE event_vendor_id = $1`, [b.line]), [
      { state: 'ended_by_hosts', reason: 'The hosts left this supplier.', vendor_profile_id: null, asked_side: 'couple', asked_by: b.host, closed: true },
    ]);

    assert.equal((await back(b.partner, b)).result, 'taken_back');
    assert.deepEqual(await all(b), stood, 'taken back is not exactly what stood');
    assert.deepEqual(await marks(b), ['taken_back']);
    assert.equal((await back(b.host, b)).result, 'not_left');
  });

test('left twice is one line, and a payment logged by the other host meanwhile stays', async () => {
  const b = await typed('contracted');
  const first = await leave(b.host, b);
  await as(b.partner, () => db.query(`INSERT INTO public.event_vendor_payments (event_id, vendor_id, amount_php) VALUES ($1,$2,5000)`, [b.event, b.line]));
  assert.deepEqual(await leave(b.partner, b), { result: 'already_left', ask_id: first.ask_id });
  assert.equal(await status(b), 'considering', 'a payment after leaving booked them again');
  assert.deepEqual(await marks(b), ['ended_by_hosts']);
  assert.equal(await v<number>(`SELECT sum(amount_php)::int AS v FROM public.event_vendor_payments WHERE vendor_id = $1`, [b.line]), 15000);
  await assert.rejects(
    db.query(`INSERT INTO public.booking_end_asks (event_id, event_vendor_id, asked_side, reason, state, closed_at) VALUES ($1,$2,'couple','Again','ended_by_hosts',now())`, [b.event, b.line]),
    /booking_end_asks_one_left/,
  );
  // Booked again by hand, and left again: the first line is closed, one stands.
  await db.query(`UPDATE public.event_vendors SET status = 'contracted' WHERE vendor_id = $1`, [b.line]);
  assert.equal((await leave(b.host, b)).result, 'left');
  assert.deepEqual((await marks(b)).sort(), ['ended_by_hosts', 'taken_back']);
});

test('only a host: a coordinator, a stranger and nobody are refused, and change nothing', async () => {
  const b = await typed('contracted');
  for (const who of [b.coordinator, b.other, b.theirs]) {
    await assert.rejects(leave(who, b), /not your supplier/);
    await assert.rejects(back(who, b), /not your supplier/);
  }
  await db.exec(`SET ROLE anon`);
  await assert.rejects(db.query(`SELECT public.hosts_leave_supplier($1)`, [b.line]), /permission denied/);
  await db.exec(`RESET ROLE`);
  assert.deepEqual([await status(b), await marks(b)], ['contracted', []]);
  // The coordinator may read that they were left (no amount is a column they can select), a stranger reads nothing.
  await leave(b.host, b);
  const read = (who: string) => as(who, () => rows(`SELECT state FROM public.booking_end_asks WHERE event_vendor_id = $1`, [b.line]));
  assert.deepEqual([await read(b.coordinator), await read(b.other)], [[{ state: 'ended_by_hosts' }], []]);
  await assert.rejects(as(b.coordinator, () => rows(`SELECT ended_facts FROM public.booking_end_asks`)), /permission denied/);
});

test('where it does not fit it says so and changes nothing', async () => {
  const unpaid = await typed('contracted', false);
  assert.equal((await leave(unpaid.host, unpaid)).result, 'no_payment');
  const done = await typed('contracted');
  await db.query(`UPDATE public.event_vendors SET status = 'complete' WHERE vendor_id = $1`, [done.line]);
  assert.equal((await leave(done.host, done)).result, 'finished');
  const joined = await typed('contracted');
  const shop = await v(`INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services) VALUES ($1,'Lake House','Manila',ARRAY['reception_venue']::text[]) RETURNING vendor_profile_id AS v`, [joined.theirs]);
  await db.query(`UPDATE public.event_vendors SET marketplace_vendor_id = $2 WHERE vendor_id = $1`, [joined.line, shop]);
  assert.equal((await leave(joined.host, joined)).result, 'has_a_shop');
  for (const b of [unpaid, done, joined]) assert.deepEqual(await marks(b), []);
  // A line without a shop is only ever the hosts' own, closed one: nobody can be asked.
  await assert.rejects(db.query(`INSERT INTO public.booking_end_asks (event_id, event_vendor_id, asked_side, reason) VALUES ($1,$2,'couple','An open one')`, [done.event, done.line]), /booking_end_asks_no_shop_is_the_hosts_own/);
});

test('another one booked meanwhile: that one stands. Of a kind an event has once, taking back says so', async () => {
  const b = await typed('contracted', true, 'planner_coordinator');
  await leave(b.host, b);
  await db.query(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, source) VALUES ($1,'planner_coordinator','Hill Events','contracted','host_manual')`, [b.event]);
  assert.equal((await back(b.host, b)).result, 'another_is_booked');
  assert.deepEqual([await status(b), await marks(b)], ['considering', ['ended_by_hosts']]);
  // An event may have two venues. The one booked last is the place: coming back must not make the older one newer.
  const w = await typed('contracted');
  const touched = () => v(`SELECT updated_at::text AS v FROM public.event_vendors WHERE vendor_id = $1`, [w.line]);
  const at = await touched();
  await leave(w.host, w);
  assert.equal((await back(w.host, w)).result, 'taken_back');
  assert.equal(await touched(), at);
});

test('no Setnayan fee stands on such a booking, before or after', async () => {
  const b = await typed('contracted');
  const fees = () => v<number>(`SELECT count(*)::int AS v FROM public.booking_fee_charges WHERE event_id = $1`, [b.event]);
  const said = await v<Record<string, unknown>>(`SELECT public.booking_fee_open_lock_charge($1) AS v`, [b.line]).catch((e: Error) => e.message);
  assert.equal(await fees(), 0, JSON.stringify(said));
  await leave(b.host, b);
  await back(b.host, b);
  assert.equal(await fees(), 0);
});

test('the migration run a second time leaves the same rules and the same lines', async () => {
  const b = await typed('contracted');
  await leave(b.host, b);
  const schema = async () => ({
    checks: await rows(`SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conrelid = 'public.booking_end_asks'::regclass ORDER BY 1`),
    indexes: await rows(`SELECT indexdef FROM pg_indexes WHERE tablename = 'booking_end_asks' ORDER BY 1`),
    functions: await rows(`SELECT proname, prosrc, proacl::text AS acl, prosecdef, proconfig, obj_description(oid) AS said FROM pg_proc WHERE proname IN ('hosts_leave_supplier','hosts_still_have_supplier','event_vendor_booked_by_payment_catch_up') ORDER BY 1`),
    triggers: await rows(`SELECT tgname, pg_get_triggerdef(oid) AS def FROM pg_trigger WHERE tgrelid IN ('public.booking_end_asks'::regclass, 'public.event_vendor_payments'::regclass) AND NOT tgisinternal ORDER BY 1`),
    columns: await rows(`SELECT attname, attnotnull, attacl::text AS acl FROM pg_attribute WHERE attrelid = 'public.booking_end_asks'::regclass AND attnum > 0 ORDER BY 1`),
    lines: await rows(`SELECT * FROM public.booking_end_asks ORDER BY ask_id`),
  });
  const once = await schema();
  assert.equal(once.functions.length, 3);
  await db.exec(readFileSync(FILE, 'utf8'));
  assert.deepEqual(await schema(), once);
  assert.equal((await back(b.host, b)).result, 'taken_back');
});
