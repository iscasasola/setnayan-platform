/**
 * A TEST RUN CARRIES NO BOOKING FEE — against the replayed migrations (20271370485360).
 * Owner 30 Nov 2026, verbatim: *"yes waive all fees on test run"*; controller: option A, an admin-only flag.
 *
 *   1 · ONE RULE, TWO HALVES: `booking_fee_is_test_run` and `isTestRunBooking` answer the same for every case in
 *       lib/booking-fee-test-run-cases.ts (all-test → waived; one real couple → billed; a real shop → billed; …).
 *   2 · THE MINT: `booking_fee_open_lock_charge` on a test run makes the ₱0 `waived_import` charge — no bill, nothing
 *       owed, so the couple-side rule reads it settled — and the pure twin `decideLockFee` says 'test_run'. The same
 *       booking with one real account is billed (pending). The amendment re-derive never tops a test run up.
 *   3 · EVERY MINT PATH ASKS THE RULE: every function in the database that inserts a `booking_fee_charges` row calls
 *       `booking_fee_is_test_run`. A new mint path that skips it turns this RED.
 *   4 · ADMIN-ONLY FLAG: a signed-in person cannot set `is_test_account` on themselves (UPDATE or INSERT); the
 *       service role can.
 *   5 · THE FLAG BLOCK: sets exactly the five test emails, and rolls back when the match is not 5 (or 0).
 *   6 · THE BACKFILL: an unpaid fee on a test run becomes the ₱0 waived charge, its bill is cancelled and its pending
 *       payment rejected; a real booking's unpaid fee is untouched.
 *
 * SABOTAGE (30 Nov, one run, all three at once): in the migration, `v_test_run := public.booking_fee_is_test_run(…)`
 * → `v_test_run := FALSE;` in the lock RPC turned test 2 RED (and test 3: "booking_fee_open_lock_charge" skips the
 * rule); deleting `NEW.is_test_account := OLD.is_test_account;` from the guard turned test 4 RED; deleting
 * `OR v_test_run` from booking_fee_open_charge is caught by test 3's run of that function. Restored → 6/6 GREEN.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';
import { BOOKING_FEE_SCHEDULE_VERSION } from '../../lib/booking-fee-gate';
import { decideLockFee } from '../../lib/booking-fee-lock';
import { BOOKING_FEE } from '../../lib/booking-fee';
import { isTestRunBooking, type FeeRuleAccount } from '../../lib/booking-fee-test-run';
import { TEST_RUN_CASES } from '../../lib/booking-fee-test-run-cases';
import { FEE_SETTLED_STATUSES } from '../../lib/event-access-stage';

const FILE = '20271370485360_test_runs_carry_no_booking_fee.sql';
const here = dirname(fileURLToPath(import.meta.url));
const SQL = readFileSync(join(here, '..', '..', '..', '..', 'supabase', 'migrations', FILE), 'utf8');

function block(tag: string): string {
  const open = `DO $${tag}$`;
  const i = SQL.indexOf(open);
  const j = SQL.indexOf(`$${tag}$;`, i + open.length);
  assert.ok(i >= 0 && j > i, `the migration has no DO $${tag}$ block`);
  return SQL.slice(i, j + `$${tag}$;`.length);
}

let replay: ReplayResult;
let db: PGlite;
before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});

let seq = 0;
const uniq = () => `testrun-${++seq}-${Date.now()}`;

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  return (await db.query<T>(sql, params)).rows[0] as T;
}

async function account(a: FeeRuleAccount, email = `${uniq()}@t.local`): Promise<string> {
  const u = await one<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
    [email],
  );
  await db.query(`UPDATE public.users SET is_test_account = $2, is_internal = $3 WHERE user_id = $1`, [
    u.id,
    a?.isTestAccount === true,
    a?.isInternal === true,
  ]);
  return u.id;
}

async function shopOwnedBy(owner: string): Promise<string> {
  const v = await one<{ vendor_profile_id: string }>(
    `INSERT INTO public.vendor_profiles
       (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1,'Test Run Studio','Manila',ARRAY['photography']::text[],'verified',TIMESTAMPTZ '2020-01-01','verified')
     RETURNING vendor_profile_id`,
    [owner],
  );
  return v.vendor_profile_id;
}

async function eventFor(couples: string[]): Promise<string> {
  const e = await one<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type, event_date, for_whom)
     VALUES ('A test run','birthday','2031-05-14','someone') RETURNING event_id`,
  );
  for (const c of couples) {
    await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [
      e.event_id,
      c,
    ]);
  }
  return e.event_id;
}

/** A booking Setnayan brought (a chat from Explore) on an event made for someone else: every free path is closed. */
async function sourcedBooking(eventId: string, shop: string): Promise<string> {
  await db.query(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_source) VALUES ($1, $2, 'explore')`, [
    eventId,
    shop,
  ]);
  const ev = await one<{ vendor_id: string }>(
    `INSERT INTO public.event_vendors
       (event_id, category, vendor_name, status, marketplace_vendor_id, total_cost_php,
        lock_request_state, lock_requested_at, lock_agreed_at)
     VALUES ($1,'photographer','Test Run Studio','contracted'::vendor_status,$2,100000,'agreed',NOW(),NOW())
     RETURNING vendor_id`,
    [eventId, shop],
  );
  return ev.vendor_id;
}

async function caseBooking(input: { couples: FeeRuleAccount[]; shopOwner: FeeRuleAccount }) {
  const couples: string[] = [];
  for (const c of input.couples) couples.push(await account(c));
  const shop = await shopOwnedBy(await account(input.shopOwner));
  const eventId = await eventFor(couples);
  return { eventId, shop };
}

type Open = { charge_id?: string; status?: string; amount_charged_centavos?: number; computed_fee_centavos?: number; test_run?: boolean };
async function lock(evId: string): Promise<Open> {
  return (
    await one<{ r: Open }>(`SELECT public.booking_fee_open_lock_charge($1, $2) AS r`, [evId, BOOKING_FEE_SCHEDULE_VERSION])
  ).r;
}

/* ── 1 · ONE RULE, TWO HALVES ───────────────────────────────────────────────────────────────────────────────────── */

test('1 · booking_fee_is_test_run and isTestRunBooking agree on every case', async () => {
  for (const c of TEST_RUN_CASES) {
    const { eventId, shop } = await caseBooking(c.input);
    const sql = (await one<{ v: boolean }>(`SELECT public.booking_fee_is_test_run($1, $2) AS v`, [eventId, shop])).v;
    assert.equal(sql, isTestRunBooking(c.input), `${c.name}: SQL ${sql}, TS ${isTestRunBooking(c.input)}`);
    assert.equal(sql, c.testRun, `${c.name}: answered ${sql}`);
  }
  const none = await one<{ v: boolean }>(
    `SELECT public.booking_fee_is_test_run('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000000') AS v`,
  );
  assert.equal(none.v, false, 'an event and a shop that do not exist read as a test run');
});

/* ── 2 · THE MINT ───────────────────────────────────────────────────────────────────────────────────────────────── */

test('2 · a test run gets the ₱0 waived charge at the yes; one real account is billed', async () => {
  const tester: FeeRuleAccount = { isTestAccount: true, isInternal: false };
  const real: FeeRuleAccount = { isTestAccount: false, isInternal: false };

  const t = await caseBooking({ couples: [tester], shopOwner: tester });
  const tEv = await sourcedBooking(t.eventId, t.shop);
  const r = await lock(tEv);
  assert.equal(r.status, 'waived_import', `a test run was ${r.status}`);
  assert.equal(r.amount_charged_centavos, 0);
  assert.equal(r.computed_fee_centavos, 0);
  assert.equal(r.test_run, true);
  assert.ok(FEE_SETTLED_STATUSES.has(r.status!), 'the couple-side rule must read the test-run charge as settled');
  const bills = await one<{ n: number }>(`SELECT count(*)::int n FROM public.orders WHERE service_key = $1`, [
    `vendor_booking_fee__${r.charge_id}`,
  ]);
  assert.equal(bills.n, 0, 'a test run was sent a bill');
  const again = await lock(tEv);
  assert.equal(again.charge_id, r.charge_id, 'a second door made a second charge');
  const twin = decideLockFee({
    flagEnabled: true, onPlatform: true, attribution: 'sourced', forYou: false, testRun: true, shopVerified: true,
    frozenFree: false, launchOffer: false, promoWindow: false, agreedTotalPhp: 100_000, schedule: BOOKING_FEE,
    nextPlatformNumber: 1, freeEveryNth: 100_000, ticketWaiting: false,
  });
  assert.equal(twin.reason, 'test_run');
  assert.equal(twin.createOrder, false);

  const rd = await one<{ r: { action: string } }>(`SELECT public.booking_fee_rederive_lock_fee($1) AS r`, [tEv]);
  assert.equal(rd.r.action, 'test_run_noop', `an amendment on a test run answered ${rd.r.action}`);

  for (const input of [
    { couples: [real], shopOwner: tester },
    { couples: [tester], shopOwner: real },
    { couples: [tester, real], shopOwner: tester },
  ]) {
    const b = await caseBooking(input);
    const res = await lock(await sourcedBooking(b.eventId, b.shop));
    assert.equal(res.status, 'pending', `${JSON.stringify(input)} was ${res.status}, not billed`);
    assert.ok((res.amount_charged_centavos ?? 0) > 0);
  }
});

/* ── 3 · EVERY MINT PATH ASKS THE RULE ──────────────────────────────────────────────────────────────────────────── */

test('3 · every function that makes a booking_fee_charges row calls booking_fee_is_test_run', async () => {
  const { rows } = await db.query<{ proname: string; asks: boolean }>(
    `SELECT p.proname, p.prosrc ILIKE '%booking_fee_is_test_run(%' AS asks
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.prosrc ~* 'insert\\s+into\\s+(public\\.)?booking_fee_charges\\M'`,
  );
  const names = rows.map((r) => r.proname).sort();
  for (const must of ['booking_fee_open_lock_charge', 'booking_fee_open_charge', 'booking_fee_rederive_lock_fee']) {
    assert.ok(names.includes(must), `${must} no longer makes charges — re-read this guard (found: ${names.join(', ')})`);
  }
  const skips = rows.filter((r) => !r.asks).map((r) => r.proname);
  assert.deepEqual(skips, [], `these functions make a booking fee without asking the test-run rule: ${skips.join(', ')}`);

  // The dormant proposal-send fee: the arm itself, not only the call.
  const tester: FeeRuleAccount = { isTestAccount: true, isInternal: false };
  const b = await caseBooking({ couples: [tester], shopOwner: tester });
  const p = await one<{ proposal_id: string }>(
    `INSERT INTO public.vendor_proposals (vendor_profile_id, event_id, title, total_centavos)
     VALUES ($1, $2, 'Test run quote', 10000000) RETURNING proposal_id`,
    [b.shop, b.eventId],
  );
  const oc = await one<{ r: { status: string; amount_charged_centavos: number } }>(
    `SELECT public.booking_fee_open_charge($1, 'sourced', NULL, $2) AS r`,
    [p.proposal_id, BOOKING_FEE_SCHEDULE_VERSION],
  );
  assert.equal(oc.r.status, 'waived_import', `the proposal-send fee billed a test run: ${oc.r.status}`);
  assert.equal(oc.r.amount_charged_centavos, 0);
});

/* ── 4 · ADMIN-ONLY FLAG ────────────────────────────────────────────────────────────────────────────────────────── */

test('4 · a signed-in person cannot make themselves a test account', async () => {
  const me = await account({ isTestAccount: false, isInternal: false });
  try {
    await setAuthUid(db, me);
    await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
    await db.exec(`SET ROLE authenticated`);
    await db.query(`UPDATE public.users SET is_test_account = TRUE WHERE user_id = $1`, [me]);
  } finally {
    await db.exec(`RESET ROLE`);
    await setAuthUid(db, null);
    await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`);
  }
  const after = await one<{ v: boolean }>(`SELECT is_test_account v FROM public.users WHERE user_id = $1`, [me]);
  assert.equal(after.v, false, 'a person set is_test_account on their own row');

  // The INSERT half of the guard (a deleted-then-reinserted row may not arrive flagged).
  const fn = await one<{ src: string }>(`SELECT prosrc src FROM pg_proc WHERE proname = 'guard_users_privilege_columns'`);
  assert.match(fn.src, /NEW\.is_test_account\s*:=\s*FALSE/, 'the guard no longer clears the flag on a self-insert');
  assert.match(fn.src, /NEW\.is_test_account\s*:=\s*OLD\.is_test_account/, 'the guard no longer pins the flag on update');
  assert.match(fn.src, /NEW\.is_internal\s*:=\s*OLD\.is_internal/, 'the guard lost is_internal');

  // A privileged caller (this connection: a migration / the service role) can set it.
  await db.query(`UPDATE public.users SET is_test_account = TRUE WHERE user_id = $1`, [me]);
  const set = await one<{ v: boolean }>(`SELECT is_test_account v FROM public.users WHERE user_id = $1`, [me]);
  assert.equal(set.v, true, 'a privileged caller could not set the flag');
});

