/**
 * CHANGING A SUPPLIER'S PAYMENT OPTIONS NEEDS TWO-STEP SIGN-IN
 * (M1, 20271382929087_mfa_strong_session_guards_supplier_money.sql; plan #8879 § 7,
 * owner Q1 "money settings only", owner 9 Dec "B").
 *
 * `vendor_payment_methods` is where couples send money. The four payment-options
 * actions write it through the supplier's own session, and that token also reaches
 * PostgREST directly, so the database holds the rule itself:
 *
 *   · insert, update, delete at `aal1` (code not entered, or never set up) → refused;
 *   · a token with no `aal` claim at all → refused (fails closed);
 *   · `aal2` → allowed; `aal1` signed in with Face ID / a passkey → allowed (Q4);
 *   · SELECT at `aal1` → unchanged (couples' pay screens and proposals read these rows);
 *   · service role → unaffected (the auto-approve flip and the admin desk).
 *
 * An INSERT is refused with an RLS error. An UPDATE or DELETE whose USING clause
 * fails matches no row and raises nothing, so those cases assert the ROW, not the
 * absence of an error.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

const TABLE = 'public.vendor_payment_methods';
const M1_POLICIES = [
  'vendor_payment_methods_delete_needs_two_step',
  'vendor_payment_methods_insert_needs_two_step',
  'vendor_payment_methods_update_needs_two_step',
] as const;

/** What the access token says. `null` = a token with no `aal` claim at all. */
type Token = { aal: 'aal1' | 'aal2' | null; amr?: unknown };
const OWES_CODE: Token = { aal: 'aal1', amr: [{ method: 'password', timestamp: 1 }] };
const NO_CLAIM: Token = { aal: null };
const CODE_ENTERED: Token = { aal: 'aal2', amr: [{ method: 'password', timestamp: 1 }, { method: 'totp', timestamp: 2 }] };
const FACE_ID: Token = { aal: 'aal1', amr: [{ method: 'passkey', timestamp: 1 }] };

const F = { uid: '', vid: '' };
let seq = 0;

