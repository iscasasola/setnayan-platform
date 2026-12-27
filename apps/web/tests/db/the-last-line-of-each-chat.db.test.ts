/**
 * THE LAST LINE OF EACH CHAT, AND A RULE ASKED ONCE (migration "the_chat_rules_ask_about_the_reader_once").
 *
 * `chat_last_lines` hands a list of chats one line each, the newest its reader may read — the same answer as reading the
 * chats themselves, for every kind of reader. A busy chat never takes a quiet one's line. And the rule about a removed
 * shop member asks which shops those are once per query, not once per line.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let db: ReplayResult['db'];
const uid: Record<string, string> = {};
const thread: Record<string, string> = {};
let event = '';

const one = async (sql: string, args: unknown[] = []) => (await db.query<{ v: string }>(sql, args)).rows[0]?.v ?? '';
async function as<T>(who: string, fn: () => Promise<T>): Promise<T> {
  await setAuthUid(db, uid[who] ?? null);
  await db.exec('SAVEPOINT t; SET LOCAL ROLE authenticated');
  try {
    return await fn();
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT t');
    await setAuthUid(db, null);
  }
}
type Line = { thread_id: string; body: string };
const said = (rows: Line[]) => Object.fromEntries(Object.entries(thread).map(([k, id]) => [k, rows.find((r) => r.thread_id === id)?.body ?? null]));
const lastLines = (who: string) =>
  as(who, async () => said((await db.query<Line>(`SELECT thread_id, body FROM public.chat_last_lines($1::uuid[])`, [Object.values(thread)])).rows));
/** The same, by reading the chats whole. */
const byHand = (who: string) =>
  as(who, async () => said((await db.query<Line>(`SELECT thread_id, body FROM public.chat_messages WHERE thread_id = ANY ($1::uuid[]) ORDER BY created_at DESC`, [Object.values(thread)])).rows));

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const who of ['host', 'coord', 'helper', 'owner', 'mate', 'gone', 'both', 'stranger'])
    uid[who] = await one(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${who}@last-line.test`]);
  event = await one(
    `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
     VALUES ('Lines', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 60, 'day') RETURNING event_id AS v`,
  );
  await db.query(
    `INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'coordinator'), ($1, $4, 'coordinator'), ($1, $5, 'couple')`,
    [event, uid.host, uid.coord, uid.helper, uid.both],
  );
  for (const [who, role] of [['coord', 'wedding_planner_external'], ['helper', 'viewer']] as const)
    await db.query(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, $3, now(), '{"areas":{"vendors":"view"}}'::jsonb)
       ON CONFLICT (event_id, user_id) DO UPDATE SET role_subtype = EXCLUDED.role_subtype, accepted_at = now(), permissions_json = EXCLUDED.permissions_json`,
      [event, uid[who], role],
    );
  for (const key of ['busy', 'quiet', 'empty']) {
    const shop = await one(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1, $2, 'Manila', ARRAY['photography']::text[], 'verified', now(), 'verified') RETURNING vendor_profile_id AS v`,
      [key === 'busy' ? uid.owner : await one(`INSERT INTO auth.users (email) VALUES ($1) RETURNING id AS v`, [`${key}@last-line.test`]), `Shop ${key}`],
    );
    if (key === 'busy')
      for (const who of ['mate', 'gone', 'both'])
        await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, deactivated_at) VALUES ($1, $2, 'admin', $3)`, [shop, uid[who], who === 'mate' ? null : new Date()]);
    thread[key] = await one(
      `INSERT INTO public.chat_threads (event_id, vendor_profile_id, inquiry_status) VALUES ($1, $2, 'accepted')
       ON CONFLICT (event_id, vendor_profile_id) DO UPDATE SET inquiry_status = 'accepted' RETURNING thread_id AS v`,
      [event, shop],
    );
    await db.query(`INSERT INTO public.chat_thread_members (thread_id, user_id) VALUES ($1, $2), ($1, $3) ON CONFLICT DO NOTHING`, [thread[key], uid.host, uid.both]);
    if (key === 'empty') continue;
    await db.exec(`SET LOCAL session_replication_role = replica`);
    await db.query(
      `INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body, sender_user_id, sender_role, created_at)
       SELECT $1, $2, $3, $4 || ' ' || g, $5, 'couple', now() - g * interval '1 minute' - $6::interval FROM generate_series(1, $7::int) g`,
      [thread[key], event, shop, key, uid.host, key === 'quiet' ? '30 days' : '0', key === 'quiet' ? 2 : 700],
    );
    // A private line, newer than all, for the other host alone.
    if (key === 'busy')
      await db.query(
        `INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body, sender_user_id, sender_role, recipient_user_id, recipient_user_ids, whisper_side) VALUES ($1, $2, $3, 'for one', $4, 'couple', $5::uuid, ARRAY[$5::uuid], 'hosts')`,
        [thread[key], event, shop, uid.host, uid.both],
      );
    await db.exec(`SET LOCAL session_replication_role = origin`);
  }
});

after(async () => {
  await db.exec('ROLLBACK').catch(() => {});
});

test('one line for each chat, and a busy chat never takes a quiet one’s', async () => {
  assert.deepEqual(await lastLines('coord'), { busy: 'busy 1', quiet: 'quiet 1', empty: null });
  assert.deepEqual(await lastLines('host'), { busy: 'for one', quiet: 'quiet 1', empty: null });
  assert.deepEqual(await lastLines('mate'), { busy: 'busy 1', quiet: null, empty: null });
});

