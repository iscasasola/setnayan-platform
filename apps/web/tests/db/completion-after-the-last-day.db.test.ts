/**
 * 🧾📅 COMPLETED BY THE DATE ALONE: thirty days after the last day the event can still be, or its later end date.
 * A chosen one-day event counts as before; a month counts from its last day; several days count from the last one.
 * Guest columns stay open until 06:00 at the venue on the morning after that same last day.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb } from './replay-migrations';
import { setAuthUid } from './replay-migrations';
import { completionDay, eventDateCompletes } from '../../lib/completion-handshake';

let db: PGlite;
let couple = '';
let stranger = '';
let shop = '';
let event = '';
before(async () => {
  db = (await createReplayedDb()).db;
  const user = async (mail: string) =>
    (await db.query<{ id: string }>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`, [mail])).rows[0]!.id;
  couple = await user('completion-couple@test.local');
  stranger = await user('completion-stranger@test.local');
  shop = (await db.query<{ v: string }>(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
     VALUES ($1, 'Bloom', 'Manila', ARRAY['florist']::text[], 'verified', NOW(), 'verified') RETURNING vendor_profile_id AS v`,
    [await user('completion-shop@test.local')],
  )).rows[0]!.v;
  event = (await db.query<{ e: string }>(`INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ('A party', 'birthday', '2020-01-15', 'day') RETURNING event_id AS e`)).rows[0]!.e;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [event, couple]);
  await db.query(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, linked_vendor_profile_id, marketplace_vendor_id, lock_agreed_at, completion_status)
     VALUES ($1, 'florist', 'Bloom', 'contracted', $2, $2, now(), 'awaiting_vendor')`,
    [event, shop],
  );
});
after(async () => db?.close());

type Day = { event_date: string; event_date_precision: string; event_end_date: string | null };
const today = async () => (await db.query<{ d: string }>(`SELECT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS d`)).rows[0]!.d;
const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
async function setDay(d: Day) {
  await db.exec(`SET session_replication_role = replica`);
  await db.query(`UPDATE public.events SET event_date = $2, event_date_precision = $3, event_end_date = $4 WHERE event_id = $1`, [event, d.event_date, d.event_date_precision, d.event_end_date]);
  await db.exec(`SET session_replication_role = origin`);
}
async function asCouple<T>(fn: () => Promise<T>, uid = couple): Promise<T> {
  await setAuthUid(db, uid);
  await db.exec(`SET ROLE authenticated`);
  try {
    return await fn();
  } finally {
    await db.exec(`RESET ROLE`);
  }
}
const reviewOpen = () => asCouple(async () => (await db.query<{ ok: boolean }>(`SELECT public.host_review_booking_is_complete($1, $2) AS ok`, [event, shop])).rows[0]!.ok);
/** The insert runs as the role `authenticated`, with the grants the migrations give and no others. */
async function recommends(uid = couple): Promise<boolean> {
  await db.query(`DELETE FROM public.vendor_recommendations WHERE event_id = $1`, [event]);
  return asCouple(() =>
    db.query(`INSERT INTO public.vendor_recommendations (event_id, vendor_profile_id, recommended_by_user_id) VALUES ($1, $2, $3)`, [event, shop, uid]).then(() => true, (e: Error) => {
      // Refused by the rule itself, never by a missing right on a function.
      assert.match(e.message, /row-level security/);
      return false;
    }),
    uid,
  );
}

test('review, recommendation and the page agree, for a day, a month and several days', async () => {
  const now = await today();
  // The month that ended last: 30 days after its last day may or may not be here yet; two and three months back it is.
  const monthsBack = (n: number) => `${new Date(Date.UTC(Number(now.slice(0, 4)), Number(now.slice(5, 7)) - 1 - n, 1)).toISOString().slice(0, 7)}-01`;
  const cases: Array<[string, Day]> = [
    ['a day, 30 days ago', { event_date: shift(now, -30), event_date_precision: 'day', event_end_date: null }],
    ['a day, 29 days ago', { event_date: shift(now, -29), event_date_precision: 'day', event_end_date: null }],
    ['this month', { event_date: monthsBack(0), event_date_precision: 'month', event_end_date: null }],
    ['last month', { event_date: monthsBack(1), event_date_precision: 'month', event_end_date: null }],
    ['three months back', { event_date: monthsBack(3), event_date_precision: 'month', event_end_date: null }],
    ['several days, the last 29 days ago', { event_date: shift(now, -31), event_date_precision: 'day', event_end_date: shift(now, -29) }],
    ['several days, the last 30 days ago', { event_date: shift(now, -32), event_date_precision: 'day', event_end_date: shift(now, -30) }],
  ];
  const said = new Map<string, boolean>();
  for (const [name, day] of cases) {
    await setDay(day);
    const page = eventDateCompletes(completionDay(day), Date.parse(`${now}T12:00:00Z`));
    assert.equal(await reviewOpen(), page, `${name}: the review`);
    assert.equal(await recommends(), page, `${name}: the recommendation`);
    said.set(name, page);
  }
  assert.equal(said.get('a day, 30 days ago'), true);
  assert.equal(said.get('a day, 29 days ago'), false);
  assert.equal(said.get('this month'), false);
  assert.equal(said.get('three months back'), true);
  assert.equal(said.get('several days, the last 29 days ago'), false);
  assert.equal(said.get('several days, the last 30 days ago'), true);
});

test('somebody who is not a host of the event recommends nobody, however long ago it was', async () => {
  await setDay({ event_date: '2020-01-01', event_date_precision: 'month', event_end_date: null });
  assert.equal((await db.query<{ r: string }>(`SELECT rolname AS r FROM pg_roles WHERE rolname = 'authenticated' AND NOT rolsuper AND NOT rolbypassrls`)).rows.length, 1);
  assert.equal(await recommends(stranger), false);
  assert.equal(await recommends(), true, 'the same event, by its host');
});

test('guest columns: open on the last day, closed from 06:00 at the venue on the morning after', async () => {
  const guest = (await db.query<{ g: string }>(`INSERT INTO public.guests (event_id, first_name, last_name, side, group_category) VALUES ($1, 'Test', 'Guest', 'both', 'friends') RETURNING guest_id AS g`, [event])).rows[0]!.g;
  const manila = async () => (await db.query<{ d: string; h: number }>(`SELECT to_char(now() AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD') AS d, extract(hour FROM now() AT TIME ZONE 'Asia/Manila')::int AS h`)).rows[0]!;
  const { d, h } = await manila();
  const write = async (day: Day) => {
    await setDay(day);
    await db.query(`DELETE FROM public.guest_columns WHERE event_id = $1`, [event]);
    return db.query(`SELECT * FROM public.guest_submit_column($1, 'A title', 'Some words.', 'clean', NULL)`, [guest]).then(() => 'open', (e: Error) => /gcol:submissions_closed/.exec(e.message)?.[0] ?? e.message);
  };
  const one = (event_date: string, event_end_date: string | null = null): Day => ({ event_date, event_date_precision: 'day', event_end_date });
  assert.equal(await write(one(d)), 'open', 'all of the day');
  assert.equal(await write(one(shift(d, -1))), h < 6 ? 'open' : 'gcol:submissions_closed');
  assert.equal(await write(one(shift(d, -2))), 'gcol:submissions_closed');
  assert.equal(await write(one(shift(d, -2), d)), 'open', 'the later end date counts');
  assert.equal(await write({ event_date: `${d.slice(0, 7)}-01`, event_date_precision: 'month', event_end_date: null }), 'open', 'a month: until its last day');
});
