/**
 * 👣 THE FIRST-RUN STEP RECORD, UNDER RLS (test:db · owner 7 Dec 2026, "step recording ships first").
 * Migration 20271380719864 (`first_run_steps`). Every case runs as `authenticated` — the PGlite replay is a
 * superuser, and a policy nobody impersonated past is a policy nobody tested.
 *
 *   1. an account writes its own step; a repeat (ON CONFLICT DO NOTHING) is a no-op and the first time is kept;
 *   2. it cannot write a step for another account, nor name an event it is not on;
 *   3. it reads its own rows and never another's; an admin reads every row;
 *   4. it can neither change nor remove a row; anon can do nothing;
 *   5. the database refuses an unknown step and a detail on the wrong step;
 *   6. the funnel RPC is closed to browser roles and counts only host accounts that signed up.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
let A = '';
let B = '';
let ADMIN = '';
let EVENT_A = '';
let EVENT_B = '';

const DENIED = '42501';
const CHECK = '23514';

let n = 0;
async function newUser(accountType: 'customer' | 'vendor' = 'customer'): Promise<string> {
  n += 1;
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data, email_confirmed_at)
     VALUES ($1, jsonb_build_object('account_type', $2::text), now()) RETURNING id`,
    [`acct${n}@first-run.test`, accountType],
  );
  return u.rows[0]!.id;
}
async function newEvent(name: string, couple: string): Promise<string> {
  const ev = await db.query<{ event_id: string }>(
    `INSERT INTO public.events (display_name, event_type) VALUES ($1, 'birthday') RETURNING event_id`,
    [name],
  );
  const id = ev.rows[0]!.event_id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [id, couple]);
  return id;
}
async function as<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  await db.exec('SET ROLE authenticated');
  await setAuthUid(db, uid);
  try {
    return await fn();
  } finally {
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
}
async function outcome(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn();
    return 'ok';
  } catch (e) {
    return (e as { code?: string }).code ?? String((e as Error).message);
  }
}
/** The writer's own statement (lib/first-run-steps.server.ts: upsert, ignoreDuplicates, return=minimal). */
const insertStep = (user: string, step: string, detail = '', eventId: string | null = null) =>
  db.query(
    `INSERT INTO public.first_run_steps (user_id, step, detail, event_id)
     VALUES ($1, $2, $3, $4) ON CONFLICT (user_id, step, detail) DO NOTHING`,
    [user, step, detail, eventId],
  );
const rowsOf = async (user: string) =>
  (
    await db.query<{ step: string; detail: string; reached_at: string }>(
      `SELECT step, detail, reached_at::text FROM public.first_run_steps WHERE user_id = $1 ORDER BY step, detail`,
      [user],
    )
  ).rows;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  A = await newUser();
  B = await newUser();
  ADMIN = await newUser();
  await db.query(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [ADMIN]);
  EVENT_A = await newEvent('A’s birthday', A);
  EVENT_B = await newEvent('B’s birthday', B);
});

after(async () => {
  await replay?.db?.close?.();
});

test('fixture: RLS is on and the admin is admin', async () => {
  const rls = await db.query<{ on: boolean }>(`SELECT relrowsecurity AS on FROM pg_class WHERE oid = 'public.first_run_steps'::regclass`);
  assert.equal(rls.rows[0]!.on, true);
  const a = await as(ADMIN, () => db.query<{ ok: boolean }>(`SELECT public.is_admin() AS ok`));
  assert.equal(a.rows[0]!.ok, true);
});

test('an account writes its own step, and a repeat keeps the first reach', async () => {
  assert.equal(await as(A, () => outcome(() => insertStep(A, 'signed_up'))), 'ok');
  const first = await rowsOf(A);
  assert.equal(first.length, 1);
  await db.query(`SELECT pg_sleep(0.01)`);
  assert.equal(await as(A, () => outcome(() => insertStep(A, 'signed_up'))), 'ok', 'a repeat is not an error');
  const again = await rowsOf(A);
  assert.deepEqual(again, first, 'still one row, and the first time is the one kept');
  // a step on many screens keeps one row per screen; its own event may be named
  assert.equal(await as(A, () => outcome(() => insertStep(A, 'wizard', 'wedding.w_names'))), 'ok');
  assert.equal(await as(A, () => outcome(() => insertStep(A, 'wizard', 'wedding.date'))), 'ok');
  assert.equal(await as(A, () => outcome(() => insertStep(A, 'event_home_seen', '', EVENT_A))), 'ok');
  assert.equal((await rowsOf(A)).length, 4);
});