async function reset(): Promise<void> {
  await db.exec('RESET ROLE').catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`).catch(() => {});
  await db.query(`SELECT set_config('request.jwt.claims', '', false)`).catch(() => {});
}

/** Run `sql` as the shop owner holding `token`; returns the error message, or null. */
async function asOwner(token: Token, sql: string, params: unknown[] = []): Promise<string | null> {
  const claims: Record<string, unknown> = { sub: F.uid, role: 'authenticated' };
  if (token.aal) claims.aal = token.aal;
  if (token.amr) claims.amr = token.amr;
  await setAuthUid(db, F.uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.query(`SELECT set_config('request.jwt.claims', $1, false)`, [JSON.stringify(claims)]);
  await db.exec('SET ROLE authenticated');
  try {
    await db.query(sql, params);
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  } finally {
    await reset();
  }
}

/** Seed a row as the table owner (RLS does not apply). */
async function seed(label: string, extra: { is_shown?: boolean } = {}): Promise<string> {
  await reset();
  const r = await db.query<{ id: string }>(
    `INSERT INTO ${TABLE} (vendor_profile_id, method_type, label, account_number, is_shown)
     VALUES ($1, 'bank', $2, $3, $4) RETURNING payment_method_id AS id`,
    [F.vid, label, `00${++seq}`, extra.is_shown ?? true],
  );
  return r.rows[0]!.id;
}

async function row(label: string): Promise<{ is_shown: boolean } | null> {
  await reset();
  const r = await db.query<{ is_shown: boolean }>(`SELECT is_shown FROM ${TABLE} WHERE label = $1`, [label]);
  return r.rows[0] ?? null;
}

const insertSql = (label: string) =>
  [`INSERT INTO ${TABLE} (vendor_profile_id, method_type, label, account_number) VALUES ($1, 'bank', $2, '999')`, [F.vid, label]] as const;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  const u = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data)
     VALUES ('two-step-money@test.test', jsonb_build_object('account_type','vendor')) RETURNING id`,
  );
  F.uid = u.rows[0]!.id;
  const vp = await db.query<{ vendor_profile_id: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name)
     VALUES ($1, 'Two-Step Money Studio')
     ON CONFLICT (user_id) DO UPDATE SET business_name = EXCLUDED.business_name
     RETURNING vendor_profile_id`,
    [F.uid],
  );
  F.vid = vp.rows[0]!.vendor_profile_id;
});

after(async () => {
  await reset();
  await db?.close?.();
});

/* ── 0 · SHAPE ────────────────────────────────────────────────────────────── */

test('META: exactly three RESTRICTIVE policies, one per write command, none on SELECT', async () => {
  const r = await db.query<{ polname: string; cmd: string; roles: string[] }>(
    `SELECT polname, polcmd::text AS cmd,
            ARRAY(SELECT rolname FROM pg_roles WHERE oid = ANY (polroles) ORDER BY 1)::text[] AS roles
       FROM pg_policy WHERE polrelid = $1::regclass AND NOT polpermissive ORDER BY polname`,
    [TABLE],
  );
  assert.deepEqual(
    r.rows.map((p) => [p.polname, p.cmd, p.roles]),
    [
      ['vendor_payment_methods_delete_needs_two_step', 'd', ['authenticated']],
      ['vendor_payment_methods_insert_needs_two_step', 'a', ['authenticated']],
      ['vendor_payment_methods_update_needs_two_step', 'w', ['authenticated']],
    ],
    'the restrictive policies on vendor_payment_methods are not M1 as written (plan § 7)',
  );
});

test('META: the permissive owner and team-admin policies are untouched', async () => {
  const r = await db.query<{ polname: string; cmd: string }>(
    `SELECT polname, polcmd::text AS cmd FROM pg_policy
      WHERE polrelid = $1::regclass AND polpermissive ORDER BY polname`,
    [TABLE],
  );
  assert.deepEqual(r.rows.map((p) => [p.polname, p.cmd]), [
    ['vendor_payment_methods_owner', '*'],
    ['vendor_payment_methods_team_admin', '*'],
  ]);
});

test('META: M1 touches nothing else: no other table carries a *_needs_two_step policy, and no helper exists', async () => {
  const p = await db.query<{ tbl: string; polname: string }>(
    `SELECT polrelid::regclass::text AS tbl, polname FROM pg_policy
      WHERE polname LIKE '%needs_two_step' AND polrelid <> $1::regclass`,
    [TABLE],
  );
  assert.deepEqual(p.rows, [], 'a two-step policy landed on another table; owner B is payment settings only');
  const f = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname IN ('two_step_satisfied', 'session_is_strong')`,
  );
  assert.equal(f.rows[0]!.n, 0, 'a two-step RLS helper exists; the canon is 8 patterns + 4 helpers (controller 8 Dec)');
});

/* ── 1 · INSERT ───────────────────────────────────────────────────────────── */

test('INSERT at aal1 (code owed, or never set up) is refused', async () => {
  const [sql, params] = insertSql('Ins aal1');
  const msg = await asOwner(OWES_CODE, sql, [...params]);
  assert.ok(msg, 'an aal1 session added a payment option');
  assert.match(msg, /row-level security/i, `expected an RLS refusal, got: ${msg}`);
  assert.equal(await row('Ins aal1'), null, 'the row landed anyway');
});

test('INSERT with no aal claim in the token is refused (fails closed)', async () => {
  const [sql, params] = insertSql('Ins none');
  const msg = await asOwner(NO_CLAIM, sql, [...params]);
  assert.match(msg ?? '', /row-level security/i, `a token with no aal claim added a payment option: ${msg}`);
  assert.equal(await row('Ins none'), null);
});

test('INSERT at aal2 lands', async () => {
  const [sql, params] = insertSql('Ins aal2');
  assert.equal(await asOwner(CODE_ENTERED, sql, [...params]), null);
  assert.ok(await row('Ins aal2'), 'an aal2 insert did not land');
});

test('INSERT after a Face ID (passkey) sign-in lands (Q4)', async () => {
  const [sql, params] = insertSql('Ins passkey');
  assert.equal(await asOwner(FACE_ID, sql, [...params]), null);
  assert.ok(await row('Ins passkey'), 'a passkey sign-in could not add a payment option; Face ID must count (Q4)');
});

/* ── 2 · UPDATE ───────────────────────────────────────────────────────────── */

