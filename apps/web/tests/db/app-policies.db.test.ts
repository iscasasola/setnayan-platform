/**
 * THE APP-POLICIES HELPER (`./app-policies.ts`) leaves out exactly the two-step lock, and the lock alone opens nothing.
 *
 * The policy-shape tests read the catalog through `appPolicies()` / `appPolicy()`, which drop the restrictive
 * `two_step_required` policy that #8900 puts on every RLS table. That is only honest if:
 *   · the lock, standing ALONE on a table, grants nothing: with no permissive policy the table stays locked, even
 *     for a session that has passed its code (restrictive policies narrow, they never admit);
 *   · the helper drops that one policy and nothing else: a PERMISSIVE policy with the same name still counts, and
 *     so does every other policy;
 *   · on a real table that #8900 locked, the helper shows the table's own policies exactly.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';
import { appPolicies, appPolicy, TWO_STEP_POLICY } from './app-policies';

let replay: ReplayResult;
let db: PGlite;
let uid: string;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  uid = (
    await db.query<{ id: string }>(`INSERT INTO auth.users (email) VALUES ('app-policies@two-step.test') RETURNING id`)
  ).rows[0]!.id;
  // A table that carries ONLY the two-step lock: RLS on, a full grant, no permissive policy.
  await db.exec(`
    CREATE TABLE public.zz_lock_only (id int PRIMARY KEY, owner uuid);
    ALTER TABLE public.zz_lock_only ENABLE ROW LEVEL SECURITY;
    GRANT SELECT, INSERT, UPDATE, DELETE ON public.zz_lock_only TO authenticated;
    INSERT INTO public.zz_lock_only VALUES (1, '${uid}');
    CREATE POLICY ${TWO_STEP_POLICY} ON public.zz_lock_only AS RESTRICTIVE FOR ALL TO authenticated
      USING ((SELECT public.two_step_satisfied())) WITH CHECK ((SELECT public.two_step_satisfied()));
  `);
});
after(async () => {
  await db?.exec('RESET ROLE').catch(() => {});
  await replay?.db.close();
});

/** Run as a signed-in person who has passed every check (aal2): the lock's own condition is TRUE. */
async function asStrongUser<T>(fn: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.query(`SELECT set_config('request.jwt.claims', $1, false)`, [
    JSON.stringify({ sub: uid, role: 'authenticated', aal: 'aal2', amr: [{ method: 'totp' }] }),
  ]);
  await db.exec('SET ROLE authenticated');
  try {
    return await fn();
  } finally {
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
    await db.query(`SELECT set_config('request.jwt.claims', '', false)`);
  }
}

test('the two-step lock ALONE grants nothing: no permissive policy, so the table stays locked even at aal2', async () => {
  const satisfied = await asStrongUser(
    async () => (await db.query<{ ok: boolean }>(`SELECT public.two_step_satisfied() AS ok`)).rows[0]!.ok,
  );
  assert.equal(satisfied, true, 'the lock’s own condition must be TRUE here, or this proves nothing');
  const read = await asStrongUser(async () => (await db.query(`SELECT id FROM public.zz_lock_only`)).rows.length);
  assert.equal(read, 0, 'a restrictive policy alone let a row be read');
  const wrote = await asStrongUser(
    async () => (await db.query(`UPDATE public.zz_lock_only SET owner = owner`)).affectedRows ?? 0,
  );
  assert.equal(wrote, 0, 'a restrictive policy alone let a row be written');
  await assert.rejects(
    asStrongUser(() => db.query(`INSERT INTO public.zz_lock_only VALUES (2, '${uid}')`)),
    /row-level security/i,
    'a restrictive policy alone let a row be inserted',
  );
});

test('the helper drops exactly the restrictive lock, and nothing else', async () => {
  const count = async (from: string, where: string) =>
    (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${from} WHERE ${where}`)).rows[0]!.n;
  const views = (t: string) => `schemaname = 'public' AND tablename = '${t}'`;
  const catalog = (t: string) => `polrelid = 'public.${t}'::regclass`;

  assert.equal(await count('pg_policies', views('zz_lock_only')), 1, 'the raw catalog sees the lock');
  assert.equal(await count(appPolicies(), views('zz_lock_only')), 0);
  assert.equal(await count(appPolicy(), catalog('zz_lock_only')), 0);

  // A PERMISSIVE policy that happens to carry the same name is a real door, and still counts.
  await db.exec(`
    CREATE TABLE public.zz_same_name (id int PRIMARY KEY);
    ALTER TABLE public.zz_same_name ENABLE ROW LEVEL SECURITY;
    CREATE POLICY ${TWO_STEP_POLICY} ON public.zz_same_name FOR SELECT TO authenticated USING (true);
  `);
  assert.equal(await count(appPolicies(), views('zz_same_name')), 1);
  assert.equal(await count(appPolicy('p'), `p.${catalog('zz_same_name')}`), 1);

  // A real table #8900 locked: the helper shows its own policies, exactly the raw count minus the one lock.
  for (const t of ['users', 'events', 'chat_messages']) {
    const raw = await count('pg_policies', views(t));
    const own = await count(appPolicies(), views(t));
    const lock = await count('pg_policies', `${views(t)} AND policyname = '${TWO_STEP_POLICY}' AND permissive = 'RESTRICTIVE'`);
    assert.equal(lock, 1, `${t} does not carry the two-step lock; the replay is not #8900's schema`);
    assert.equal(own, raw - 1, t);
    assert.ok(own > 0, `${t}: the helper hid the table's own policies`);
  }
});
