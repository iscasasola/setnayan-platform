/**
 * TWO-STEP SIGN-IN IS HELD BY THE DATABASE TOO
 * (migration 20271381995053_two_step_sign_in_held_by_the_database.sql, PR 1b of
 * the two-step plan #8879; the middleware half is #8896).
 *
 * A session that still owes its code is `aal1` on an account with a verified
 * authenticator. The middleware holds it on every page, but its access token
 * reaches PostgREST and Storage directly. This proves, on the full replayed
 * schema, that the database refuses that token too:
 *
 *   · aal1 + a verified authenticator → nothing: no row read, no row written
 *     (public.users and storage.objects);
 *   · no authenticator (or only an unverified one) → exactly as before;
 *   · aal2, or a passkey sign-in → allowed;
 *   · anon is untouched.
 *
 * And it is a RATCHET: EVERY table in `public` with RLS on must carry the
 * restrictive `two_step_required` policy, so a table added after the migration
 * cannot reopen the door. No privilege filter: a table reached only through
 * COLUMN grants (events, vendor_payment_cards…) holds no table privilege at all,
 * and review 1 of #8900 found eleven such tables a privilege filter skipped. If this fails for your new
 * table, add to your migration:
 *
 *   DROP POLICY IF EXISTS two_step_required ON public.<table>;
 *   CREATE POLICY two_step_required ON public.<table> AS RESTRICTIVE FOR ALL TO authenticated
 *     USING ((SELECT public.two_step_satisfied())) WITH CHECK ((SELECT public.two_step_satisfied()));
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

type Token = { aal: 'aal1' | 'aal2'; amr?: unknown };

async function reset(): Promise<void> {
  await db.exec('RESET ROLE').catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await db.query(`SELECT set_config('request.jwt.claim.role', '', false)`).catch(() => {});
  await db.query(`SELECT set_config('request.jwt.claims', '', false)`).catch(() => {});
}

/** Run as a signed-in person whose verified token says `token`. */
async function asUser<T>(uid: string, token: Token, fn: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.query(`SELECT set_config('request.jwt.claims', $1, false)`, [
    JSON.stringify({ sub: uid, role: 'authenticated', aal: token.aal, amr: token.amr ?? [{ method: 'password' }] }),
  ]);
  await db.exec('SET ROLE authenticated');
  try {
    return await fn();
  } finally {
    await reset();
  }
}

async function asAnon<T>(fn: () => Promise<T>): Promise<T> {
  await db.query(`SELECT set_config('request.jwt.claim.role', 'anon', false)`);
  await db.exec('SET ROLE anon');
  try {
    return await fn();
  } finally {
    await reset();
  }
}

