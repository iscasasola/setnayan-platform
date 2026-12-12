/**
 * AN EVENT WITH A SHOP BOOKING KEEPS ITS DATE OUT OF THE PAST — events_with_a_shop_keep_their_date_out_of_the_past.
 *
 * Every write runs as a REAL `authenticated` session (SET ROLE + JWT sub), and every refusal is checked by the stored
 * value as well as by the error. Only a move INTO the past is held: an earlier date still ahead, a past-free
 * correction, an event with no shop, an admin and the server all pass.
 *
 * Run: pnpm --filter @setnayan/web exec tsx --test tests/db/an-event-with-a-shop-keeps-its-date-out-of-the-past.db.test.ts
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
});
after(async () => {
  await db?.close();
});
beforeEach(reset);

const claim = (role: string) => db.query(`SELECT set_config('request.jwt.claim.role', $1, false)`, [role]);
async function reset(): Promise<void> {
  await db.exec(`RESET ROLE`).catch(() => {});
  await setAuthUid(db, null).catch(() => {});
  await claim('').catch(() => {});
}
const one = async <T>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows[0]!;

let seq = 0;
async function newUser(): Promise<string> {
  return (
    await one<{ id: string }>(
      `INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, jsonb_build_object('account_type','customer')) RETURNING id`,
      [`date-${++seq}@test.local`],
    )
  ).id;
}
/** A day relative to today, or the first day of a period, as SQL sees it. */
const day = async (expr: string) => (await one<{ d: string }>(`SELECT (${expr})::date::text AS d`)).d;

async function world(shop: 'booked' | 'saved' | 'typed' | 'none', date = `current_date + 200`) {
  const couple = await newUser();
  const start = await day(date);
  const eventId = (
    await one<{ e: string }>(
      `INSERT INTO public.events (display_name, event_type, event_date, event_date_precision) VALUES ('A party', 'birthday', $1::date, 'day') RETURNING event_id AS e`,
      [start],
    )
  ).e;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple')`, [eventId, couple]);
  if (shop === 'typed') {
    await db.query(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, source) VALUES ($1, 'florist', 'Tita Baby', 'contracted', 'host_manual')`,
      [eventId],
    );
  } else if (shop !== 'none') {
    const owner = await newUser();
    const { v } = await one<{ v: string }>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1, $2, 'Manila', ARRAY['florist']::text[], 'verified', NOW(), 'verified') RETURNING vendor_profile_id AS v`,
      [owner, `Shop ${++seq}`],
    );
    await db.query(
      `INSERT INTO public.event_vendors (event_id, category, vendor_name, status, marketplace_vendor_id, source)
       VALUES ($1, 'florist', 'Bloom', $2::public.vendor_status, $3, 'host_marketplace_search')`,
      [eventId, shop === 'booked' ? 'contracted' : 'considering', v],
    );
  }
  return { couple, eventId, start };
}

/** Move the date as `uid`; answers the refusal's words, or null when the row was written. */
async function move(uid: string, eventId: string, date: string | null, precision = 'day'): Promise<string | null> {
  await setAuthUid(db, uid);
  await claim('authenticated');
  await db.exec(`SET ROLE authenticated`);
  try {
    const r = await db.query(`UPDATE public.events SET event_date = $2::date, event_date_precision = $3 WHERE event_id = $1`, [eventId, date, precision]);
    assert.equal(r.affectedRows, 1, 'the write must reach the row, or this proves nothing');
    return null;
  } catch (e) {
    if ((e as { name?: string }).name === 'AssertionError') throw e;
    return (e as Error).message;
  } finally {
    await reset();
  }
}
const stored = async (eventId: string) =>
  (await one<{ d: string | null }>(`SELECT event_date::text AS d FROM public.events WHERE event_id = $1`, [eventId])).d;

const GONE_BY = /can't move to a day that has already gone by, because a supplier is on this event\. Pick today or a later date\./;

for (const shop of ['booked', 'saved'] as const) {
  test(`HELD · a ${shop} shop on the event: the date does not move into the past, and the refusal says why`, async () => {
    const w = await world(shop);
    assert.match((await move(w.couple, w.eventId, await day('current_date - 60'))) ?? '', GONE_BY);
    assert.equal(await stored(w.eventId), w.start);
  });
}

test('HELD · clearing the date first does not open the way back', async () => {
  const w = await world('booked');
  assert.equal(await move(w.couple, w.eventId, null), null);
  assert.match((await move(w.couple, w.eventId, await day('current_date - 60'))) ?? '', GONE_BY);
  assert.equal(await stored(w.eventId), null);
});

test('HELD · a month that has ended is the past too', async () => {
  const w = await world('booked');
  const month = await day(`date_trunc('month', current_date) - interval '2 months'`);
  assert.match((await move(w.couple, w.eventId, month, 'month')) ?? '', GONE_BY);
  assert.equal(await stored(w.eventId), w.start);
});

test('HELD · with a booked shop, an exact date is not widened to a bare year already under way', async (t) => {
  const year = await day(`date_trunc('year', current_date)`);
  if (year >= (await day(`(now() AT TIME ZONE 'Etc/GMT+12')`))) return t.skip('1 January: the year has not started being past');
  const w = await world('booked');
  assert.match((await move(w.couple, w.eventId, year, 'year')) ?? '', /can't change to only a year, because a supplier is booked/);
  assert.equal(await stored(w.eventId), w.start);
  const saved = await world('saved');
  assert.equal(await move(saved.couple, saved.eventId, year, 'year'), null, 'a shop only saved does not hold it');
});

test('OPEN · an EARLIER date that is still ahead', async () => {
  const w = await world('booked');
  const earlier = await day('current_date + 30');
  assert.equal(await move(w.couple, w.eventId, earlier), null);
  assert.equal(await stored(w.eventId), earlier);
});

test('OPEN · today, a later date, and the month we are in', async () => {
  const w = await world('booked');
  for (const [expr, precision] of [['current_date', 'day'], ['current_date + 400', 'day'], [`date_trunc('month', current_date)`, 'month']] as const) {
    const d = await day(expr);
    assert.equal(await move(w.couple, w.eventId, d, precision), null, expr);
    assert.equal(await stored(w.eventId), d);
  }
});

test('OPEN · an event already past saves its other details, and the same date again', async () => {
  const w = await world('booked', 'current_date - 90');
  assert.equal(await move(w.couple, w.eventId, w.start), null);
  assert.equal(await stored(w.eventId), w.start);
});

for (const shop of ['none', 'typed'] as const) {
  test(`OPEN · no shop on the event (${shop}): SQL does not hold the date`, async () => {
    const w = await world(shop);
    const past = await day('current_date - 60');
    assert.equal(await move(w.couple, w.eventId, past), null);
    assert.equal(await stored(w.eventId), past);
  });
}

test('OPEN · an admin, and the server', async () => {
  const w = await world('booked');
  const past = await day('current_date - 60');
  await db.query(`UPDATE public.users SET account_type = 'admin' WHERE user_id = $1`, [w.couple]);
  await setAuthUid(db, w.couple);
  assert.equal((await one<{ a: boolean }>(`SELECT public.is_admin() AS a`)).a, true, 'the fixture must really be an admin');
  await reset();
  assert.equal(await move(w.couple, w.eventId, past), null);
  assert.equal(await stored(w.eventId), past);

  const s = await world('booked');
  await db.query(`UPDATE public.events SET event_date = $2::date WHERE event_id = $1`, [s.eventId, past]);
  assert.equal(await stored(s.eventId), past);
});
