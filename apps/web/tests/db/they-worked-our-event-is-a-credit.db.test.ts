/**
 * THEY WORKED OUR EVENT — a credit, not a booking (migration 20271407538216).
 *
 *  1 · the hosts ask and the shop accepts, and nothing that starts from a booking has started;
 *  2 · the days: not on the last day, open the day after, open on day 30, over on day 31, over when put away;
 *  3 · other hosts, a helper, another shop and a plain teammate change nothing;
 *  4 · a "no" stays a no; a removed credit may be asked again; a shop on the event as booked is not credited;
 *  5 · no write reaches the table from a browser, and only the two sides read a row;
 *  6 · a review needs the hosts' own press, and leaves with the credit;
 *  7 · "Credits to look at" lists what came BEFORE the credit, for the server alone; a look is not told to either side.
 *
 * Run: pnpm --filter @setnayan/web test:db
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid } from './replay-migrations';

let db: PGlite;
const F = { host: '', otherHost: '', helper: '', owner: '', mate: '', owner2: '', shop: '', shop2: '', event: '', otherEvent: '' };

async function role(r: string) {
  await db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [r]);
}
async function reset() {
  await db.exec('RESET ROLE').catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await role('').catch(() => {});
}
async function as<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  try {
    await setAuthUid(db, uid);
    await role('authenticated');
    await db.exec('SET ROLE authenticated');
    return await fn();
  } finally {
    await reset();
  }
}
const one = async (sql: string, args: unknown[] = []) => Object.values((await db.query<Record<string, string>>(sql, args)).rows[0] ?? {})[0] as string;
const user = (email: string, type: string) =>
  one(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type', $2::text)) RETURNING id`, [email, type]);

async function shop(owner: string, name: string) {
  const id = await one(
    `INSERT INTO public.vendor_profiles (user_id, business_name) VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET business_name = EXCLUDED.business_name RETURNING vendor_profile_id`,
    [owner, name],
  );
  await db.query(
    `UPDATE public.vendor_profiles SET verification_state = 'verified'::public.vendor_verification_state, last_verified_at = NOW(),
            public_visibility = 'verified'::public.vendor_public_visibility WHERE vendor_profile_id = $1`,
    [id],
  );
  return id;
}
async function event(host: string, name: string) {
  const id = await one(`INSERT INTO public.events (display_name, event_type, event_date) VALUES ($1, 'birthday', '2099-12-18') RETURNING event_id`, [name]);
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple') ON CONFLICT DO NOTHING`, [id, host]);
  return id;
}
/** The event's last day was `n` days ago on Manila's calendar. */
async function endedDaysAgo(n: number, archived = false) {
  await db.exec(`SET session_replication_role = replica`);
  await db.query(
    `UPDATE public.events SET event_date = (NOW() AT TIME ZONE 'Asia/Manila')::date - $2::int - 1,
            event_end_date = (NOW() AT TIME ZONE 'Asia/Manila')::date - $2::int, archived = $3 WHERE event_id = $1`,
    [F.event, n, archived],
  );
  await db.exec(`SET session_replication_role = origin`);
}
const host = (op: string, uid = F.host, shopId = F.shop, ev = F.event) => as(uid, () => one(`SELECT public.work_credit_host($1, $2, $3)`, [ev, shopId, op]));
const creditId = (shopId = F.shop) => one(`SELECT credit_id FROM public.event_work_credits WHERE event_id = $1 AND vendor_profile_id = $2`, [F.event, shopId]);
const status = (shopId = F.shop) => one(`SELECT status FROM public.event_work_credits WHERE event_id = $1 AND vendor_profile_id = $2`, [F.event, shopId]);
const answer = async (op: string, uid = F.owner, shopId = F.shop) => {
  const id = await creditId(shopId);
  return as(uid, () => one(`SELECT public.work_credit_shop($1, $2)`, [id, op]));
};
const clear = () => db.query(`DELETE FROM public.event_work_credits`);
const count = async (table: string) => Number(await one(`SELECT count(*) FROM public.${table}`));
const review = (uid = F.host) =>
  as(uid, () =>
    db.query(`INSERT INTO public.vendor_reviews (event_id, vendor_profile_id, couple_user_id, rating_overall, rating_communication, rating_quality, rating_value, rating_on_time, body) VALUES ($1, $2, $3, 5, 5, 5, 5, 5, 'They were lovely on the day.')`, [
      F.event,
      F.shop,
      uid,
    ]),
  );
const look = async () => (await db.query<Record<string, unknown>>(`SELECT * FROM public.work_credits_to_look_at()`)).rows;