test('UPDATE at aal1 changes nothing', async () => {
  await seed('Upd aal1');
  assert.equal(await asOwner(OWES_CODE, `UPDATE ${TABLE} SET is_shown = false WHERE label = 'Upd aal1'`), null);
  assert.deepEqual(await row('Upd aal1'), { is_shown: true }, 'an aal1 session changed a payment option');
});

test('UPDATE with no aal claim changes nothing', async () => {
  await seed('Upd none');
  await asOwner(NO_CLAIM, `UPDATE ${TABLE} SET is_shown = false WHERE label = 'Upd none'`);
  assert.deepEqual(await row('Upd none'), { is_shown: true });
});

test('UPDATE at aal2 and after a passkey sign-in lands', async () => {
  await seed('Upd aal2');
  await seed('Upd passkey');
  assert.equal(await asOwner(CODE_ENTERED, `UPDATE ${TABLE} SET is_shown = false WHERE label = 'Upd aal2'`), null);
  assert.equal(await asOwner(FACE_ID, `UPDATE ${TABLE} SET is_shown = false WHERE label = 'Upd passkey'`), null);
  assert.deepEqual(await row('Upd aal2'), { is_shown: false }, 'an aal2 update did not land');
  assert.deepEqual(await row('Upd passkey'), { is_shown: false }, 'a passkey update did not land');
});

/* ── 3 · DELETE ───────────────────────────────────────────────────────────── */

test('DELETE at aal1 or with no aal claim removes nothing', async () => {
  await seed('Del aal1');
  await seed('Del none');
  await asOwner(OWES_CODE, `DELETE FROM ${TABLE} WHERE label = 'Del aal1'`);
  await asOwner(NO_CLAIM, `DELETE FROM ${TABLE} WHERE label = 'Del none'`);
  assert.ok(await row('Del aal1'), 'an aal1 session removed a payment option');
  assert.ok(await row('Del none'), 'a token with no aal claim removed a payment option');
});

test('DELETE at aal2 and after a passkey sign-in lands', async () => {
  await seed('Del aal2');
  await seed('Del passkey');
  await asOwner(CODE_ENTERED, `DELETE FROM ${TABLE} WHERE label = 'Del aal2'`);
  await asOwner(FACE_ID, `DELETE FROM ${TABLE} WHERE label = 'Del passkey'`);
  assert.equal(await row('Del aal2'), null, 'an aal2 delete did not land');
  assert.equal(await row('Del passkey'), null, 'a passkey delete did not land');
});

/* ── 4 · WHAT MUST NOT CHANGE ─────────────────────────────────────────────── */

test('SELECT at aal1 is unchanged: the owner still reads their payment options', async () => {
  await seed('Read aal1');
  await setAuthUid(db, F.uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.query(`SELECT set_config('request.jwt.claims', $1, false)`, [
    JSON.stringify({ sub: F.uid, role: 'authenticated', aal: 'aal1' }),
  ]);
  await db.exec('SET ROLE authenticated');
  let n = -1;
  try {
    n = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${TABLE} WHERE label = 'Read aal1'`)).rows[0]!.n;
  } finally {
    await reset();
  }
  assert.equal(n, 1, 'an aal1 session can no longer read its own payment options');
});

test('service role is unaffected: the auto-approve flip and the admin desk still land', async () => {
  await seed('Svc');
  await db.exec('SET ROLE service_role');
  try {
    await db.query(`UPDATE ${TABLE} SET moderation_status = 'approved', is_shown = false WHERE label = 'Svc'`);
  } finally {
    await reset();
  }
  const r = await db.query<{ s: string }>(`SELECT moderation_status AS s FROM ${TABLE} WHERE label = 'Svc'`);
  assert.equal(r.rows[0]?.s, 'approved', 'service role can no longer write payment options');
});

/* ── 5 · NEUTRALISATION ───────────────────────────────────────────────────── */

test('NEUTRALISATION: without the three policies, an aal1 session writes again', async () => {
  await reset();
  await db.exec('BEGIN');
  try {
    for (const p of M1_POLICIES) await db.exec(`DROP POLICY ${p} ON ${TABLE}`);
    const [sql, params] = insertSql('Neutral');
    assert.equal(
      await asOwner(OWES_CODE, sql, [...params]),
      null,
      'with M1 dropped the aal1 insert is still refused, so these tests are not measuring M1',
    );
  } finally {
    await db.exec('ROLLBACK').catch(() => {});
    await reset();
  }
});
