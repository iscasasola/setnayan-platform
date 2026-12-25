/**
 * 💾 The db suite opens a saved copy of one real replay (./replay-migrations.ts, BUILD ONCE). Every other db test is
 * only worth what that copy is worth, so this file builds the database for real and compares the two.
 *
 * Both are replayed on ONE clock (`clockStart`): some migrations keep a row only while its time is still to come, so two
 * builds minutes apart could honestly differ by a row. Row CONTENTS are not compared: gen_random_uuid() differs.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, savedReplayClock, saveReplayedDb, type ReplayOptions, type ReplayResult } from './replay-migrations';

const given = process.env.REPLAYED_DB_COPY;
let dir = '';
let real: ReplayResult;
let copy: ReplayResult;

async function openWith(file: string | undefined, opts: ReplayOptions = {}): Promise<ReplayResult> {
  if (file) process.env.REPLAYED_DB_COPY = file;
  else delete process.env.REPLAYED_DB_COPY;
  return createReplayedDb(opts);
}

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'replayed-db-'));
  let file = given;
  if (!file) {
    file = path.join(dir, 'copy.tar');
    await saveReplayedDb(file);
  }
  copy = await openWith(file);
  real = await openWith(undefined, { clockStart: savedReplayClock(file) });
  // An extension lists its settings only once its library is loaded: use both in each database, so both list them.
  for (const { db } of [copy, real]) {
    await db.exec(`DO $$ BEGIN PERFORM extensions.digest('x', 'sha256'); END $$;`);
  }
});

after(async () => {
  if (given) process.env.REPLAYED_DB_COPY = given;
  else delete process.env.REPLAYED_DB_COPY;
  await copy?.db.close();
  await real?.db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const SAME: Record<string, string> = {
  'session settings': `SELECT name, setting FROM pg_settings ORDER BY 1`,
  'roles and memberships': `SELECT r.rolname, r.rolsuper, r.rolbypassrls, r.rolcanlogin, r.rolconfig::text,
      ARRAY(SELECT g.rolname FROM pg_auth_members m JOIN pg_roles g ON g.oid = m.roleid WHERE m.member = r.oid ORDER BY 1)::text AS member_of
    FROM pg_roles r ORDER BY 1`,
  'relations, owners, grants and RLS': `SELECT oid::regclass::text AS name, relkind, relrowsecurity, relforcerowsecurity,
      relowner::regrole::text AS owner, relacl::text FROM pg_class WHERE relnamespace::regnamespace::text !~ '^pg_toast' ORDER BY 1`,
  'columns, defaults and column grants': `SELECT a.attrelid::regclass::text AS rel, a.attname, format_type(a.atttypid, a.atttypmod) AS type,
      a.attnotnull, a.attacl::text, pg_get_expr(d.adbin, d.adrelid) AS dflt
    FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
    WHERE a.attnum > 0 AND NOT a.attisdropped AND c.relkind IN ('r','v','m','p') ORDER BY 1, a.attnum`,
  'functions and their grants': `SELECT oid::regprocedure::text AS name, md5(coalesce(prosrc,'')) AS body, prosecdef, proconfig::text, proacl::text
    FROM pg_proc ORDER BY 1`,
  policies: `SELECT schemaname, tablename, policyname, cmd, roles::text, qual, with_check FROM pg_policies ORDER BY 1, 2, 3`,
  triggers: `SELECT tgrelid::regclass::text AS rel, tgname, tgenabled, pg_get_triggerdef(oid) AS def FROM pg_trigger WHERE NOT tgisinternal ORDER BY 1, 2`,
  constraints: `SELECT conrelid::regclass::text AS rel, conname, pg_get_constraintdef(oid) AS def FROM pg_constraint ORDER BY 1, 2, 3`,
  sequences: `SELECT schemaname, sequencename, last_value FROM pg_sequences ORDER BY 1, 2`,
  'default privileges': `SELECT defaclrole::regrole::text AS role, defaclnamespace, defaclobjtype, defaclacl::text FROM pg_default_acl ORDER BY 1, 2, 3`,
};

for (const [what, sql] of Object.entries(SAME)) {
  test(`the copy has the same ${what} as a real replay`, async () => {
    const want = (await real.db.query(sql)).rows;
    assert.ok(want.length > 0, 'the query reads nothing, so it proves nothing');
    assert.deepEqual((await copy.db.query(sql)).rows, want);
  });
}

test('the copy has the same number of rows in every table', async () => {
  const tables = (
    await real.db.query<{ t: string }>(
      `SELECT c.oid::regclass::text AS t FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relkind = 'r' AND n.nspname !~ '^pg_' AND n.nspname <> 'information_schema' ORDER BY 1`,
    )
  ).rows.map((r) => r.t);
  assert.ok(tables.length > 100, `only ${tables.length} tables read`);
  const sql = tables.map((t) => `SELECT '${t.replace(/'/g, "''")}' AS t, count(*)::int AS n FROM ${t}`).join(' UNION ALL ');
  const counts = async (db: PGlite) => (await db.query(`${sql} ORDER BY 1`)).rows;
  assert.deepEqual(await counts(copy.db), await counts(real.db));
});

test('both were replayed on one clock, migration by migration, and it is not the machine’s', async () => {
  const sql = `SELECT fname, applied_at::text AS at FROM public._replay_migrations ORDER BY 1`;
  const want = (await real.db.query<{ at: string }>(sql)).rows;
  assert.deepEqual((await copy.db.query(sql)).rows, want);
  assert.ok(new Set(want.map((r) => r.at)).size > 100, 'the clock never moved');
  const now = (await real.db.query<{ ms: number }>(`SELECT (extract(epoch FROM clock_timestamp()) * 1000)::float8 AS ms`)).rows[0]!.ms;
  assert.ok(Math.abs(now - Date.now()) < 60_000, 'the database kept the replay’s clock after the replay');
});

test('the copy reports what the real replay reported', () => {
  const { db: _copy, ...got } = copy;
  const { db: _real, ...want } = real;
  assert.deepEqual(got, want);
});

test('two copies are private: a write in one is not in the other', async () => {
  const file = given ?? path.join(dir, 'copy.tar');
  const other = await openWith(file);
  await other.db.exec(`CREATE TABLE public._only_here (id int)`);
  const seen = await copy.db.query<{ t: string | null }>(`SELECT to_regclass('public._only_here')::text AS t`);
  assert.equal(seen.rows[0]?.t, null);
  await other.db.close();
});

test('🚨 a test file that never closes its copy still exits', () => {
  // Many db test files never close their database. When an open copy kept the process alive they passed, then hung CI.
  const harness = path.join(path.dirname(fileURLToPath(import.meta.url)), 'replay-migrations.ts');
  const child = spawnSync(
    process.execPath,
    ['--import', 'tsx', '-e', `require(${JSON.stringify(harness)}).createReplayedDb().then(() => console.log('open'))`],
    { env: { ...process.env, REPLAYED_DB_COPY: given ?? path.join(dir, 'copy.tar') }, encoding: 'utf8', timeout: 60_000 },
  );
  assert.match(child.stdout, /open/, child.stderr);
  assert.equal(child.signal, null, 'the process was still alive a minute after opening the copy');
  assert.equal(child.status, 0, child.stderr);
});

test('🚨 a copy that is missing, or built from other migrations, is refused and never replaced by a quiet rebuild', async () => {
  await assert.rejects(openWith(path.join(dir, 'nothing-here.tar')), /ENOENT/);
  const stale = path.join(dir, 'stale.tar');
  fs.writeFileSync(`${stale}.json`, JSON.stringify({ fingerprint: 'another set of migrations' }));
  await assert.rejects(openWith(stale), /built from different migrations/);
});