let seq = 0;
async function mkUser(label: string): Promise<string> {
  const uid = (
    await db.query<{ id: string }>(
      `INSERT INTO auth.users (email, raw_user_meta_data)
       VALUES ($1, jsonb_build_object('account_type', 'customer')) RETURNING id`,
      [`${label}-${++seq}@two-step.test`],
    )
  ).rows[0]!.id;
  // The sign-up trigger writes the public row; make sure it exists either way.
  await db.query(`INSERT INTO public.users (user_id, email) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [
    uid,
    `${label}-${seq}@two-step.test`,
  ]);
  return uid;
}

async function addFactor(uid: string, status: 'verified' | 'unverified', type = 'totp'): Promise<void> {
  await db.query(`INSERT INTO auth.mfa_factors (user_id, factor_type, status) VALUES ($1, $2, $3)`, [uid, type, status]);
}

/** What this person can do with their own account row: read it, and write it. */
async function ownRow(uid: string): Promise<{ read: number; wrote: number }> {
  const read = (await db.query(`SELECT user_id FROM public.users WHERE user_id = $1`, [uid])).rows.length;
  const wrote =
    (
      await db.query(
        `UPDATE public.users SET creator_accepts_offers = creator_accepts_offers WHERE user_id = $1`,
        [uid],
      )
    ).affectedRows ?? 0;
  return { read, wrote };
}

const OBJECT = 'two-step-probe/photo.jpg';
async function seesObject(): Promise<number> {
  return (await db.query(`SELECT id FROM storage.objects WHERE bucket_id = 'moodboard-library' AND name = $1`, [OBJECT]))
    .rows.length;
}

let plain: string; // no authenticator
let held: string; // a verified authenticator
let halfway: string; // an authenticator set up but never verified
let webauthnOnly: string; // only a verified passkey-style factor (not a code)

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  plain = await mkUser('plain');
  held = await mkUser('held');
  halfway = await mkUser('halfway');
  webauthnOnly = await mkUser('webauthn');
  await addFactor(held, 'verified');
  await addFactor(halfway, 'unverified');
  await addFactor(webauthnOnly, 'verified', 'webauthn');
  // Prod grants these on storage.objects (RLS decides the rows); the replay's stub table has no grants.
  await db.exec(`GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO anon, authenticated`);
  await db.query(
    `INSERT INTO storage.buckets (id, name, public) VALUES ('moodboard-library', 'moodboard-library', true) ON CONFLICT DO NOTHING`,
  );
  await db.query(`INSERT INTO storage.objects (bucket_id, name) VALUES ('moodboard-library', $1)`, [OBJECT]);
});
after(async () => {
  await reset();
  await replay?.db.close();
});

test('aal1 on an account with a verified authenticator: the database answers nothing and changes nothing', async () => {
  assert.deepEqual(await asUser(held, { aal: 'aal1' }, () => ownRow(held)), { read: 0, wrote: 0 });
  assert.equal(await asUser(held, { aal: 'aal1' }, seesObject), 0, 'storage.objects is held too');
  // An insert is refused outright (WITH CHECK), not silently dropped.
  await assert.rejects(
    asUser(held, { aal: 'aal1' }, () =>
      db.query(`INSERT INTO storage.objects (bucket_id, name) VALUES ('moodboard-library', $1)`, [`${held}/x.jpg`]),
    ),
    /row-level security/i,
  );
});

test('the same account after its code (aal2), or signed in with a passkey: allowed', async () => {
  assert.deepEqual(await asUser(held, { aal: 'aal2' }, () => ownRow(held)), { read: 1, wrote: 1 });
  assert.equal(await asUser(held, { aal: 'aal2' }, seesObject), 1);
  assert.deepEqual(await asUser(held, { aal: 'aal1', amr: [{ method: 'passkey' }] }, () => ownRow(held)), {
    read: 1,
    wrote: 1,
  });
  assert.deepEqual(await asUser(held, { aal: 'aal1', amr: ['passkey'] }, () => ownRow(held)), { read: 1, wrote: 1 });
});

test('an amr that is not an array carries no methods (as lib/auth/assurance-token.ts › methodsOfToken reads it)', async () => {
  for (const amr of ['passkey', { method: 'passkey' }]) {
    assert.deepEqual(await asUser(held, { aal: 'aal1', amr }, () => ownRow(held)), { read: 0, wrote: 0 }, JSON.stringify(amr));
  }
});

test('no authenticator, or one never verified: exactly as before, at aal1', async () => {
  assert.deepEqual(await asUser(plain, { aal: 'aal1' }, () => ownRow(plain)), { read: 1, wrote: 1 });
  assert.equal(await asUser(plain, { aal: 'aal1' }, seesObject), 1);
  assert.deepEqual(await asUser(halfway, { aal: 'aal1' }, () => ownRow(halfway)), { read: 1, wrote: 1 });
  // Only a code authenticator owes a code (the app's hasVerifiedAuthenticator counts TOTP only).
  assert.deepEqual(await asUser(webauthnOnly, { aal: 'aal1' }, () => ownRow(webauthnOnly)), { read: 1, wrote: 1 });
});

test('one person owing their code does not touch anyone else', async () => {
  assert.deepEqual(await asUser(plain, { aal: 'aal1' }, () => ownRow(plain)), { read: 1, wrote: 1 });
  assert.equal(await asAnon(seesObject), 1, 'anon (a guest, a visitor) is untouched');
});

test('the helper is callable by a signed-in session, never by anon', async () => {
  const r = await db.query<{ anon: boolean; authed: boolean }>(
    `SELECT has_function_privilege('anon', 'public.two_step_satisfied()', 'EXECUTE') AS anon,
            has_function_privilege('authenticated', 'public.two_step_satisfied()', 'EXECUTE') AS authed`,
  );
  assert.deepEqual(r.rows[0], { anon: false, authed: true });
  const f = await db.query<{ volatile: string; definer: boolean; config: string[] | null }>(
    `SELECT p.provolatile AS volatile, p.prosecdef AS definer, p.proconfig AS config
       FROM pg_proc p WHERE p.oid = 'public.two_step_satisfied()'::regprocedure`,
  );
  assert.equal(f.rows[0]!.volatile, 's', 'STABLE, so the (SELECT …) wrap is asked once per statement');
  assert.equal(f.rows[0]!.definer, true, 'SECURITY DEFINER: it reads auth.mfa_factors, which authenticated cannot');
  assert.ok(f.rows[0]!.config?.some((c) => c.startsWith('search_path=')), 'search_path is pinned');
});

test('RATCHET: every public table with RLS on (and storage.objects) carries the restrictive two_step_required policy', async () => {
  const missing = (
    await db.query<{ t: string }>(
      `SELECT n.nspname || '.' || c.relname AS t
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE ((n.nspname = 'public'
                AND c.relkind IN ('r', 'p')
                AND NOT c.relispartition
                AND c.relrowsecurity)
               OR (n.nspname = 'storage' AND c.relname = 'objects'))
          AND NOT EXISTS (
            SELECT 1 FROM pg_policies p
             WHERE p.schemaname = n.nspname AND p.tablename = c.relname
               AND p.policyname = 'two_step_required'
               AND p.permissive = 'RESTRICTIVE' AND p.cmd = 'ALL'
               AND p.roles = '{authenticated}'::name[]
               AND p.qual LIKE '%SELECT two_step_satisfied()%'
               AND p.with_check LIKE '%SELECT two_step_satisfied()%')
        ORDER BY 1`,
    )
  ).rows.map((r) => r.t);
  const covered = (
    await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM pg_policies WHERE policyname = 'two_step_required'`)
  ).rows[0]!.n;
  assert.ok(covered > 300, `only ${covered} tables carry the policy — the catalog read must not come back empty`);
  assert.deepEqual(
    missing,
    [],
    `these tables let an aal1 session that owes its code through. Add the policy shown at the top of this file:\n  ${missing.join('\n  ')}`,
  );
});