test('every reader gets what reading the chats gives them', async () => {
  for (const who of ['host', 'both', 'coord', 'helper', 'owner', 'mate', 'gone', 'stranger']) assert.deepEqual(await lastLines(who), await byHand(who), who);
});

test('a removed shop member reads none of it, and one who is also a host reads as a host', async () => {
  assert.deepEqual(await lastLines('gone'), { busy: null, quiet: null, empty: null });
  assert.equal((await lastLines('both')).quiet, 'quiet 1');
  assert.equal((await lastLines('both')).busy, 'for one');
});

test('the shops of a removed seat are the ones the shipped question says, asked once per query', async () => {
  const shops = `SELECT vendor_profile_id FROM public.vendor_profiles`;
  for (const who of Object.keys(uid)) {
    await setAuthUid(db, uid[who]!);
    const set = await one(`SELECT string_agg(x::text, ',' ORDER BY x::text) AS v FROM public.chat_lost_shop_ids() x`);
    const each = await one(`SELECT string_agg(s.vendor_profile_id::text, ',' ORDER BY s.vendor_profile_id::text) AS v FROM (${shops}) s WHERE public.chat_shop_seat_is_lost(s.vendor_profile_id)`);
    assert.equal(set, each, who);
    await setAuthUid(db, null);
  }
  const rules = await db.query<{ tablename: string; qual: string }>(
    `SELECT tablename, qual FROM pg_policies WHERE policyname LIKE '%a_removed_member_reads_nothing' ORDER BY 1`,
  );
  assert.deepEqual(rules.rows.map((r) => r.tablename), ['chat_messages', 'chat_threads']);
  for (const r of rules.rows) assert.doesNotMatch(r.qual, /chat_shop_seat_is_lost/, `${r.tablename} asks for every row`);
});

/** What `lib/newest-line-from-others.ts` asks, in the words the API gives the database: each chat's newest line by somebody else. */
const waiting = (who: string) =>
  as(who, async () =>
    said(
      (
        await db.query<Line>(
          `SELECT t.thread_id, l.body FROM public.chat_threads t
            CROSS JOIN LATERAL (SELECT m.body, m.created_at FROM public.chat_messages m
                                 WHERE m.thread_id = t.thread_id AND m.sender_user_id IS NOT NULL AND m.sender_user_id <> $2::uuid
                                 ORDER BY m.created_at DESC LIMIT 1) l
             LEFT JOIN public.chat_thread_reads r ON r.thread_id = t.thread_id AND r.user_id = $2::uuid
            WHERE t.thread_id = ANY ($1::uuid[]) AND l.created_at > COALESCE(r.last_read_at, 'epoch')`,
          [Object.values(thread), uid[who]],
        )
      ).rows,
    ),
  );
const badge = (who: string) => as(who, async () => Number((await db.query<{ n: number }>(`SELECT public.count_unread_message_threads() AS n`)).rows[0]!.n));

test('what waits is said per chat, as the badge counts it, and a line somebody may not read neither waits nor hides', async () => {
  const none = { busy: null, quiet: null, empty: null };
  assert.deepEqual(await waiting('both'), { busy: 'for one', quiet: 'quiet 1', empty: null });
  assert.deepEqual(await waiting('owner'), { ...none, busy: 'busy 1' }, 'the private line hid the older one that waits');
  assert.deepEqual(await waiting('coord'), { ...none, busy: 'busy 1', quiet: 'quiet 1' });
  for (const who of ['both', 'owner', 'coord', 'host']) assert.equal(Object.values(await waiting(who)).filter(Boolean).length, await badge(who), who);
  // Everyone has read up to just before the private line.
  await db.exec('SAVEPOINT marks');
  for (const who of ['both', 'owner', 'coord'])
    await db.query(
      `INSERT INTO public.chat_thread_reads (thread_id, user_id, last_read_at) VALUES ($1, $2, now() - interval '30 seconds') ON CONFLICT (thread_id, user_id) DO UPDATE SET last_read_at = EXCLUDED.last_read_at`,
      [thread.busy, uid[who]],
    );
  assert.equal((await waiting('both')).busy, 'for one', 'the one it was written to is not told');
  assert.deepEqual(await waiting('owner'), none, 'a line the shop may not read made its chat wait');
  assert.deepEqual(await waiting('coord'), { ...none, quiet: 'quiet 1' });
  for (const who of ['both', 'owner', 'coord']) assert.equal(Object.values(await waiting(who)).filter(Boolean).length, await badge(who), who);
  await db.exec('ROLLBACK TO SAVEPOINT marks');
});

test('the last lines are read as the caller, under every chat rule', async () => {
  assert.equal(await one(`SELECT prosecdef::text AS v FROM pg_proc WHERE oid = 'public.chat_last_lines(uuid[])'::regprocedure`), 'false');
});

test('nobody signed out may ask', async () => {
  for (const fn of ['chat_last_lines(uuid[])', 'chat_lost_shop_ids()'])
    assert.equal(await one(`SELECT has_function_privilege('anon', 'public.${fn}', 'EXECUTE')::text AS v`), 'false', fn);
});
