/**
 * `guests.qr_token` is read, set and changed by the server only (migration …_a_guests_code_is_read_by_the_server.sql).
 * Every other column of `guests` a person's session keeps, and a column added later must be given to it by name.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
}, { timeout: 600000 });

after(async () => {
  await db?.close?.();
});

const lacks = async (role: string) =>
  (
    await db.query<{ line: string }>(
      `SELECT a.attname || ' ' || p.what AS line
         FROM pg_attribute a, unnest(ARRAY['SELECT', 'INSERT', 'UPDATE']) AS p(what)
        WHERE a.attrelid = 'public.guests'::regclass AND a.attnum > 0 AND NOT a.attisdropped
          AND NOT has_column_privilege($1, a.attrelid, a.attnum, p.what)
        ORDER BY 1`,
      [role],
    )
  ).rows.map((r) => r.line);

const CODE_ONLY = ['qr_token INSERT', 'qr_token SELECT', 'qr_token UPDATE'];

test('a session holds every column of guests except the code', async () => {
  for (const role of ['authenticated', 'anon'])
    assert.deepEqual(
      await lacks(role),
      CODE_ONLY,
      `${role} lacks a column of guests. A new column needs, in its own migration: GRANT SELECT (it), INSERT (it), UPDATE (it) ON public.guests TO authenticated, anon;`,
    );
  assert.deepEqual(await lacks('service_role'), []);
});

/** What the database answers a session, run for real and not only asked of the catalogue. */
async function asSession(sql: string): Promise<string> {
  await db.exec('SET ROLE authenticated');
  try {
    assert.equal((await db.query<{ u: string }>('SELECT current_user AS u')).rows[0]!.u, 'authenticated');
    await db.query(sql);
    return 'ok';
  } catch (e) {
    return (e as { code?: string }).code ?? String(e);
  } finally {
    await db.exec('RESET ROLE');
  }
}

test('a query that names the code is refused, the same query without it is not', async () => {
  assert.equal(await asSession('SELECT guest_id, first_name, rsvp_status FROM public.guests LIMIT 1'), 'ok');
  // Both desks and the prints sort by it: people of one surname in the order they were added.
  assert.equal(await asSession('SELECT guest_id, last_name FROM public.guests ORDER BY last_name, id LIMIT 1'), 'ok');
  assert.equal(await asSession('SELECT guest_id, qr_token FROM public.guests LIMIT 1'), '42501');
  assert.equal(await asSession("SELECT guest_id FROM public.guests WHERE qr_token = 'x'"), '42501');
  assert.equal(await asSession("UPDATE public.guests SET notes = notes WHERE false"), 'ok');
  assert.equal(await asSession("UPDATE public.guests SET qr_token = 'x' WHERE false"), '42501');
});

test('running it again changes nothing', async () => {
  const dir = join(process.cwd(), '../../supabase/migrations');
  const file = readdirSync(dir).find((f) => f.endsWith('_a_guests_code_is_read_by_the_server.sql'))!;
  await db.exec(readFileSync(join(dir, file), 'utf8'));
  for (const role of ['authenticated', 'anon']) assert.deepEqual(await lacks(role), CODE_ONLY);
});