before(async () => {
  db = (await createReplayedDb()).db;
  await reset();
  F.host = await user('host@credit.test', 'customer');
  F.otherHost = await user('otherhost@credit.test', 'customer');
  F.helper = await user('helper@credit.test', 'customer');
  F.owner = await user('owner@credit.test', 'vendor');
  F.mate = await user('mate@credit.test', 'vendor');
  F.owner2 = await user('owner2@credit.test', 'vendor');
  F.event = await event(F.host, 'Lab day');
  F.otherEvent = await event(F.otherHost, 'Another day');
  F.shop = await shop(F.owner, 'Credit Test Shop');
  F.shop2 = await shop(F.owner2, 'Another Shop');
  await db.query(`INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role) VALUES ($1, $2, 'agent')`, [F.shop, F.mate]);
  await endedDaysAgo(3);
});
after(async () => {
  await db?.close();
});

test('1 · asked and accepted, and nothing a booking starts has started', async () => {
  const tables = ['event_vendors', 'booking_fee_charges', 'event_vendor_payments', 'vendor_reviews', 'notifications', 'chat_threads', 'vendor_proposals'];
  const was = await Promise.all(tables.map(count));
  assert.equal(await host('add'), 'added');
  assert.equal(await status(), 'asked');
  assert.equal(await host('add'), 'already');
  assert.equal(await answer('accept'), 'accepted');
  assert.equal(await status(), 'accepted');
  assert.deepEqual(await Promise.all(tables.map(count)), was);
  assert.equal(await one(`SELECT review_opened_at FROM public.event_work_credits`), null);
});

test('2 · the days: from the day after the last day to day 30', async () => {
  const asks: Array<[number, boolean, string]> = [
    [-5, false, 'not_yet'],
    [0, false, 'not_yet'],
    [1, false, 'added'],
    [30, false, 'added'],
    [31, false, 'over'],
    [3, true, 'over'],
  ];
  for (const [n, put, want] of asks) {
    await clear();
    await endedDaysAgo(n, put);
    assert.equal(await host('add'), want, `${n} days after${put ? ', put away' : ''}`);
  }
  // The answer keeps the same days; taking oneself off never closes.
  await clear();
  await endedDaysAgo(30);
  await host('add');
  await endedDaysAgo(31);
  assert.equal(await answer('accept'), 'over');
  assert.equal(await answer('decline'), 'declined');
  await endedDaysAgo(3);
});

test('3 · nobody else asks or answers', async () => {
  await clear();
  assert.equal(await host('add', F.otherHost), 'not_host');
  assert.equal(await host('add', F.owner), 'not_host');
  // A helper with a limited seat, even one who is also written as a host.
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple') ON CONFLICT DO NOTHING`, [F.event, F.helper]);
  await db.query(
    `INSERT INTO public.event_moderators (event_id, user_id, role_subtype, accepted_at, permissions_json) VALUES ($1, $2, 'viewer', NOW(), '{"access_level":"limited"}')`,
    [F.event, F.helper],
  );
  assert.equal(await host('add', F.helper), 'not_host');
  assert.equal(await count('event_work_credits'), 0);

  await host('add');
  assert.equal(await answer('accept', F.owner2), 'gone');
  assert.equal(await answer('accept', F.mate), 'gone');
  assert.equal(await answer('accept', F.host), 'gone');
  assert.equal(await status(), 'asked');
  for (const op of ['remove', 'review']) assert.equal(await host(op, F.otherHost), 'not_host');
  assert.equal(await host('review'), 'gone', 'no review before the shop accepts');
});

test('4 · a no stays a no; removed may be asked again; a booked shop is not credited; a shop nobody finds is not named', async () => {
  await clear();
  await host('add');
  assert.equal(await answer('decline'), 'declined');
  assert.equal(await host('add'), 'declined');
  assert.equal(await answer('accept'), 'already');

  await clear();
  await host('add');
  await answer('accept');
  assert.equal(await host('remove'), 'removed');
  assert.equal(await answer('accept'), 'gone');
  assert.equal(await host('add'), 'again');
  assert.equal(await one(`SELECT answered_at FROM public.event_work_credits`), null);

  await clear();
  const booked = await one(
    `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id) VALUES ($1, 'misc', 'Credit Test Shop', 'contracted', $2) RETURNING vendor_id`,
    [F.event, F.shop],
  );
  assert.equal(await host('add'), 'booked');
  await db.query(`DELETE FROM public.event_vendors WHERE vendor_id = $1`, [booked]);

  await db.query(`UPDATE public.vendor_profiles SET public_visibility = 'hidden' WHERE vendor_profile_id = $1`, [F.shop2]);
  assert.equal(await host('add', F.host, F.shop2), 'no_shop');
  await db.query(`UPDATE public.vendor_profiles SET public_visibility = 'verified' WHERE vendor_profile_id = $1`, [F.shop2]);
});