/* ── 5 · THE FLAG BLOCK ─────────────────────────────────────────────────────────────────────────────────────────── */

test('5 · the flag block sets exactly the five test emails, and refuses any other count', async () => {
  const FLAG = block('flag');
  await db.query(`UPDATE public.users SET is_test_account = FALSE`);
  const ids: string[] = [];
  for (const n of [1, 2, 3]) ids.push(await account({ isTestAccount: false, isInternal: false }, `testnayan${n}@test.com`));
  await assert.rejects(db.exec(FLAG), /3 users match/, 'three of five matched and the block ran');
  for (const n of [4, 5]) ids.push(await account({ isTestAccount: false, isInternal: false }, `testnayan${n}@test.com`));
  const bystander = await account({ isTestAccount: false, isInternal: false }, 'someone@test.com');
  await db.exec(FLAG);
  const flagged = await db.query<{ user_id: string }>(`SELECT user_id FROM public.users WHERE is_test_account`);
  assert.deepEqual(flagged.rows.map((r) => r.user_id).sort(), [...ids].sort(), 'not exactly the five were flagged');
  const by = await one<{ v: boolean }>(`SELECT is_test_account v FROM public.users WHERE user_id = $1`, [bystander]);
  assert.equal(by.v, false, 'another @test.com address was flagged — an email domain must never decide money');
  await db.exec(FLAG); // idempotent
});