test('the tables reached only through COLUMN grants are covered too (review 1 of #8900)', async () => {
  const columnOnly = (
    await db.query<{ t: string }>(
      `SELECT c.relname AS t
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND c.relrowsecurity
          AND NOT (has_table_privilege('authenticated', c.oid, 'SELECT')
                OR has_table_privilege('authenticated', c.oid, 'INSERT')
                OR has_table_privilege('authenticated', c.oid, 'UPDATE')
                OR has_table_privilege('authenticated', c.oid, 'DELETE'))
          AND (has_any_column_privilege('authenticated', c.oid, 'SELECT')
            OR has_any_column_privilege('authenticated', c.oid, 'INSERT')
            OR has_any_column_privilege('authenticated', c.oid, 'UPDATE'))`,
    )
  ).rows.map((r) => r.t);
  assert.ok(columnOnly.includes('events'), 'events is reached through column grants (the case a table-privilege filter missed)');
  const held = (
    await db.query<{ t: string }>(
      `SELECT tablename AS t FROM pg_policies WHERE schemaname = 'public' AND policyname = 'two_step_required' AND tablename = ANY($1)`,
      [columnOnly],
    )
  ).rows.map((r) => r.t);
  assert.deepEqual([...held].sort(), [...columnOnly].sort());
});

test('a storage.objects the deploying role may not alter (prod: supabase_storage_admin) warns, never aborts', async () => {
  const sql = readFileSync(
    join(__dirname, '..', '..', '..', '..', 'supabase/migrations/20271381995053_two_step_sign_in_held_by_the_database.sql'),
    'utf8',
  );
  const step = sql.slice(sql.indexOf('-- ── 2b · storage.objects'), sql.indexOf('-- ── end 2b'));
  const check = sql.slice(sql.indexOf('-- ── 3 · self-check'));
  assert.ok(step.includes('EXCEPTION WHEN insufficient_privilege') && check.includes('RAISE EXCEPTION'), 'the migration lost its 2b or §3 block');
  const me = (await db.query<{ u: string }>(`SELECT current_user AS u`)).rows[0]!.u;
  await db.exec(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'storage_admin_stub') THEN CREATE ROLE storage_admin_stub NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'deployer_stub') THEN CREATE ROLE deployer_stub NOLOGIN; END IF;
    END $$;
    GRANT USAGE ON SCHEMA storage, public, auth TO deployer_stub;
    DROP POLICY IF EXISTS two_step_required ON storage.objects;
    ALTER TABLE storage.objects OWNER TO storage_admin_stub;
  `);
  const placed = async () =>
    (await db.query(`SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'two_step_required'`))
      .rows.length;
  try {
    await db.exec('SET ROLE deployer_stub');
    await db.exec(step); // must not throw: a refusal is a WARNING
    await db.exec('RESET ROLE');
    assert.equal(await placed(), 0, 'the refused policy cannot be there');
    await db.exec(check); // the self-check does not demand what 2b could not place
  } finally {
    await db.exec('RESET ROLE').catch(() => {});
    await db.exec(`ALTER TABLE storage.objects OWNER TO ${me}`);
  }
  // Where the role may (the replay's owner, a future grant), 2b places it and the self-check holds its shape.
  await db.exec(step);
  assert.equal(await placed(), 1);
  await db.exec(check);
});
