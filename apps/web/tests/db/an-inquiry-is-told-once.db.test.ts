/**
 * `waiting_inquiry_told` + `booking_week_email_told` (the lists behind lib/ghosting.ts), on the replayed schema:
 *   · only the server reads or writes them;
 *   · an inquiry that stops waiting (answered, set aside, withdrawn) loses its rows; any other change keeps them;
 *   · the first fill takes only inquiries that still wait and that an alert of their side could have named.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb } from './replay-migrations';

let db: PGlite;
before(async () => {
  db = (await createReplayedDb()).db;
});
after(async () => {
  await db.close();
});

const one = async <T>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows[0]!;
let n = 0;
async function user(): Promise<string> {
  const id = `7d000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
  await db.query(`INSERT INTO auth.users (id, email) VALUES ($1, $2)`, [id, `told${n}@example.com`]);
  await db.query(`INSERT INTO public.users (user_id, email) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING`, [id, `told${n}@example.com`]);
  return id;
}
async function thread(extra = ''): Promise<{ threadId: string; host: string; owner: string; shop: string; eventId: string }> {
  const host = await user();
  const owner = await user();
  const { event_id: eventId } = await one<{ event_id: string }>(`INSERT INTO public.events (display_name, event_type, event_date) VALUES ('Told once', 'birthday', '2027-12-18') RETURNING event_id`);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [eventId, host]);
  const { vendor_profile_id: shop } = await one<{ vendor_profile_id: string }>(`INSERT INTO public.vendor_profiles (user_id, business_name, business_slug) VALUES ($1, 'Told Shop', $2) RETURNING vendor_profile_id`, [owner, `told-shop-${n}`]);
  const { thread_id: threadId } = await one<{ thread_id: string }>(`INSERT INTO public.chat_threads (event_id, vendor_profile_id, created_by_user_id, created_at) VALUES ($1, $2, $3, now() - interval '5 days') RETURNING thread_id`, [eventId, shop, host]);
  if (extra) await db.query(`UPDATE public.chat_threads SET ${extra} WHERE thread_id = $1`, [threadId]);
  return { threadId, host, owner, shop, eventId };
}
const told = async (threadId: string) => Number((await one<{ n: number }>(`SELECT count(*)::int AS n FROM public.waiting_inquiry_told WHERE thread_id = $1`, [threadId])).n);
const mark = (t: { threadId: string; host: string }) => db.query(`INSERT INTO public.waiting_inquiry_told (thread_id, user_id, side) VALUES ($1, $2, 'host')`, [t.threadId, t.host]);

test('only the server reads or writes the two lists', async () => {
  for (const table of ['waiting_inquiry_told', 'booking_week_email_told']) {
    assert.equal((await one<{ on: boolean }>(`SELECT relrowsecurity AS on FROM pg_class WHERE oid = 'public.${table}'::regclass`)).on, true);
    for (const role of ['anon', 'authenticated'])
      for (const priv of ['SELECT', 'INSERT', 'UPDATE', 'DELETE'])
        assert.equal((await one<{ ok: boolean }>(`SELECT has_table_privilege($1, 'public.${table}', $2) AS ok`, [role, priv])).ok, false, `${role} may ${priv} ${table}`);
    for (const priv of ['SELECT', 'INSERT', 'DELETE'])
      assert.equal((await one<{ ok: boolean }>(`SELECT has_table_privilege('service_role', 'public.${table}', $1) AS ok`, [priv])).ok, true);
  }
});

test('one row per inquiry, person and side; one per shop, event and day', async () => {
  const t = await thread();
  await mark(t);
  await assert.rejects(mark(t), /duplicate key/);
  const booking = (day: string) => db.query(`INSERT INTO public.booking_week_email_told (vendor_profile_id, event_id, event_date) VALUES ($1, $2, $3)`, [t.shop, t.eventId, day]);
  await booking('2027-12-18');
  await assert.rejects(booking('2027-12-18'), /duplicate key/);
  await booking('2027-12-11');
});

for (const [what, change] of [
  ['accepted', `inquiry_status = 'accepted', accepted_at = now()`],
  ['set aside for another booking', `inquiry_status = 'displaced', displaced_from_status = 'pending'`],
  ['withdrawn by the hosts', `archived_at = now()`],
] as const) {
  test(`${what}: it no longer waits, so its rows go`, async () => {
    const t = await thread();
    await mark(t);
    await db.query(`UPDATE public.chat_threads SET ${change} WHERE thread_id = $1`, [t.threadId]);
    assert.equal(await told(t.threadId), 0);
  });
}

test('a change that leaves it waiting keeps the rows, and another inquiry keeps its own', async () => {
  const a = await thread();
  const b = await thread();
  await mark(a);
  await mark(b);
  await db.query(`UPDATE public.chat_threads SET updated_at = now(), inquiry_status = 'pending', archived_at = NULL WHERE thread_id = $1`, [a.threadId]);
  assert.equal(await told(a.threadId), 1);
  await db.query(`UPDATE public.chat_threads SET archived_at = now() WHERE thread_id = $1`, [a.threadId]);
  assert.equal(await told(b.threadId), 1);
});

test('the first fill: who was told about an inquiry that still waits, and nothing else', async () => {
  const dir = join(__dirname, '..', '..', '..', '..', 'supabase', 'migrations');
  const file = readdirSync(dir).find((f) => f.endsWith('_an_inquiry_is_told_once.sql'));
  assert.ok(file, 'the migration was not found');
  const sql = readFileSync(join(dir, file), 'utf8');
  const fill = sql.slice(sql.indexOf('INSERT INTO public.waiting_inquiry_told'), sql.lastIndexOf('COMMIT;'));
  const waiting = await thread();
  const never = await thread();
  const early = await thread();
  const withdrawn = await thread('archived_at = now()');
  const alert = (who: string, type: string, ago: string) => db.query(`INSERT INTO public.notifications (user_id, type, title, created_at) VALUES ($1, $2, 'x', now() - $3::interval)`, [who, type, ago]);
  await alert(waiting.host, 'inquiry_no_response', '1 day');
  await alert(waiting.owner, 'inquiry_awaiting_reply', '1 day');
  await alert(early.host, 'inquiry_no_response', '4 days'); // it had waited one day only
  await alert(withdrawn.host, 'inquiry_no_response', '1 day');
  const group = await one<{ thread_id: string }>(`INSERT INTO public.chat_threads (event_id, kind, group_kind, group_name, created_at) VALUES ($1, 'group', 'made', 'Us', now() - interval '9 days') RETURNING thread_id`, [waiting.eventId]);
  await db.exec(fill);
  const rows = (await db.query<{ side: string }>(`SELECT side FROM public.waiting_inquiry_told WHERE thread_id = $1 ORDER BY side`, [waiting.threadId])).rows;
  assert.deepEqual(rows.map((r) => r.side), ['host', 'shop']);
  for (const t of [never.threadId, early.threadId, withdrawn.threadId, group.thread_id]) assert.equal(await told(t), 0);
});