/* ── 6 · THE BACKFILL ───────────────────────────────────────────────────────────────────────────────────────────── */

async function pendingWithBill(eventVendorId: string): Promise<{ chargeId: string; orderId: string }> {
  // As the fee was made before this migration: a pending charge, its open bill and its pending payment.
  const c = await one<{ charge_id: string; event_id: string; vendor_profile_id: string }>(
    `UPDATE public.booking_fee_charges SET status = 'pending', amount_charged_centavos = 50000, computed_fee_centavos = 50000,
            expires_at = NOW() + INTERVAL '7 days'
      WHERE event_vendor_id = $1 RETURNING charge_id, event_id, vendor_profile_id`,
    [eventVendorId],
  );
  await db.query(`SELECT public.booking_fee_upsert_vendor_order($1)`, [c.charge_id]);
  const o = await one<{ order_id: string }>(`SELECT order_id FROM public.orders WHERE service_key = $1`, [
    `vendor_booking_fee__${c.charge_id}`,
  ]);
  assert.ok(o?.order_id, 'the arrangement made no bill');
  return { chargeId: c.charge_id, orderId: o.order_id };
}

test('6 · the backfill waives an unpaid test-run fee, closes its bill, and leaves a real booking billed', async () => {
  const tester: FeeRuleAccount = { isTestAccount: true, isInternal: false };
  const real: FeeRuleAccount = { isTestAccount: false, isInternal: false };

  const t = await caseBooking({ couples: [tester], shopOwner: tester });
  const tEv = await sourcedBooking(t.eventId, t.shop);
  await lock(tEv);
  const tFee = await pendingWithBill(tEv);

  const rl = await caseBooking({ couples: [real], shopOwner: tester });
  const rEv = await sourcedBooking(rl.eventId, rl.shop);
  const rCharge = await lock(rEv);
  assert.equal(rCharge.status, 'pending');
  const before = await one<{ f: string }>(
    `SELECT row_to_json(c)::text f FROM public.booking_fee_charges c WHERE c.charge_id = $1`,
    [rCharge.charge_id],
  );

  await db.exec(block('waive'));

  const c = await one<{ status: string; amount_charged_centavos: number; computed_fee_centavos: number; expires_at: string | null }>(
    `SELECT status, amount_charged_centavos::int, computed_fee_centavos::int, expires_at FROM public.booking_fee_charges WHERE charge_id = $1`,
    [tFee.chargeId],
  );
  assert.deepEqual(
    [c.status, c.amount_charged_centavos, c.computed_fee_centavos, c.expires_at],
    ['waived_import', 0, 0, null],
    'the test-run fee was not waived to ₱0',
  );
  const o = await one<{ status: string }>(`SELECT status::text FROM public.orders WHERE order_id = $1`, [tFee.orderId]);
  assert.equal(o.status, 'cancelled', 'the test-run bill is still open');
  const pay = await one<{ n: number }>(
    `SELECT count(*)::int n FROM public.payments WHERE order_id = $1 AND status::text = 'pending'`,
    [tFee.orderId],
  );
  assert.equal(pay.n, 0, 'the test-run payment is still pending');

  const after = await one<{ f: string }>(
    `SELECT row_to_json(c)::text f FROM public.booking_fee_charges c WHERE c.charge_id = $1`,
    [rCharge.charge_id],
  );
  assert.equal(after.f, before.f, "the backfill touched a real couple's booking fee");

  await db.exec(block('waive')); // idempotent: nothing pending is left to waive
});