test('5 · a browser reads its own side and writes nothing', async () => {
  await clear();
  await host('add');
  const seen = (uid: string) => as(uid, async () => (await db.query(`SELECT credit_id FROM public.event_work_credits`)).rows.length);
  assert.equal(await seen(F.host), 1);
  assert.equal(await seen(F.owner), 1);
  for (const uid of [F.otherHost, F.owner2, F.mate]) assert.equal(await seen(uid), 0);
  for (const uid of [F.host, F.owner]) {
    await assert.rejects(as(uid, () => db.query(`UPDATE public.event_work_credits SET status = 'accepted'`)), /permission denied/);
    await assert.rejects(as(uid, () => db.query(`DELETE FROM public.event_work_credits`)), /permission denied/);
    await assert.rejects(
      as(uid, () => db.query(`INSERT INTO public.event_work_credits (event_id, vendor_profile_id, status) VALUES ($1, $2, 'accepted')`, [F.event, F.shop2])),
      /permission denied/,
    );
  }
  assert.equal(await status(), 'asked');
});

test('6 · a review needs the hosts’ own press, and leaves with the credit', async () => {
  await clear();
  await host('add');
  await assert.rejects(review(), /row-level security/);
  await answer('accept');
  await assert.rejects(review(), /row-level security/);
  assert.equal(await host('review'), 'review');
  await assert.rejects(review(F.otherHost), /row-level security/);
  await host('remove');
  await assert.rejects(review(), /row-level security/);
  await host('add');
  await answer('accept');
  await host('review');
  // Saved to their list, never booked: still no "Verified" mark on the review.
  await db.query(`INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id) VALUES ($1, 'misc', 'Credit Test Shop', 'considering', $2)`, [F.event, F.shop]);
  await review();
  assert.equal(await one(`SELECT booked_through_setnayan::text FROM public.vendor_reviews WHERE event_id = $1`, [F.event]), 'false');
  await db.query(`DELETE FROM public.vendor_reviews WHERE event_id = $1`, [F.event]);
  await db.query(`DELETE FROM public.event_vendors WHERE event_id = $1`, [F.event]);
});

test('7 · Credits to look at: what came before, for the server alone', async () => {
  await clear();
  await host('add');
  assert.equal((await look()).length, 0, 'a shop they never met here is not listed');

  // Met AFTER the ask: not a reason.
  const thread = await one(`INSERT INTO public.chat_threads (event_id, vendor_profile_id) VALUES ($1, $2) RETURNING thread_id`, [F.event, F.shop]);
  await db.query(`UPDATE public.chat_threads SET created_at = NOW() + interval '1 hour' WHERE thread_id = $1`, [thread]);
  assert.equal((await look()).length, 0);
  // Met before it: a chat, a search view and a quote, each with its day.
  await db.query(`UPDATE public.chat_threads SET created_at = NOW() - interval '40 days' WHERE thread_id = $1`, [thread]);
  await db.query(`INSERT INTO public.vendor_profile_views (vendor_profile_id, event_id, source, viewed_at) VALUES ($1, $2, 'search', NOW() - interval '50 days')`, [F.shop, F.event]);
  await db.query(
    `INSERT INTO public.vendor_proposals (vendor_profile_id, event_id, title, status, total_centavos, valid_until, created_at) VALUES ($1, $2, 'Lab quote', 'sent', 5000000, '2099-01-01', NOW() - interval '35 days')`,
    [F.shop, F.event],
  );
  const [row] = await look();
  assert.ok(row?.chat_at && row.found_at && row.quote_at);
  assert.equal(Number(row.quote_centavos), 5000000);
  assert.equal(row.saved_at, null);

  // It blocks nobody, and neither side is told.
  assert.equal(await answer('accept'), 'accepted');
  assert.equal(await count('booking_fee_charges'), 0);
  for (const uid of [F.host, F.owner]) {
    await assert.rejects(as(uid, () => db.query(`SELECT * FROM public.work_credits_to_look_at()`)), /permission denied/);
    await assert.rejects(as(uid, () => db.query(`SELECT * FROM public.event_work_credit_looks`)), /permission denied/);
  }
  // Looked at: off the list. Asked again later: back on it.
  await db.query(`INSERT INTO public.event_work_credit_looks (credit_id) VALUES ($1)`, [await creditId()]);
  assert.equal((await look()).length, 0);
  await host('remove');
  await db.query(`UPDATE public.event_work_credit_looks SET looked_at = NOW() - interval '1 day'`);
  await host('add');
  assert.equal((await look()).length, 1);
});
