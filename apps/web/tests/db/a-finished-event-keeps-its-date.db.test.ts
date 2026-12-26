/**
 * A FINISHED EVENT KEEPS ITS DATE (migration 20271405118263).
 *
 * A booked QR carries the agreed date and sets it on the event. Once the event is over, a code for another day is
 * refused before anything is written; a code for the event's own day, and any code on an event still ahead, are claimed
 * as before.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { PGlite } from '@electric-sql/pglite';
import { createReplayedDb, setAuthUid, type ReplayResult } from './replay-migrations';

let replay: ReplayResult;
let db: PGlite;
let host = '';
let shopUser = '';
let shop = '';

const user = async (email: string) =>
  (await db.query<{ id: string }>(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{}'::jsonb) RETURNING id`, [email])).rows[0]!.id;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  host = await user('finished-host@audit.test');
  shopUser = await user('finished-shop@audit.test');
  shop = (
    await db.query<{ v: string }>(
      `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, last_verified_at, public_visibility)
       VALUES ($1, 'Late Code Studio', 'Manila', ARRAY['photographer']::text[], 'verified', NOW(), 'verified') RETURNING vendor_profile_id AS v`,
      [shopUser],
    )
  ).rows[0]!.v;
  await db.query(`UPDATE public.platform_settings SET bookings_open = TRUE`);
});
after(async () => {
  await db?.close();
});

/** An event `offset` days from today (Manila), dated to `precision`. */
async function event(offset: number, precision = 'day', endOffset: number | null = null): Promise<string> {
  const id = (
    await db.query<{ e: string }>(
      `INSERT INTO public.events (display_name, event_type, event_date, event_end_date, event_date_precision)
       VALUES ('Finished?', 'birthday', (now() AT TIME ZONE 'Asia/Manila')::date + $1::int,
               CASE WHEN $3::int IS NULL THEN NULL ELSE (now() AT TIME ZONE 'Asia/Manila')::date + $3::int END, $2)
       RETURNING event_id AS e`,
      [offset, precision, endOffset],
    )
  ).rows[0]!.e;
  await db.query(`INSERT INTO public.event_members (event_id, user_id, member_type) VALUES ($1, $2, 'couple') ON CONFLICT DO NOTHING`, [id, host]);
  return id;
}

async function claim(eventId: string, codeOffset: number) {
  const token = (
    await db.query<{ t: string }>(
      `INSERT INTO public.vendor_locked_qr_tokens (vendor_profile_id, created_by_user_id, category, total_php, initial_paid_php, service_description, event_date)
       VALUES ($1, $2, 'photographer', 20000, 5000, 'Photos', (now() AT TIME ZONE 'Asia/Manila')::date + $3::int) RETURNING token AS t`,
      [shop, shopUser, codeOffset],
    )
  ).rows[0]!.t;
  const read = async () =>
    (await db.query<{ d: string }>(`SELECT event_date::text || '/' || event_date_precision AS d FROM public.events WHERE event_id = $1`, [eventId])).rows[0]!.d;
  const was = await read();
  await setAuthUid(db, host);
  let status: string;
  try {
    status = (await db.query<{ s: string }>(`SELECT public.vendor_claim_locked_qr($1, $2)->>'status' AS s`, [token, eventId])).rows[0]!.s;
  } finally {
    await setAuthUid(db, null);
  }
  const code = (await db.query<{ s: string }>(`SELECT status AS s FROM public.vendor_locked_qr_tokens WHERE token = $1`, [token])).rows[0]!.s;
  const booked = (
    await db.query<{ c: number }>(`SELECT count(*)::int AS c FROM public.event_vendors WHERE event_id = $1 AND marketplace_vendor_id = $2`, [eventId, shop])
  ).rows[0]!.c;
  return { status, moved: was !== (await read()), code, booked };
}

test('a finished event: a code for a later day is refused, nothing is booked, and the code stays unused', async () => {
  assert.deepEqual(await claim(await event(-10), 30), { status: 'event_finished', moved: false, code: 'pending', booked: 0 });
});

test('a finished event: a code for another past day is refused too', async () => {
  assert.deepEqual(await claim(await event(-10), -12), { status: 'event_finished', moved: false, code: 'pending', booked: 0 });
});

test('a finished event of several days: a code for its second day does not move its first', async () => {
  assert.deepEqual(await claim(await event(-10, 'day', -8), -9), { status: 'event_finished', moved: false, code: 'pending', booked: 0 });
});

test('a finished event: a code for its own day is claimed as before', async () => {
  assert.deepEqual(await claim(await event(-10), -10), { status: 'ok', moved: false, code: 'claimed', booked: 1 });
});

test('an event still ahead: a code for another day sets the agreed date, as before', async () => {
  assert.deepEqual(await claim(await event(40), 60), { status: 'ok', moved: true, code: 'claimed', booked: 1 });
});

test('an event of several days that is still running is not finished', async () => {
  assert.equal((await claim(await event(-3, 'day', 3), 1)).status, 'ok');
});

test('an event of several days still ahead: a code after its last day is refused in plain words, not by an error', async () => {
  assert.deepEqual(await claim(await event(40, 'day', 42), 43), { status: 'after_last_day', moved: false, code: 'pending', booked: 0 });
  // Its last day itself, and any earlier day, work as before.
  assert.equal((await claim(await event(40, 'day', 42), 42)).status, 'ok');
  assert.equal((await claim(await event(40, 'day', 42), 38)).status, 'ok');
});

test('dated only to a year: not finished while that year runs, finished once it has passed', async () => {
  // The first day of this year has passed for most of the year; the event itself has not.
  const running = await event(0, 'year');
  await db.query(`UPDATE public.events SET event_date = date_trunc('year', now() AT TIME ZONE 'Asia/Manila')::date - 0 WHERE event_id = $1`, [running]);
  assert.equal((await claim(running, 5)).status, 'ok');
  assert.equal((await claim(await event(-800, 'year'), 5)).status, 'event_finished');
});
