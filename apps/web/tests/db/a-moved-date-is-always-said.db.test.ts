/**
 * A MOVED DATE IS ALWAYS SAID IN THE CHAT · migration *_a_moved_date_is_always_said.sql.
 *
 * The app's own line "Event date changed · Apr 29, 2027 → May 15, 2027" holds the digits 9 2027 15 202…, which the
 * chat's phone rule reads as a Philippine mobile number. The line was refused and nobody was told: a move FROM the 9th,
 * the 19th or the 29th never reached the supplier's chat. The app's own lines may name a day; every other word in them,
 * and everything a person types, is screened as before.
 *
 * Run (from apps/web): tsx --test tests/db/a-moved-date-is-always-said.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
before(async () => {
  db = (await createReplayedDb()).db;
});
after(async () => {
  await db?.close();
});

let seq = 0;
async function user(type: string): Promise<string> {
  const r = await db.query<{ id: string }>(
    `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', $2::text)) RETURNING id`,
    [`moved-${++seq}@test.local`, type],
  );
  return r.rows[0]!.id;
}
async function world(day: string) {
  const host = await user('customer');
  const owner = await user('customer');
  const shop = (
    await db.query<{ id: string }>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1, $2, 'Manila', ARRAY['photography']::text[], 'verified', NOW(), 'verified') RETURNING vendor_profile_id AS id`,
      [owner, `Moved shop ${seq}`],
    )
  ).rows[0]!.id;
  const eventId = (
    await db.query<{ id: string }>(
      `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision, estimated_pax)
       VALUES ('A celebration', 'birthday', $1::date, 'day', 100) RETURNING event_id AS id`,
      [day],
    )
  ).rows[0]!.id;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [eventId, host]);
  const threadId = (
    await db.query<{ id: string }>(
      `INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, inquiry_status)
       VALUES ($1, $2, $3, 'accepted') RETURNING thread_id AS id`,
      [eventId, shop, host],
    )
  ).rows[0]!.id;
  return { host, shop, eventId, threadId };
}
/** As the signed-in host, the way the app writes. */
async function asHost(uid: string, sql: string, args: unknown[]): Promise<string | null> {
  await setAuthUid(db, uid);
  await db.exec('BEGIN');
  try {
    await db.exec('SET LOCAL ROLE authenticated');
    await db.query(sql, args);
    await db.exec('COMMIT');
    return null;
  } catch (e) {
    await db.exec('ROLLBACK');
    return (e as Error).message;
  } finally {
    await setAuthUid(db, null);
  }
}
const said = async (threadId: string) =>
  (
    await db.query<{ body: string }>(
      `SELECT body FROM public.chat_messages WHERE thread_id = $1 AND sender_role = 'system' ORDER BY created_at, message_id`,
      [threadId],
    )
  ).rows.map((r) => r.body);

for (const [from, to, line] of [
  ['2027-04-28', '2027-05-15', 'Event date changed · Apr 28, 2027 → May 15, 2027'],
  ['2027-04-09', '2027-05-15', 'Event date changed · Apr 9, 2027 → May 15, 2027'],
  ['2027-04-19', '2027-05-05', 'Event date changed · Apr 19, 2027 → May 5, 2027'],
  ['2027-04-29', '2027-05-15', 'Event date changed · Apr 29, 2027 → May 15, 2027'],
] as const) {
  test(`a host moves the day from ${from}: the supplier's chat says so`, async () => {
    const w = await world(from);
    assert.equal(await asHost(w.host, `UPDATE public.events SET event_date = $2::date WHERE event_id = $1`, [w.eventId, to]), null);
    assert.deepEqual(await said(w.threadId), [line]);
  });
}

test('the app’s own line may name days, and nothing else gets through with them', async () => {
  const screen = async (body: string) =>
    (await db.query<{ c: string[] }>(`SELECT public.chat_app_line_categories($1) AS c`, [body])).rows[0]!.c;
  assert.deepEqual(await screen('Schedule change · Ceremony · Apr 29, 10:00 AM → Apr 30, 11:30 AM'), []);
  assert.deepEqual(await screen('Event date set · Apr 29, 2027 · Payments due Apr 9, 2027 and Apr 19, 2027'), []);
  for (const bad of ['Decision opened · call 0917 123 4567', 'Apr 29, 2027 → May 15, 2027 · 09171234567', 'Apr 9171234567, 2027']) {
    assert.deepEqual(await screen(bad), ['phone'], bad);
  }
  assert.deepEqual(await screen('Apr 29, 2027 · mail me at a@b.com'), ['email']);
});

test('what a person types is screened exactly as before', async () => {
  const w = await world('2027-04-28');
  const type = (body: string) =>
    asHost(w.host, `INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, body) VALUES ($1, $2, $3, $4)`, [
      w.threadId, w.eventId, w.shop, body,
    ]);
  assert.equal(await type('See you on the day'), null);
  assert.match((await type('Text me at 0917 123 4567')) ?? '', /CONTACT_BLOCKED/);
});

test('the screen is not callable by an app user', async () => {
  const r = await db.query<{ a: boolean; b: boolean }>(
    `SELECT has_function_privilege('anon', 'public.chat_app_line_categories(text)', 'EXECUTE') AS a,
            has_function_privilege('authenticated', 'public.chat_app_line_categories(text)', 'EXECUTE') AS b`,
  );
  assert.deepEqual(r.rows[0], { a: false, b: false });
});
