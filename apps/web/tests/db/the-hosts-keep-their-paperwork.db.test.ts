/**
 * THE HOSTS KEEP THEIR PAPERWORK AND THEIR SPECIAL DATES (migration 20271405388127).
 *
 * Each person reads, adds, changes and removes a paper, and a special date, of one event. The hosts do, with a seat or without one; a coordinator's
 * seat does; a helper who only views reads and changes nothing; a guest, a host of another event and a stranger see
 * nothing. The answer is counted in rows, because a refused UPDATE is an empty success.
 *
 * Run (from apps/web): npx tsx --test tests/db/the-hosts-keep-their-paperwork.db.test.ts
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
const uid: Record<string, string> = {};
let event = '';

const one = async <T>(sql: string, p: unknown[] = []) => ((await db.query<{ v: T }>(sql, p)).rows[0]?.v ?? null) as T;

/** Do `sql` as `who`, then put everything back: the rows it touched, or 'refused'. */
async function as(who: string, sql: string): Promise<number | 'refused'> {
  await db.exec('SAVEPOINT press');
  await setAuthUid(db, uid[who] ?? null);
  await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', false)`);
  await db.exec('SET LOCAL ROLE authenticated');
  try {
    return (await db.query(sql, [event])).rows.length;
  } catch (e) {
    assert.match((e as Error).message, /row-level security/);
    return 'refused';
  } finally {
    await db.exec('ROLLBACK TO SAVEPOINT press');
    await db.exec('RESET ROLE');
    await setAuthUid(db, null);
  }
}

before(async () => {
  db = (await createReplayedDb()).db;
  await db.exec('BEGIN');
  for (const n of ['host', 'cohost', 'coordinator', 'views', 'removed', 'guest', 'otherHost', 'stranger'])
    uid[n] = await one<string>(`INSERT INTO auth.users (email, email_confirmed_at) VALUES ($1, now()) RETURNING id AS v`, [`${n.toLowerCase()}@paperwork.test`]);
  const makeEvent = () =>
    one<string>(
      `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision)
       VALUES ('Paperwork', 'birthday', (NOW() AT TIME ZONE 'Asia/Manila')::date + 90, 'day') RETURNING event_id AS v`,
    );
  event = await makeEvent();
  const other = await makeEvent();
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple'), ($1, $3, 'couple'), ($1, $4, 'guest'), ($5, $6, 'couple')`, [
    event, uid.host, uid.cohost, uid.guest, other, uid.otherHost,
  ]);
  const seat = (who: string, kind: string, perms: object, removed = false) =>
    db.query(
      `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, removed_at, permissions_json) VALUES ($1, $2, $3, now(), CASE WHEN $4 THEN now() END, $5::jsonb)`,
      [event, uid[who], kind, removed, JSON.stringify(perms)],
    );
  await seat('cohost', 'co_host', { edit_all: true });
  await seat('coordinator', 'wedding_planner_external', { edit_all: true });
  await seat('views', 'viewer', { areas: { guest_list: 'view', schedule: 'view' } });
  await seat('removed', 'wedding_planner_external', { edit_all: true }, true);
  await db.query(`INSERT INTO public.event_paperwork (event_id, document_type) VALUES ($1, 'marriage_license')`, [event]);
  await db.query(`INSERT INTO public.event_meaningful_dates (event_id, meaningful_date, kind) VALUES ($1, '2020-02-02', 'honor')`, [event]);
});
after(async () => {
  await db?.exec('ROLLBACK').catch(() => {});
  await db?.close();
});

const TABLES = {
  'the paperwork': {
    read: `SELECT 1 FROM public.event_paperwork WHERE event_id = $1`,
    add: `INSERT INTO public.event_paperwork (event_id, document_type) VALUES ($1, 'cenomar_partner_1') RETURNING 1`,
    change: `UPDATE public.event_paperwork SET status = 'requested' WHERE event_id = $1 RETURNING 1`,
  },
  'the special dates': {
    read: `SELECT 1 FROM public.event_meaningful_dates WHERE event_id = $1`,
    add: `INSERT INTO public.event_meaningful_dates (event_id, meaningful_date, kind) VALUES ($1, '2021-03-03', 'avoid') RETURNING 1`,
    change: `UPDATE public.event_meaningful_dates SET note = 'Kept' WHERE event_id = $1 RETURNING 1`,
  },
} as const;

const EVERYTHING = { read: 1, add: 1, change: 1 };
const NOTHING = { read: 0, add: 'refused', change: 0 };
const EXPECTED: Record<string, object> = {
  host: EVERYTHING, // holds no seat
  cohost: EVERYTHING,
  coordinator: EVERYTHING,
  views: { read: 1, add: 'refused', change: 0 },
  removed: NOTHING,
  guest: NOTHING,
  otherHost: NOTHING,
  stranger: NOTHING,
};

for (const [table, presses] of Object.entries(TABLES))
  for (const [who, expected] of Object.entries(EXPECTED))
    test(`${table}: ${who} reads, adds and changes as the event's access says`, async () => {
      const got: Record<string, unknown> = {};
      for (const [press, sql] of Object.entries(presses)) got[press] = await as(who, sql);
      assert.deepEqual(got, expected);
    });

test('the host of the test holds no seat, so it is the membership that lets them in', async () => {
  assert.equal(await one<number>(`SELECT count(*)::int AS v FROM public.event_moderators WHERE user_id = $1`, [uid.host]), 0);
});

test('removing follows the same rule as changing, on both tables', async () => {
  for (const table of ['event_paperwork', 'event_meaningful_dates']) {
    const rule = (cmd: string) => one<string>(`SELECT qual AS v FROM pg_policies WHERE tablename = $1 AND policyname = $2`, [table, `${table}_host_${cmd}`]);
    const change = await rule('update');
    assert.match(change, /current_couple_event_ids/);
    assert.equal(await rule('delete'), change);
  }
});