test('it cannot write a step for another account, nor name an event it is not on', async () => {
  assert.equal(await as(A, () => outcome(() => insertStep(B, 'signed_up'))), DENIED);
  assert.equal(await as(A, () => outcome(() => insertStep(A, 'event_created', '', EVENT_B))), DENIED);
  assert.equal((await rowsOf(B)).length, 0, 'nothing reached B');
});

test('it reads its own rows and never another’s; an admin reads every row', async () => {
  await insertStep(B, 'signed_up'); // the service role's write (superuser here)
  const ownRead = await as(A, () => db.query<{ user_id: string }>(`SELECT user_id FROM public.first_run_steps`));
  assert.ok(ownRead.rows.length > 0, 'its own rows');
  assert.ok(ownRead.rows.every((r) => r.user_id === A), 'never B’s');
  const adminRead = await as(ADMIN, () => db.query<{ user_id: string }>(`SELECT user_id FROM public.first_run_steps`));
  const users = new Set(adminRead.rows.map((r) => r.user_id));
  assert.ok(users.has(A) && users.has(B), 'the admin reads both accounts');
});

test('it can neither change nor remove a row, and anon can do nothing', async () => {
  assert.equal(await as(A, () => outcome(() => db.query(`UPDATE public.first_run_steps SET reached_at = now() WHERE user_id = $1`, [A]))), DENIED);
  assert.equal(await as(A, () => outcome(() => db.query(`DELETE FROM public.first_run_steps WHERE user_id = $1`, [A]))), DENIED);
  await db.exec('SET ROLE anon');
  try {
    assert.equal(await outcome(() => insertStep(A, 'you_card_seen')), DENIED);
    assert.equal(await outcome(() => db.query(`SELECT * FROM public.first_run_steps`)), DENIED);
  } finally {
    await db.exec('RESET ROLE');
  }
});

test('the database refuses an unknown step and a detail on the wrong step', async () => {
  assert.equal(await as(A, () => outcome(() => insertStep(A, 'made_up'))), CHECK);
  assert.equal(await as(A, () => outcome(() => insertStep(A, 'signed_up', 'x'))), CHECK, 'no detail on a plain step');
  assert.equal(await as(A, () => outcome(() => insertStep(A, 'wizard', ''))), CHECK, 'a screen step names its screen');
  assert.equal(await as(A, () => outcome(() => insertStep(A, 'wizard', 'Bad Screen!'))), CHECK, 'one detail shape');
});

test('the funnel RPC is closed to browser roles and counts host accounts that signed up', async () => {
  assert.equal(await as(A, () => outcome(() => db.query(`SELECT * FROM public.admin_first_run_funnel(30)`))), DENIED);
  // C reached a screen but never signed up (an anonymous draft that left): not in the cohort.
  const C = await newUser();
  await insertStep(C, 'wizard', 'wedding.w_names');
  // V is a supplier: not a host, not in the cohort.
  const V = await newUser('vendor');
  await insertStep(V, 'signed_up');
  const r = await db.query<{ step: string; detail: string; accounts: string }>(
    `SELECT step, detail, accounts::text FROM public.admin_first_run_funnel(30) ORDER BY step, detail`,
  );
  const count = (step: string, detail = '') => Number(r.rows.find((x) => x.step === step && x.detail === detail)?.accounts ?? 0);
  assert.equal(count('signed_up'), 2, 'A and B');
  assert.equal(count('wizard', 'wedding.w_names'), 1, 'A only — C never signed up');
  assert.equal(count('event_home_seen'), 1);
});
