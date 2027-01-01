/**
 * `guests.qr_token`, a guest's code, and `guests.notes`, the hosts' own note, are read, set and changed by the server only
 * (migrations …_a_guests_code_is_read_by_the_server.sql and …_a_guests_note_is_read_by_the_server.sql).
 * Every other column of `guests` a person's session keeps, and a column added later must be given to it by name.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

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

const SERVER_ONLY = ['notes INSERT', 'notes SELECT', 'notes UPDATE', 'qr_token INSERT', 'qr_token SELECT', 'qr_token UPDATE'];

test('a session holds every column of guests except the code and the hosts\u2019 note', async () => {
  for (const role of ['authenticated', 'anon'])
    assert.deepEqual(
      await lacks(role),
      SERVER_ONLY,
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
  assert.equal(await asSession("UPDATE public.guests SET mobile = mobile WHERE false"), 'ok');
  assert.equal(await asSession("UPDATE public.guests SET qr_token = 'x' WHERE false"), '42501');
});

test('a query that names the hosts\u2019 note is refused, also a guest\u2019s about himself; the server\u2019s is not', async () => {
  assert.equal(await asSession('SELECT guest_id, notes FROM public.guests LIMIT 1'), '42501');
  assert.equal(await asSession("SELECT guest_id FROM public.guests WHERE notes ILIKE '%a%'"), '42501');
  assert.equal(await asSession("UPDATE public.guests SET notes = 'x' WHERE false"), '42501');
  assert.equal(await asSession("INSERT INTO public.guests (first_name, last_name, notes) VALUES ('a', 'b', 'x')"), '42501');
  await db.exec('SET ROLE service_role');
  try {
    await db.query('SELECT guest_id, notes FROM public.guests LIMIT 1');
    await db.query("UPDATE public.guests SET notes = 'x' WHERE false");
  } finally {
    await db.exec('RESET ROLE');
  }
});

test('a guest a signed-in host adds gets a code, and the host cannot choose it', async () => {
  const user = (
    await db.query<{ id: string }>(
      `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ('host@guest-code.test', jsonb_build_object('account_type', 'customer')) RETURNING id`,
    )
  ).rows[0]!.id;
  const event = (
    await db.query<{ event_id: string }>(`INSERT INTO public.events (display_name, event_type) VALUES ('Guest Code Event', 'birthday') RETURNING event_id`)
  ).rows[0]!.event_id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple') ON CONFLICT DO NOTHING`, [event, user]);
  const chosen = '0'.repeat(32);
  const add = (name: string, more = '', value = '') =>
    `INSERT INTO public.guests (event_id, first_name, last_name, side, group_category${more})
     VALUES ('${event}', '${name}', 'Lab', 'both', 'friends'${value}) RETURNING guest_id`;
  await setAuthUid(db, user);
  try {
    assert.equal(await asSession(add('Ana')), 'ok');
    assert.equal(await asSession(add('Berta', ', qr_token', `, '${chosen}'`)), '42501');
    assert.equal(await asSession(`UPDATE public.guests SET qr_token = '${chosen}' WHERE event_id = '${event}'`), '42501');
  } finally {
    await setAuthUid(db, null);
  }
  const { rows } = await db.query<{ first_name: string; qr_token: string }>(`SELECT first_name, qr_token FROM public.guests WHERE event_id = $1`, [event]);
  assert.deepEqual(rows.map((r) => r.first_name), ['Ana']);
  assert.match(rows[0]!.qr_token, /^[0-9a-f]{32}$/);
  assert.notEqual(rows[0]!.qr_token, chosen);
});

test('running it again changes nothing', async () => {
  const dir = join(process.cwd(), '../../supabase/migrations');
  for (const name of ['_a_guests_code_is_read_by_the_server.sql', '_a_guests_note_is_read_by_the_server.sql']) {
    const file = readdirSync(dir).find((f) => f.endsWith(name))!;
    await db.exec(readFileSync(join(dir, file), 'utf8'));
  }
  for (const role of ['authenticated', 'anon']) assert.deepEqual(await lacks(role), SERVER_ONLY);
});
